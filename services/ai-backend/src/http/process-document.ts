import { handleProcessDocumentRequest } from '../ingest/handle-process-document-request.ts';
import { handleAuthenticatedRoute } from './authenticated-route.ts';

export async function handleProcessDocument(req: Request): Promise<Response> {
  return handleAuthenticatedRoute(req, handleProcessDocumentRequest, 'Document processing failed');
}
