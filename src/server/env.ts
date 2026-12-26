import 'server-only';
import path from 'node:path';

/**
 * The only place that reads configuration. Every value is read when it is asked for, never at import time, so a
 * missing setting cannot break the build. Messages and logs use setting names, never their values.
 */

/** A group of settings is either complete, or says by name what is missing. */
export type Configured<T> = { ready: true; value: T } | { ready: false; missing: string[] };

export interface GithubSignIn {
  clientId: string;
  clientSecret: string;
}

export interface S3Settings {
  /** Null means Amazon S3 itself. Set for any other S3-compatible provider. */
  endpoint: string | null;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export type AssetStorage = { kind: 'local'; folder: string } | ({ kind: 's3' } & S3Settings);

export interface SmtpSettings {
  host: string;
  port: number;
  /** Null when the mail server accepts messages without signing in. */
  login: { user: string; password: string } | null;
  from: string;
  notifyTo: string;
}

export interface AssistantSettings {
  apiKey: string;
  model: string;
}

const DEFAULT_SITE_URL = 'http://localhost:3000';

function read(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

function readSwitch(name: string): boolean {
  return read(name)?.toLowerCase() === 'on';
}

function readInteger(name: string, fallback: number, min: number, max: number): number {
  const raw = read(name);
  if (raw === null || !/^\d+$/.test(raw)) return fallback;
  return Math.min(max, Math.max(min, Number(raw)));
}

function readOrigin(name: string): string | null {
  const raw = read(name);
  if (raw === null) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

/** Reads several settings at once and lists the names of the ones that are blank. */
function readAll<K extends string>(names: readonly K[]): Configured<Record<K, string>> {
  const entries = names.map((name) => [name, read(name)] as const);
  const missing = entries.filter(([, value]) => value === null).map(([name]) => name);
  if (missing.length > 0) return { ready: false, missing };
  return { ready: true, value: Object.fromEntries(entries) as Record<K, string> };
}

function dataFolder(...parts: string[]): string {
  /* The ignore hint keeps the build from tracing the owner's private data into a deployment. */
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), read('DATA_DIR') ?? 'data', ...parts);
}

export const env = {
  /** Origin of the public address. Falls back to the local preview address. */
  get siteUrl(): string {
    return readOrigin('SITE_URL') ?? DEFAULT_SITE_URL;
  },
  /** False when SITE_URL is blank or not a web address, so the fallback above is in use. */
  get siteUrlIsSet(): boolean {
    return readOrigin('SITE_URL') !== null;
  },
  get isProduction(): boolean {
    return process.env.NODE_ENV === 'production';
  },
  /** `next build` renders pages too. Nothing may open a database or a connection while it runs. */
  get isBuilding(): boolean {
    return process.env.NEXT_PHASE === 'phase-production-build';
  },

  get databaseUrl(): string | null {
    return read('DATABASE_URL');
  },
  /** Applies pending migrations to PostgreSQL when it is opened. PGlite is always migrated on open. */
  get autoMigrate(): boolean {
    return readSwitch('AUTO_MIGRATE');
  },
  /** Folder for the local database and private uploads. Always an absolute path. */
  get dataDir(): string {
    return dataFolder();
  },
  get databaseDir(): string {
    return dataFolder('postgres');
  },
  get assetDir(): string {
    return dataFolder('assets');
  },

  get authSecret(): string | null {
    return read('BETTER_AUTH_SECRET');
  },
  /** Lower-case addresses that may use the dashboard. Empty means nobody may. */
  get ownerEmails(): string[] {
    const list = (read('OWNER_EMAILS') ?? '').split(',').map((email) => email.trim().toLowerCase());
    return [...new Set(list.filter((email) => /^[^\s@]+@[^\s@]+$/.test(email)))];
  },
  get githubSignIn(): Configured<GithubSignIn> {
    const found = readAll(['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET']);
    if (!found.ready) return found;
    return {
      ready: true,
      value: { clientId: found.value.GITHUB_CLIENT_ID, clientSecret: found.value.GITHUB_CLIENT_SECRET },
    };
  },

  /** Local folder unless ASSET_STORAGE says otherwise. An unknown value is reported, never guessed at. */
  get assetStorage(): Configured<AssetStorage> {
    const kind = read('ASSET_STORAGE')?.toLowerCase() ?? 'local';
    if (kind === 'local') return { ready: true, value: { kind, folder: dataFolder('assets') } };
    if (kind !== 's3') return { ready: false, missing: ['ASSET_STORAGE'] };
    const found = readAll(['S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']);
    if (!found.ready) return found;
    return {
      ready: true,
      value: {
        kind,
        endpoint: read('S3_ENDPOINT'),
        region: found.value.S3_REGION,
        bucket: found.value.S3_BUCKET,
        accessKeyId: found.value.S3_ACCESS_KEY_ID,
        secretAccessKey: found.value.S3_SECRET_ACCESS_KEY,
      },
    };
  },

  /** Email notification for new contact messages. Messages are stored whether or not this is configured. */
  get smtp(): Configured<SmtpSettings> {
    const user = read('SMTP_USER');
    const password = read('SMTP_PASSWORD');
    const found = readAll(['SMTP_HOST', 'SMTP_FROM', 'CONTACT_NOTIFY_TO']);
    const missing = found.ready ? [] : [...found.missing];
    if (user !== null && password === null) missing.push('SMTP_PASSWORD');
    if (user === null && password !== null) missing.push('SMTP_USER');
    if (!found.ready || missing.length > 0) return { ready: false, missing };
    return {
      ready: true,
      value: {
        host: found.value.SMTP_HOST,
        port: readInteger('SMTP_PORT', 587, 1, 65_535),
        login: user !== null && password !== null ? { user, password } : null,
        from: found.value.SMTP_FROM,
        notifyTo: found.value.CONTACT_NOTIFY_TO,
      },
    };
  },

  /** Optional. Only raises GitHub's rate limit and unlocks the contribution calendar. */
  get githubToken(): string | null {
    return read('GITHUB_TOKEN');
  },
  get githubLogin(): string {
    return read('GITHUB_LOGIN') ?? 'prudviraj12';
  },

  get assistant(): Configured<AssistantSettings> {
    const found = readAll(['ASSISTANT_API_KEY', 'ASSISTANT_MODEL']);
    if (!found.ready) return found;
    return {
      ready: true,
      value: { apiKey: found.value.ASSISTANT_API_KEY, model: found.value.ASSISTANT_MODEL },
    };
  },
  /** Most questions the hosted model may answer per day, for all visitors together. */
  get assistantDailyLimit(): number {
    return readInteger('ASSISTANT_DAILY_LIMIT', 50, 0, 100_000);
  },

  /** Aggregate page counts. Nothing is counted unless this is switched on. */
  get analytics(): boolean {
    return readSwitch('ANALYTICS');
  },

  /**
   * Whether exactly one reverse proxy stands in front of the site and writes X-Forwarded-For. Without it the
   * header could have been written by the visitor, so it is ignored.
   */
  get trustProxy(): boolean {
    return readSwitch('TRUST_PROXY');
  },
};
