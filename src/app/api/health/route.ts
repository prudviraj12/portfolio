import { storageStatus } from '@/server/db';
import { json, publicRoute } from '@/server/http';

/**
 * For uptime checks. Says that the server answers and whether storage works, and nothing about how either is set
 * up. The status is 200 in both cases, because the public site works without storage.
 */
export const GET = publicRoute(async () => {
  const { available } = await storageStatus();
  return json({ ok: true, storage: available ? 'available' : 'unavailable' });
});
