import { letter, submitMessage } from '@/server/contact';
import {
  assertSameOrigin,
  publicRoute,
  clientKey,
  isSharedKey,
  problem,
  json,
  readJson,
} from '@/server/http';
import { consume } from '@/server/rate-limit';
export const POST = publicRoute(async ({ request }) => {
  assertSameOrigin(request);
  const key = clientKey(request, 'contact');
  if (!(await consume({ key, limit: isSharedKey(key) ? 30 : 5, windowSeconds: 600 })).ok)
    return problem(429, 'limit', 'Too many attempts. Try again in ten minutes or use email.');
  return json(await submitMessage(await readJson(request, letter, 20000)));
});
