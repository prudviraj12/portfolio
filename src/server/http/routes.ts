import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { checkSession, type Owner } from '../auth/session';
import { authStatus, describeMissing } from '../auth/status';
import { describeDatabaseError, isConnectionError } from '../db/errors';
import { AppError } from './errors';
import { assertSameOrigin } from './origin';
import { problem } from './responses';

type Params = Record<string, string | string[] | undefined>;

/** What Next.js passes to a route handler as its second argument. */
interface RouteContext<P> {
  params: Promise<P>;
}

export interface PublicContext<P = Params> {
  request: NextRequest;
  params: P;
}

export interface AdminContext<P = Params> extends PublicContext<P> {
  owner: Owner;
  sessionExpiresAt: Date;
}

type Handler<C> = (context: C) => Response | Promise<Response>;
type Route<P> = (request: NextRequest, context: RouteContext<P>) => Promise<Response>;

const PRIVATE = 'private, no-store';

/**
 * What the log may say about an unexpected error: its kind and the places in the code it went through. Messages
 * are left out, because they can quote the request or the parameters of a query.
 */
function describe(error: unknown): string {
  const stack = error instanceof Error ? (error.stack ?? '') : '';
  const frames = stack.split('\n').filter((line) => /^\s*at\s/.test(line));
  return [describeDatabaseError(error), ...frames.slice(0, 5)].join('\n');
}

function toProblem(error: unknown, request: Request): Response {
  if (error instanceof AppError) {
    return problem(error.status, error.code, error.message, error.fields, error.headers);
  }
  console.error(`[api] ${request.method} ${new URL(request.url).pathname} failed: ${describe(error)}`);
  if (isConnectionError(error)) {
    return problem(503, 'storage-unavailable', 'Storage did not answer. Try again in a moment.');
  }
  return problem(500, 'server-error', 'Something went wrong on the server. Try again in a moment.');
}

/** Runs a handler and turns whatever it throws into a safe JSON answer. */
async function settle(request: Request, work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    unstable_rethrow(error);
    return toProblem(error, request);
  }
}

/** A copy with extra headers. The original may be read-only, for example when it came from `fetch`. */
function withHeaders(response: Response, change: (headers: Headers) => void): Response {
  const headers = new Headers(response.headers);
  change(headers);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * Wraps a route anybody may call. Handlers that change something must call `assertSameOrigin()` themselves.
 * Answers are not cached unless the handler sets its own Cache-Control.
 */
export function publicRoute<P = Params>(handler: Handler<PublicContext<P>>): Route<P> {
  return async (request, context) => {
    const response = await settle(request, async () => handler({ request, params: await context.params }));
    return withHeaders(response, (headers) => {
      if (!headers.has('Cache-Control')) headers.set('Cache-Control', PRIVATE);
    });
  };
}

const isReadOnly = (request: Request): boolean => request.method === 'GET' || request.method === 'HEAD';

/**
 * Wraps a route only the owner may call. This is the only way into `api/admin`: configuration, session,
 * OWNER_EMAILS and the origin of the request are checked in that order before the handler runs.
 */
export function adminRoute<P = Params>(handler: Handler<AdminContext<P>>): Route<P> {
  return async (request, context) => {
    let cookies: string[] = [];
    const response = await settle(request, async () => {
      const status = await authStatus();
      if (!status.ready) {
        const missing = describeMissing(status.missing);
        throw new AppError(503, 'not-configured', `The dashboard is not set up. Missing: ${missing}.`);
      }
      const session = await checkSession(request.headers, { refresh: true });
      cookies = session.cookies;
      if (session.state === 'none') throw new AppError(401, 'signed-out', 'Sign in to continue.');
      if (session.state === 'refused') {
        throw new AppError(403, 'not-owner', 'This account may not use the dashboard.');
      }
      if (!isReadOnly(request)) assertSameOrigin(request);
      const { owner, expiresAt } = session;
      return handler({ owner, sessionExpiresAt: expiresAt, request, params: await context.params });
    });
    return withHeaders(response, (headers) => {
      headers.set('Cache-Control', PRIVATE);
      for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    });
  };
}
