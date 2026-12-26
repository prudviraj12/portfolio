import { handleAuthRequest } from '@/server/auth/endpoints';
import { publicRoute } from '@/server/http';

const handler = publicRoute<{ all: string[] }>(({ request, params }) =>
  handleAuthRequest(request, params.all.join('/')),
);

export { handler as GET, handler as POST };
