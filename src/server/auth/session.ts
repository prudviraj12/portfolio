import 'server-only';
import { auth } from './instance';
import { isOwnerEmail } from './policy';

export interface Owner {
  id: string;
  email: string;
  name: string;
}

/** `cookies` are `Set-Cookie` values for the browser: a renewed session, or the removal of a dead one. */
export type SessionCheck =
  | { state: 'none'; cookies: string[] }
  /** A valid session whose address is no longer on OWNER_EMAILS. */
  | { state: 'refused'; cookies: string[] }
  | { state: 'owner'; owner: Owner; expiresAt: Date; cookies: string[] };

/**
 * Finds out who sent a request. Set `refresh` only when the answer can carry cookies: otherwise the session
 * would live on in the database while the browser forgets it. Throws when the database does not answer.
 */
export async function checkSession(
  headers: Headers,
  { refresh }: { refresh: boolean },
): Promise<SessionCheck> {
  const instance = await auth();
  if (instance === null || !headers.has('cookie')) return { state: 'none', cookies: [] };

  const answer = await instance.api.getSession({
    headers,
    query: { disableRefresh: !refresh },
    returnHeaders: true,
  });
  const cookies = answer.headers.getSetCookie();
  if (answer.response === null) return { state: 'none', cookies };

  const { user, session } = answer.response;
  if (!isOwnerEmail(user.email)) return { state: 'refused', cookies };
  const owner = { id: user.id, email: user.email, name: user.name };
  return { state: 'owner', owner, expiresAt: session.expiresAt, cookies };
}
