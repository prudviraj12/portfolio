import 'server-only';
import { createHmac, randomBytes } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';
import { env } from '../env';

interface DailySalt {
  day: string;
  salt: Buffer;
}

/**
 * Exists only in memory and is replaced every day (UTC), so a key cannot be traced back to an address and says
 * nothing about yesterday's visitors.
 */
function saltOfToday(): Buffer {
  const store = globalThis as Record<symbol, unknown>;
  const name = Symbol.for('portfolio.client-salt');
  const day = new Date().toISOString().slice(0, 10);
  let current = store[name] as DailySalt | undefined;
  if (current?.day !== day) {
    current = { day, salt: randomBytes(32) };
    store[name] = current;
  }
  return current.salt;
}

/** One household usually owns a whole /64 of IPv6 addresses, so only the first half identifies it. */
function networkOf(address: string): string | null {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  const plain = mapped ?? address;
  if (isIPv4(plain)) return plain;
  if (!isIPv6(plain)) return null;
  const [left = '', right = ''] = plain.toLowerCase().split('%')[0]?.split('::') ?? [];
  const groups = (part: string) => (part === '' ? [] : part.split(':'));
  const head = groups(left);
  const tail = groups(right);
  const filled = plain.includes('::')
    ? [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail]
    : head;
  return filled
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':');
}

/**
 * The address our own proxy saw. Entries further left were already there when the request reached it, so the
 * visitor may have written them. Without a trusted proxy the whole header may be the visitor's.
 */
function clientNetwork(request: Request): string | null {
  if (!env.trustProxy) return null;
  const nearest = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return nearest ? networkOf(nearest) : null;
}

const SHARED = 'shared';

/**
 * Key for rate limits: a keyed hash of the client's network, different for every scope and every day. When the
 * address cannot be trusted, everybody shares one key per scope. Such a limit cannot be dodged, but it has to be
 * generous enough for all visitors together, which `isSharedKey()` tells you.
 */
export function clientKey(request: Request, scope: string): string {
  const network = clientNetwork(request);
  if (network === null) return `${scope}:${SHARED}`;
  const hash = createHmac('sha256', saltOfToday()).update(`${scope}\n${network}`).digest('base64url');
  return `${scope}:${hash.slice(0, 32)}`;
}

/** Whether this key stands for everybody, because TRUST_PROXY is off or the proxy sent no address. */
export function isSharedKey(key: string): boolean {
  return key.endsWith(`:${SHARED}`);
}
