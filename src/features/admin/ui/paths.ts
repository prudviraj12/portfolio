export const ADMIN_HOME = '/admin';
export const SIGN_IN_PATH = '/admin/sign-in';

/**
 * Where to go after signing in. Only pages of this dashboard are accepted, so a prepared link can never
 * send the owner to another site.
 */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !/^\/admin(?:[/?][\w\-/?=&.%]*)?$/.test(value)) return ADMIN_HOME;
  const path = value.split('?')[0] ?? '';
  return path.includes('//') || path.includes('..') || path.startsWith(SIGN_IN_PATH) ? ADMIN_HOME : value;
}

/** The sign-in page, remembering where the owner was. */
export function signInPath(from: string): string {
  const back = safeReturnPath(from);
  return back === ADMIN_HOME ? SIGN_IN_PATH : `${SIGN_IN_PATH}?next=${encodeURIComponent(back)}`;
}
