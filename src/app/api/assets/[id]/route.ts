import { publicRoute } from '@/server/http';
import { readFileResponse } from '@/server/assets';
export const GET = publicRoute<{ id: string }>(({ params, request }) =>
  readFileResponse(params.id, request.method === 'HEAD'),
);
export const HEAD = GET;
