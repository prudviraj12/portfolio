import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { vi } from 'vitest';
import { setOwnerPassword } from '@/server/auth/accounts';
import { handleAuthRequest } from '@/server/auth/endpoints';
import { session, user } from '@/server/db/auth-tables';
import type { Database } from '@/server/db/types';
import { apiRequest, cookiesFrom } from './http';

/** Invented people. The secret and the passwords are made up again for every run. */
export const OWNER_EMAIL = 'owner@example.test';
export const STRANGER_EMAIL = 'stranger@example.test';

const secret = randomBytes(32).toString('hex');
const passwords = new Map<string, string>();

export function passwordOf(email: string): string {
  const password = passwords.get(email) ?? randomBytes(18).toString('base64url');
  passwords.set(email, password);
  return password;
}

/**
 * Configures signing in for one test. Call it in `beforeEach`: Vitest puts the environment back after every test,
 * and sessions stay valid because the secret is the same for the whole file.
 */
export function configureAuth(owners: readonly string[] = [OWNER_EMAIL]): void {
  vi.stubEnv('BETTER_AUTH_SECRET', secret);
  vi.stubEnv('OWNER_EMAILS', owners.join(','));
}

/** Signs in through the real endpoint, creating the account first, and returns the Cookie header. */
export async function signIn(db: Database, email: string = OWNER_EMAIL): Promise<string> {
  const password = passwordOf(email);
  await setOwnerPassword(db, { email, password });
  const request = apiRequest('/api/auth/sign-in/email', { method: 'POST', body: { email, password } });
  return cookiesFrom(await handleAuthRequest(request, 'sign-in/email'));
}

/** A valid session of somebody who was on OWNER_EMAILS when they signed in and is not any more. */
export async function signInStranger(db: Database): Promise<string> {
  configureAuth([OWNER_EMAIL, STRANGER_EMAIL]);
  const cookie = await signIn(db, STRANGER_EMAIL);
  configureAuth([OWNER_EMAIL]);
  return cookie;
}

/** Moves the end of every session of this person into the past. */
export async function expireSessions(db: Database, email: string = OWNER_EMAIL): Promise<void> {
  const [person] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!person) throw new Error('Sign in before expiring the session.');
  await db
    .update(session)
    .set({ expiresAt: new Date(Date.now() - 60_000) })
    .where(eq(session.userId, person.id));
}
