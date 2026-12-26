import 'server-only';
import type { ZodError } from 'zod';

export type FieldErrors = Record<string, string>;

interface AppErrorDetails {
  fields?: FieldErrors;
  headers?: Record<string, string>;
  cause?: unknown;
}

/**
 * An error that may be shown to whoever made the request. `publicRoute` and `adminRoute` turn it into a JSON
 * answer. Anything else that is thrown becomes a plain 500 without details.
 */
export class AppError extends Error {
  override name = 'AppError';
  readonly fields: FieldErrors | undefined;
  readonly headers: Record<string, string> | undefined;

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    details: AppErrorDetails = {},
  ) {
    super(message, details.cause === undefined ? undefined : { cause: details.cause });
    this.fields = details.fields;
    this.headers = details.headers;
  }
}

/** One message per field. Keys are paths such as `build.stack.0.name`; problems with the whole value use `form`. */
export function fieldErrors(error: ZodError): FieldErrors {
  const fields: FieldErrors = {};
  for (const issue of error.issues) {
    const path = issue.path.map(String).join('.') || 'form';
    fields[path] ??= issue.message;
  }
  return fields;
}
