import 'server-only';
import type { OpenStorage } from './types';

export type StorageSlot =
  | { state: 'idle' }
  /** `failedBefore` is the reason of the previous failure, or null when this is the first attempt. */
  | { state: 'opening'; attempt: Promise<OpenStorage | null>; failedBefore: string | null }
  | { state: 'open'; storage: OpenStorage }
  | { state: 'failed'; reason: string; retryAt: number }
  | { state: 'closed' };

/**
 * The one open database of this process. It lives on globalThis because a hot reload evaluates modules again, and
 * opening a PGlite folder twice damages it. Tests put their own database here.
 */
export function storageHolder(): { slot: StorageSlot } {
  const store = globalThis as Record<symbol, unknown>;
  return (store[Symbol.for('portfolio.storage')] ??= { slot: { state: 'idle' } }) as { slot: StorageSlot };
}
