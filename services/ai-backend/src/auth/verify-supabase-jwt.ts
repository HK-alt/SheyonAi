import { createClient, type User } from '@supabase/supabase-js';

export type AuthSuccess = { user: User; authHeader: string };
export type AuthFailure = { error: Response };

function jsonError(message: string, status: number, code: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function verifySupabaseJwt(req: Request): Promise<AuthSuccess | AuthFailure> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return { error: jsonError('Missing Authorization header', 401, 'unauthorized') };
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) {
    return { error: jsonError('AI backend is not configured', 500, 'server_misconfigured') };
  }

  const supabaseAuth = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error,
  } = await supabaseAuth.auth.getUser();

  if (error || !user) {
    return { error: jsonError('Invalid or expired token', 401, 'unauthorized') };
  }

  return { user, authHeader };
}
