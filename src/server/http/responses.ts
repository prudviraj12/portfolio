import 'server-only';
import type { FieldErrors } from './errors';

/** A JSON answer that no browser or proxy may keep, unless the caller sets its own Cache-Control. */
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'private, no-store');
  return Response.json(data, { ...init, headers });
}

/** The one error format of this site: `{ error: { code, message, fields? } }`. */
export function problem(
  status: number,
  code: string,
  message: string,
  fields?: FieldErrors,
  headers?: Record<string, string>,
): Response {
  const error = fields === undefined ? { code, message } : { code, message, fields };
  return json({ error }, { status, headers });
}
