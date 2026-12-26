import { z } from 'zod';
import { answerLocally, answerWithModel } from '@/server/assistant';
import { getPublishedContent } from '@/server/content/published';
import { env } from '@/server/env';
import { assertSameOrigin, clientKey, json, problem, publicRoute, readJson } from '@/server/http';
import { consume } from '@/server/rate-limit';
export const POST = publicRoute(async ({ request }) => {
  assertSameOrigin(request);
  const { question, hosted } = await readJson(
    request,
    z.object({ question: z.string().trim().min(1).max(250), hosted: z.boolean() }),
    1500,
  );
  if (!(await consume({ key: clientKey(request, 'ask'), limit: 30, windowSeconds: 60 })).ok)
    return problem(429, 'limit', 'Try again in one minute.');
  const docs = answerLocally(await getPublishedContent(), question);
  if (
    hosted &&
    env.assistant.ready &&
    docs.length &&
    (await consume({ key: 'model:daily', limit: env.assistantDailyLimit, windowSeconds: 86400 })).ok
  ) {
    const selected = await answerWithModel(question, docs).catch(() => null);
    if (selected) return json({ mode: 'Model-selected excerpts', docs: selected });
  }
  return json({ mode: hosted ? 'Model unavailable · Local matches' : 'Local matches', docs });
});
