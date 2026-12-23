import { corsHeadersFor, withCors } from '../auth/cors.ts';
import { verifySupabaseJwt } from '../auth/verify-supabase-jwt.ts';

export async function handleAuthenticatedRoute(
  req: Request,
  handler: (req: Request) => Promise<Response>,
  failureMessage: string,
): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeadersFor(req) });
  }

  const auth = await verifySupabaseJwt(req);
  if ('error' in auth) {
    return withCors(req, auth.error);
  }

  try {
    const response = await handler(req);
    return withCors(req, response);
  } catch (error) {
    console.error(failureMessage, error);
    return withCors(
      req,
      new Response(JSON.stringify({ error: { code: 'internal_error', message: failureMessage } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }
}
