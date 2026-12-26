import 'server-only';

/** The database exists but does not have the tables this version of the site needs. */
export class NeedsMigrationError extends Error {
  override name = 'NeedsMigrationError';
  constructor() {
    super('The database is missing the newest tables.');
  }
}

/** The PostgreSQL or system error code behind an error, however deeply a library wrapped it. */
export function errorCode(error: unknown): string | null {
  let current = error;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof current !== 'object' || current === null) return null;
    if ('code' in current && typeof current.code === 'string') return current.code;
    current = 'cause' in current ? current.cause : null;
  }
  return null;
}

/**
 * One line about a failed query that is safe to log. Drizzle puts the statement and its parameters into the
 * message, and parameters can be somebody's name and email address, so the message itself is never used.
 */
export function describeDatabaseError(error: unknown): string {
  const name = error instanceof Error ? error.name : 'Unknown error';
  const code = errorCode(error);
  return code === null ? name : `${name} (${code})`;
}

/**
 * The same line, followed by the places in the code the error went through. For unexpected errors, where the
 * message would help but cannot be trusted to hold no personal data.
 */
export function describeFailure(error: unknown): string {
  const stack = error instanceof Error ? (error.stack ?? '') : '';
  const places = stack.split('\n').filter((line) => /^\s*at\s/.test(line));
  return [describeDatabaseError(error), ...places.slice(0, 5)].join('\n');
}

const CONNECTION_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EPIPE', 'ETIMEDOUT']);

/**
 * Whether the database could not be reached, as opposed to refusing a query. PostgreSQL reports lost connections
 * in class 08, and its own shutdown, crash and startup as 57P01 to 57P03.
 */
export function isConnectionError(error: unknown): boolean {
  const code = errorCode(error);
  return code !== null && (CONNECTION_CODES.has(code) || /^(?:08|57P0[1-3])/.test(code));
}
