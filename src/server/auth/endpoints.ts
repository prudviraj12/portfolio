import 'server-only';
import { z } from 'zod';
import { env } from '../env';
import { readJson } from '../http/body';
import { clientKey, isSharedKey } from '../http/client-key';
import { AppError } from '../http/errors';
import { assertSameOrigin } from '../http/origin';
import { json } from '../http/responses';
import { consume, forget } from '../rate-limit';
import { auth, type Auth } from './instance';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from './policy';
import { checkSession, type Owner } from './session';
import { authStatus, describeMissing } from './status';

/**
 * The part of Better Auth that can be reached over HTTP. Everything else it offers (creating accounts, changing
 * the address, resetting by email, listing sessions with their tokens) is answered with 404, so an update of the
 * library cannot quietly open a new way in.
 */

const MAX_BODY_BYTES = 10_000;
const WINDOW_SECONDS = 10 * 60;
const ATTEMPTS_PER_CLIENT = 10;
/** Without a trusted proxy all visitors share one counter, so a stranger's typos must not lock out the owner. */
const ATTEMPTS_FOR_EVERYBODY = 30;

interface Call {
  request: Request;
  instance: Auth;
}

type Endpoint = (call: Call) => Promise<Response>;

const signInBody = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'This address is too long.')
    .pipe(z.email('Enter an email address.')),
  password: z
    .string()
    .min(1, 'Enter your password.')
    .max(MAX_PASSWORD_LENGTH, `A password has at most ${MAX_PASSWORD_LENGTH} characters.`),
});

const githubBody = z.object({ provider: z.literal('github') });

const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(MAX_PASSWORD_LENGTH),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
      .max(MAX_PASSWORD_LENGTH, `Use at most ${MAX_PASSWORD_LENGTH} characters.`),
  })
  .refine((body) => body.newPassword !== body.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password that differs from the current one.',
  });

async function limitAttempts(key: string): Promise<void> {
  const limit = isSharedKey(key) ? ATTEMPTS_FOR_EVERYBODY : ATTEMPTS_PER_CLIENT;
  const { ok, resetAt } = await consume({ key, limit, windowSeconds: WINDOW_SECONDS });
  if (ok) return;
  const seconds = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1_000));
  const minutes = Math.ceil(seconds / 60);
  const wait = minutes === 1 ? 'a minute' : `${minutes} minutes`;
  throw new AppError(429, 'too-many-attempts', `Too many attempts. Try again in ${wait}.`, {
    headers: { 'Retry-After': String(seconds) },
  });
}

/** Passes a checked body on to Better Auth, and nothing the caller added to it. */
function forward({ request, instance }: Call, path: string, body: object = {}): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  headers.set('content-type', 'application/json');
  const url = `${env.siteUrl}/api/auth/${path}`;
  return instance.handler(new Request(url, { method: 'POST', headers, body: JSON.stringify(body) }));
}

async function refusalCode(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === 'object' && body !== null && 'code' in body && typeof body.code === 'string'
    ? body.code
    : '';
}

/** What to say when Better Auth refuses. Its own wording is for developers, so it is never passed on. */
async function refusal(response: Response): Promise<AppError> {
  if (response.status >= 500) {
    return new AppError(
      503,
      'storage-unavailable',
      'Signing in is not working right now. Try again in a moment.',
    );
  }
  switch (await refusalCode(response)) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return new AppError(401, 'wrong-sign-in', 'The email address or the password is not right.');
    case 'FAILED_TO_CREATE_SESSION':
      return new AppError(403, 'not-owner', 'This account may not use the dashboard.');
    case 'INVALID_PASSWORD':
      return new AppError(422, 'invalid', 'The password was not changed.', {
        fields: { currentPassword: 'This is not your current password.' },
      });
    case 'CREDENTIAL_ACCOUNT_NOT_FOUND':
      return new AppError(
        409,
        'no-password',
        'This account has no password yet. Set one with npm run owner:password.',
      );
    default:
      return new AppError(response.status === 401 ? 401 : 403, 'refused', 'This was refused.');
  }
}

/** Our own short answer with the cookies Better Auth set. Its answer would also contain the session token. */
async function done(response: Response, data: object = { ok: true }): Promise<Response> {
  if (!response.ok) throw await refusal(response);
  const answer = json(data);
  for (const cookie of response.headers.getSetCookie()) answer.headers.append('Set-Cookie', cookie);
  return answer;
}

async function requireOwner(request: Request): Promise<Owner> {
  const session = await checkSession(request.headers, { refresh: false });
  if (session.state === 'none') throw new AppError(401, 'signed-out', 'Sign in to continue.');
  if (session.state === 'refused')
    throw new AppError(403, 'not-owner', 'This account may not use the dashboard.');
  return session.owner;
}

const signInWithPassword: Endpoint = async (call) => {
  const key = clientKey(call.request, 'sign-in');
  await limitAttempts(key);
  const credentials = await readJson(call.request, signInBody, MAX_BODY_BYTES);
  const answer = await done(await forward(call, 'sign-in/email', credentials));
  await forget(key);
  return answer;
};

const startGithubSignIn: Endpoint = async (call) => {
  if (!(await authStatus()).githubSignIn) {
    throw new AppError(503, 'not-configured', 'Signing in with GitHub is not set up.');
  }
  await limitAttempts(clientKey(call.request, 'github-sign-in'));
  const { provider } = await readJson(call.request, githubBody, MAX_BODY_BYTES);
  const response = await forward(call, 'sign-in/social', {
    provider,
    callbackURL: '/admin',
    errorCallbackURL: '/admin/sign-in',
    disableRedirect: true,
  });
  if (!response.ok) throw await refusal(response);
  const { url } = z.object({ url: z.url() }).parse(await response.clone().json());
  return done(response, { url });
};

/** GitHub sends the browser here. The signed state cookie from the first step proves that this visit is expected. */
const finishGithubSignIn: Endpoint = ({ request, instance }) =>
  instance.handler(new Request(request.url, { headers: request.headers }));

const signOut: Endpoint = async (call) => done(await forward(call, 'sign-out'));

const changePassword: Endpoint = async (call) => {
  const owner = await requireOwner(call.request);
  const key = `change-password:${owner.id}`;
  await limitAttempts(key);
  const passwords = await readJson(call.request, changePasswordBody, MAX_BODY_BYTES);
  /* Whoever knew the old password may still be signed in somewhere, so every other session ends. */
  const answer = await done(
    await forward(call, 'change-password', { ...passwords, revokeOtherSessions: true }),
  );
  await forget(key);
  return answer;
};

const signOutElsewhere: Endpoint = async (call) => {
  await requireOwner(call.request);
  return done(await forward(call, 'revoke-other-sessions'));
};

const ENDPOINTS = new Map<string, Endpoint>([
  ['POST sign-in/email', signInWithPassword],
  ['POST sign-in/social', startGithubSignIn],
  ['GET callback/github', finishGithubSignIn],
  ['POST sign-out', signOut],
  ['POST change-password', changePassword],
  ['POST revoke-other-sessions', signOutElsewhere],
]);

/** Answers `/api/auth/<path>`. */
export async function handleAuthRequest(request: Request, path: string): Promise<Response> {
  const instance = await auth();
  if (instance === null) {
    const { missing } = await authStatus();
    const names = describeMissing(missing);
    throw new AppError(503, 'not-configured', `Signing in is not set up. Missing: ${names}.`);
  }
  if (path.startsWith('sign-up')) {
    throw new AppError(403, 'sign-up-closed', 'This site has one owner and does not create accounts.');
  }
  const endpoint = ENDPOINTS.get(`${request.method} ${path}`);
  if (!endpoint) throw new AppError(404, 'not-found', 'There is nothing at this address.');
  if (request.method !== 'GET') assertSameOrigin(request);
  return endpoint({ request, instance });
}
