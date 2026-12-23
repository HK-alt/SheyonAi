import { handleWebSearchRequest } from '../research/handle-web-search-request.ts';
import { handleAuthenticatedRoute } from './authenticated-route.ts';

export async function handleWebSearch(req: Request): Promise<Response> {
  return handleAuthenticatedRoute(req, handleWebSearchRequest, 'Search request failed');
}
