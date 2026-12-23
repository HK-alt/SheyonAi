import { handleIngestUrlRequest } from '../ingest/handle-ingest-url-request.ts';
import { handleAuthenticatedRoute } from './authenticated-route.ts';

export async function handleIngestUrl(req: Request): Promise<Response> {
  return handleAuthenticatedRoute(req, handleIngestUrlRequest, 'URL ingestion failed');
}
