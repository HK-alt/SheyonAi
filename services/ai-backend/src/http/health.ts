import { withCors } from '../auth/cors.ts';

export function healthResponse(req?: Request): Response {
  const response = Response.json({ success: true });
  return req ? withCors(req, response) : response;
}
