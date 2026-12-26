import 'server-only';
import { headers } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { cache } from 'react';
import { describeDatabaseError } from '../db/errors';
import { checkSession, type Owner } from './session';

export { auth } from './instance';
export { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './policy';
export type { Owner } from './session';
export { authStatus, type AuthRequirement, type AuthStatus } from './status';

/**
 * The signed-in owner, or null. The address is compared with OWNER_EMAILS on every request. When the session
 * cannot be checked the answer is null as well, so a failure never lets anybody in.
 */
export const getOwner = cache(async (): Promise<Owner | null> => {
  try {
    const check = await checkSession(await headers(), { refresh: false });
    return check.state === 'owner' ? check.owner : null;
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[auth] The session could not be checked: ${describeDatabaseError(error)}`);
    return null;
  }
});

/**
 * First line of every page under /admin. Layouts are not enough, because Next.js can render a page without
 * running its layout again. Sends everybody else to the sign-in page, which also explains missing configuration.
 */
export async function requireOwnerPage(): Promise<Owner> {
  const owner = await getOwner();
  if (owner === null) redirect('/admin/sign-in');
  return owner;
}
