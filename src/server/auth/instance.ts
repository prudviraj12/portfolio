import 'server-only';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth/minimal';
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import * as tables from '../db/auth-tables';
import { describeDatabaseError } from '../db/errors';
import type { Database } from '../db/types';
import { env, type GithubSignIn } from '../env';
import { isOwnerEmail, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './policy';
import { authStatus } from './status';

interface AuthSettings {
  secret: string;
  siteUrl: string;
  secureCookies: boolean;
  github: GithubSignIn | null;
}

const DAY = 24 * 60 * 60;
const SIGN_IN_PAGE = '/admin/sign-in';

/** The site under whatever name the browser used for it, for example 127.0.0.1 instead of localhost. */
function ownOrigins(request?: Request): string[] {
  const host = request?.headers.get('host');
  return host ? [`https://${host}`, `http://${host}`] : [];
}

/**
 * Better Auth with one rule on top: nothing about a person who is not on OWNER_EMAILS is ever stored. The hooks
 * below sit under every way of signing in, so a new or misconfigured one cannot get around them.
 */
function createAuth(db: Database, settings: AuthSettings) {
  const belongsToOwner = async (userId: string): Promise<boolean> => {
    const [row] = await db
      .select({ email: tables.user.email })
      .from(tables.user)
      .where(eq(tables.user.id, userId))
      .limit(1);
    return row !== undefined && isOwnerEmail(row.email);
  };

  return betterAuth({
    baseURL: settings.siteUrl,
    basePath: '/api/auth',
    secret: settings.secret,
    trustedOrigins: ownOrigins,
    database: drizzleAdapter(db, { provider: 'pg', schema: tables }),

    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      maxPasswordLength: MAX_PASSWORD_LENGTH,
    },
    socialProviders:
      settings.github === null
        ? {}
        : {
            github: {
              ...settings.github,
              disableSignUp: true,
              /* Only what is needed to compare addresses. The default also asks for the whole profile. */
              disableDefaultScope: true,
              scope: ['user:email'],
            },
          },
    account: {
      /* GitHub is linked to the existing owner when it confirms the very same address, and never otherwise. */
      accountLinking: { enabled: true, allowDifferentEmails: false, requireLocalEmailVerified: true },
      updateAccountOnSignIn: false,
    },
    session: { expiresIn: 7 * DAY, updateAge: DAY, cookieCache: { enabled: false } },

    databaseHooks: {
      user: {
        create: { before: async ({ email }) => isOwnerEmail(email) },
        update: { before: async ({ email }) => email === undefined || isOwnerEmail(email) },
      },
      account: {
        create: {
          before: async ({ userId }) => {
            if (!(await belongsToOwner(userId))) return false;
            /* Signing in needs no access to GitHub afterwards, so its tokens are not kept. */
            return { data: { accessToken: null, refreshToken: null, idToken: null } };
          },
        },
      },
      session: { create: { before: async ({ userId }) => belongsToOwner(userId) } },
    },

    /* Its own limiter needs stored addresses. The sign-in endpoint uses `consume()` instead. */
    rateLimit: { enabled: false },
    advanced: {
      cookiePrefix: 'portfolio',
      useSecureCookies: settings.secureCookies,
      ipAddress: { disableIpTracking: true },
      /* Written out because the library switches this check off by itself when NODE_ENV is test. */
      disableOriginCheck: false,
      disableCSRFCheck: false,
    },
    telemetry: { enabled: false },
    logger: {
      level: 'warn',
      /* Further arguments may hold a failed query with somebody's address in it, so they are left out. */
      log: (level, message) => {
        const line = `[auth] ${message.split('\n')[0]}`;
        if (level === 'error') console.error(line);
        else console.warn(line);
      },
    },
    onAPIError: {
      errorURL: SIGN_IN_PAGE,
      onError: (error) => {
        const isRefusal = error instanceof Error && 'statusCode' in error && Number(error.statusCode) < 500;
        if (!isRefusal) console.error(`[auth] Failed: ${describeDatabaseError(error)}`);
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

let current: { db: Database; fingerprint: string; instance: Auth } | null = null;

/**
 * The configured Better Auth, or null while something is missing (`authStatus()` says what). It is created on
 * first use, so importing this file never needs configuration.
 */
export async function auth(): Promise<Auth | null> {
  const { ready, githubSignIn } = await authStatus();
  const db = await getDb();
  const secret = env.authSecret;
  if (!ready || db === null || secret === null) return null;

  const github = env.githubSignIn;
  const settings: AuthSettings = {
    secret,
    siteUrl: env.siteUrl,
    secureCookies: env.isProduction || env.siteUrl.startsWith('https://'),
    github: githubSignIn && github.ready ? github.value : null,
  };
  const fingerprint = JSON.stringify(settings);
  if (current?.db !== db || current.fingerprint !== fingerprint) {
    current = { db, fingerprint, instance: createAuth(db, settings) };
  }
  return current.instance;
}
