const DEFAULT_ORIGINS = [
  'http://localhost:8081',
  'http://localhost:19006',
  'http://127.0.0.1:8081',
  'http://127.0.0.1:19006',
  'https://sheyonai.app',
  'https://www.sheyonai.app',
  'https://sheyon-ai.vercel.app',
];

function allowedOrigins(): string[] {
  const extra = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return [...new Set([...DEFAULT_ORIGINS, ...extra])];
}

export function isOriginAllowed(origin: string | null | undefined): boolean {
  if (!origin) return true;
  return (
    allowedOrigins().includes(origin) ||
    origin.startsWith('exp://') ||
    origin.startsWith('sheyonai://')
  );
}

export function corsOriginFor(origin: string | undefined): string {
  if (!origin) return '*';
  return isOriginAllowed(origin) ? origin : '';
}

export function corsHeadersFor(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };

  const allowed = corsOriginFor(origin ?? undefined);
  if (allowed) {
    headers['Access-Control-Allow-Origin'] = allowed;
  }

  return headers;
}

export function withCors(req: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  headers.delete('Access-Control-Allow-Origin');
  headers.delete('Access-Control-Allow-Headers');
  headers.delete('Access-Control-Allow-Methods');
  for (const [key, value] of Object.entries(corsHeadersFor(req))) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
