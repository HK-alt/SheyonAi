import { handleRagChatRequest } from '../rag/handle-rag-chat-request.ts';
import { handleAuthenticatedRoute } from './authenticated-route.ts';

export async function handleRagStream(req: Request): Promise<Response> {
  return handleAuthenticatedRoute(req, handleRagChatRequest, 'RAG request failed');
}
