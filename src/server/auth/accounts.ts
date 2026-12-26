import 'server-only';
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import { account, session, user } from '../db/auth-tables';
import type { Database } from '../db/types';
import { isOwnerEmail, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './policy';

export class OwnerAccountError extends Error {
  override name = 'OwnerAccountError';
}

/** Why a password cannot be used, or null when it can. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  return null;
}

export async function ownerExists(db: Database, email: string): Promise<boolean> {
  const rows = await db.select({ id: user.id }).from(user).where(eq(user.email, email.trim().toLowerCase()));
  return rows.length > 0;
}

interface OwnerPassword {
  email: string;
  password: string;
  /** Only used when the account is created. */
  name?: string;
}

/**
 * Creates the owner's account, or replaces its password and signs it out everywhere. Only the command line may
 * call this: whoever can run commands on the server is the owner, so the address counts as confirmed.
 */
export async function setOwnerPassword(
  db: Database,
  { email, password, name = 'Owner' }: OwnerPassword,
): Promise<'created' | 'updated'> {
  const address = email.trim().toLowerCase();
  if (!isOwnerEmail(address)) throw new OwnerAccountError('This address is not listed in OWNER_EMAILS.');
  const problem = passwordProblem(password);
  if (problem !== null) throw new OwnerAccountError(problem);
  const hash = await hashPassword(password);

  return db.transaction(async (tx) => {
    const now = new Date();
    const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, address)).limit(1);
    const userId = existing?.id ?? randomUUID();
    if (existing) {
      await tx.update(user).set({ emailVerified: true }).where(eq(user.id, userId));
      await tx.delete(session).where(eq(session.userId, userId));
      await tx.delete(account).where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
    } else {
      await tx.insert(user).values({ id: userId, name, email: address, emailVerified: true });
    }
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: hash,
      createdAt: now,
      updatedAt: now,
    });
    return existing ? 'updated' : 'created';
  });
}
