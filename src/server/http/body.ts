import 'server-only';
import type { z } from 'zod';
import { AppError, fieldErrors } from './errors';

const DEFAULT_MAX_BYTES = 100_000;

function tooLarge(maxBytes: number): AppError {
  const limit = maxBytes >= 1_000 ? `${Math.floor(maxBytes / 1_000)} KB` : `${maxBytes} bytes`;
  return new AppError(413, 'too-large', `This is too large. The limit is ${limit}.`);
}

/**
 * Reads a request body as text and stops at the limit. The Content-Length header is only a first check, because
 * a client can leave it out or lie about it.
 */
export async function readLimitedText(request: Request, maxBytes: number): Promise<string> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge(maxBytes);
  if (request.body === null) return '';

  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw tooLarge(maxBytes);
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, 'malformed', 'The request could not be read.', { cause: error });
  }
}

/** Reads and validates a JSON body: content type, size, syntax, then the schema. Throws `AppError` for each. */
export async function readJson<S extends z.ZodType>(
  request: Request,
  schema: S,
  maxBytes: number = DEFAULT_MAX_BYTES,
): Promise<z.output<S>> {
  const type = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') {
    throw new AppError(415, 'unsupported-type', 'Send this request as application/json.');
  }
  const text = await readLimitedText(request, maxBytes);
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new AppError(400, 'malformed', 'The request is not valid JSON.');
  }
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError(422, 'invalid', 'Some fields need attention.', { fields: fieldErrors(result.error) });
  }
  return result.data;
}
