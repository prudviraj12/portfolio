import { publicRoute, json } from '@/server/http';
import { readStats } from '@/server/stats';
export const GET = publicRoute(async () => json(await readStats(true)));
