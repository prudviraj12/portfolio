import { adminRoute, json } from '@/server/http';

/** Tells the dashboard who is signed in and until when, and renews the session once a day. */
export const GET = adminRoute(({ owner, sessionExpiresAt }) =>
  json({ owner: { email: owner.email, name: owner.name }, expiresAt: sessionExpiresAt.toISOString() }),
);
