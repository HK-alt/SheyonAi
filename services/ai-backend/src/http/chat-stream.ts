import { corsHeadersFor, withCors } from '../auth/cors.ts';
import { verifySupabaseJwt } from '../auth/verify-supabase-jwt.ts';
import { handleChatRequest } from '../chat/handle-chat-request.ts';

export async function handleChatStream(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeadersFor(req) });
  }

  const auth = await verifySupabaseJwt(req);
  if ('error' in auth) {
    return withCors(req, auth.error);
  }

  try {
    const response = await handleChatRequest(req);
    return withCors(req, response);
  } catch (error) {
    console.error('Chat stream failed:', error);
    return withCors(
      req,
      new Response(JSON.stringify({ error: { code: 'internal_error', message: 'Chat request failed' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
}
