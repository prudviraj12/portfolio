'use client';

import { signInPath } from './paths';
import { hasUnsavedChanges } from './unsaved';

/** Sent on `window` when the session is over but the page holds unsaved text. The shell explains it. */
export const SESSION_ENDED_EVENT = 'admin:session-ended';

const JSON_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 300_000;

const TRY_AGAIN = 'The server did not answer. Check the connection and try again.';
/* A lost answer does not mean a lost change, so after a change the owner has to look first. */
const LOOK_FIRST =
  'The server did not answer, so it is not certain that this was done. Check the connection, then look before you try again.';

interface ApiErrorInput {
  status: number;
  code: string;
  message: string;
  fields?: Record<string, string>;
  retryAfter?: number | null;
  cause?: unknown;
}

/** Everything that can go wrong with a request. `message` is written for the owner and can be shown as it is. */
export class ApiError extends Error {
  override name = 'ApiError';
  /** HTTP status, or 0 when no answer arrived. */
  readonly status: number;
  /** Stable name of the problem, for example "conflict". */
  readonly code: string;
  /** What is wrong with single inputs, by path, for example `{ "links.0.url": "Use a full https:// address" }`. */
  readonly fields: Readonly<Record<string, string>>;
  /** Seconds to wait before another attempt makes sense, when the server said so. */
  readonly retryAfter: number | null;

  constructor({ status, code, message, fields = {}, retryAfter = null, cause }: ApiErrorInput) {
    super(message, { cause });
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.retryAfter = retryAfter;
  }
}

/** One sentence for a notice or toast, whatever was thrown. */
export function describeError(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Something went wrong in this page. Reload it and try again.';
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Path = `/${string}`;

const NOT_JSON = Symbol('not json');

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return NOT_JSON;
  }
}

/** Text messages only. Anything else in `fields` would end up on the page as "[object Object]". */
function readFields(value: unknown): Record<string, string> {
  if (!isObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
}

function readRetryAfter(response: Response): number | null {
  const seconds = Number(response.headers.get('Retry-After') ?? Number.NaN);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

/** Reads the site's one error format, `{ error: { code, message, fields? } }`, and survives anything else. */
function errorFrom(response: Response, answer: unknown): ApiError {
  const problem = isObject(answer) && isObject(answer.error) ? answer.error : {};
  const { status } = response;
  return new ApiError({
    status,
    code: typeof problem.code === 'string' ? problem.code : 'unexpected-answer',
    message:
      typeof problem.message === 'string' && problem.message
        ? problem.message
        : `The server could not do this (error ${status}). Try again in a moment.`,
    fields: readFields(problem.fields),
    retryAfter: readRetryAfter(response),
  });
}

interface Request {
  url: string;
  method: Method;
  body: unknown;
  signal: AbortSignal | undefined;
  /** What to say when no answer arrives. */
  lost: string;
}

async function send({ url, method, body, signal, lost }: Request) {
  const upload = body instanceof FormData;
  const headers = new Headers({ Accept: 'application/json' });
  /* The browser writes the header of an upload itself, because it contains the boundary. */
  if (body !== undefined && !upload) headers.set('Content-Type', 'application/json');
  const timeout = AbortSignal.timeout(upload ? UPLOAD_TIMEOUT_MS : JSON_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method,
      headers,
      body: upload ? body : body === undefined ? null : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    return { response, answer: readJson(await response.text()) };
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError({ status: 0, code: 'no-answer', message: lost, cause });
  }
}

export interface ApiOptions<Result> {
  signal?: AbortSignal;
  /** Checks the answer before it is used, for example a Zod schema's `parse`. Without it the type is a promise. */
  parse?: (data: unknown) => Result;
}

interface ApiRules {
  /** What to say when the answer to a change is lost. */
  lostChange: string;
  /** Runs when the server answers 401, before the error is thrown. */
  onSignedOut?: () => void;
}

function createApi(base: Path, { lostChange, onSignedOut }: ApiRules) {
  const request = async <Result>(
    method: Method,
    path: Path,
    body: unknown,
    { signal, parse }: ApiOptions<Result> = {},
  ): Promise<Result> => {
    const lost = method === 'GET' ? TRY_AGAIN : lostChange;
    const { response, answer } = await send({ url: `${base}${path}`, method, body, signal, lost });
    if (response.status === 401) onSignedOut?.();
    if (!response.ok) throw errorFrom(response, answer);
    try {
      if (answer === NOT_JSON) throw new SyntaxError('The answer is not JSON.');
      return parse ? parse(answer) : (answer as Result);
    } catch (cause) {
      throw new ApiError({
        status: response.status,
        code: 'unexpected-answer',
        message: 'The server sent an answer this page does not understand. Reload the page.',
        cause,
      });
    }
  };

  return {
    get: <Result>(path: Path, options?: ApiOptions<Result>) => request('GET', path, undefined, options),
    post: <Result>(path: Path, body?: unknown, options?: ApiOptions<Result>) =>
      request('POST', path, body, options),
    put: <Result>(path: Path, body?: unknown, options?: ApiOptions<Result>) =>
      request('PUT', path, body, options),
    patch: <Result>(path: Path, body?: unknown, options?: ApiOptions<Result>) =>
      request('PATCH', path, body, options),
    delete: <Result>(path: Path, body?: unknown, options?: ApiOptions<Result>) =>
      request('DELETE', path, body, options),
  };
}

/** Typed text is worth more than the redirect, so with unsaved changes the page stays and the shell explains. */
function askToSignInAgain(): void {
  if (hasUnsavedChanges()) window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
  else window.location.assign(signInPath(window.location.pathname + window.location.search));
}

/**
 * Talks to `/api/admin`. Paths start after that: `adminApi.get<Inbox>('/messages')`. JSON in, JSON out; pass a
 * `FormData` to upload files. Failures reject with an `ApiError`, and nothing is ever repeated by itself. When
 * the session is over, the owner is sent to the sign-in page.
 */
export const adminApi = createApi('/api/admin', { lostChange: LOOK_FIRST, onSignedOut: askToSignInAgain });

/** Talks to `/api/auth`. Here a 401 means a wrong password, so nobody is sent anywhere. */
export const authApi = createApi('/api/auth', { lostChange: TRY_AGAIN });
