import 'server-only';
import { env } from '../env';

export const MIN_SECRET_LENGTH = 32;
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

/** Asks the configuration every time, so removing an address from OWNER_EMAILS locks it out at once. */
export function isOwnerEmail(email: string): boolean {
  return env.ownerEmails.includes(email.trim().toLowerCase());
}
