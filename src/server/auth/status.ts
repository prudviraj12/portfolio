import 'server-only';
import { getDb } from '../db';
import { env } from '../env';
import { MIN_SECRET_LENGTH } from './policy';

/** What signing in cannot work without. `storage` is the database, the others are setting names. */
export type AuthRequirement = 'BETTER_AUTH_SECRET' | 'OWNER_EMAILS' | 'storage';

export interface AuthStatus {
  ready: boolean;
  /** Names only, never values. A secret that is too short counts as missing. */
  missing: AuthRequirement[];
  /** Whether the optional GitHub button would work. */
  githubSignIn: boolean;
}

/** GitHub sends people back to SITE_URL, so in production a guess is not good enough. */
const canUseGithub = (): boolean => env.githubSignIn.ready && (env.siteUrlIsSet || !env.isProduction);

export async function authStatus(): Promise<AuthStatus> {
  const missing: AuthRequirement[] = [];
  if ((env.authSecret?.length ?? 0) < MIN_SECRET_LENGTH) missing.push('BETTER_AUTH_SECRET');
  if (env.ownerEmails.length === 0) missing.push('OWNER_EMAILS');
  if ((await getDb()) === null) missing.push('storage');
  const ready = missing.length === 0;
  return { ready, missing, githubSignIn: ready && canUseGithub() };
}

/** The same list as a phrase for an error message. */
export function describeMissing(missing: readonly AuthRequirement[]): string {
  return missing
    .map((name) =>
      name === 'BETTER_AUTH_SECRET' ? `${name} (at least ${MIN_SECRET_LENGTH} characters)` : name,
    )
    .join(', ');
}
