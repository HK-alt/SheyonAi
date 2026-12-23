import { Mastra } from '@mastra/core';
import { registerApiRoute } from '@mastra/core/server';

import { corsHeadersFor, corsOriginFor } from '../auth/cors.ts';
import { handleChatStream } from '../http/chat-stream.ts';
import { handleGenerateImage } from '../http/generate-image.ts';
import { handleIngestUrl } from '../http/ingest-url.ts';
import { handleProcessDocument } from '../http/process-document.ts';
import { handleRagStream } from '../http/rag-stream.ts';
import { handleWebSearch } from '../http/web-search.ts';
import { healthResponse } from '../http/health.ts';
import { sheyonTutorAgent } from './agents/sheyon-tutor-agent.ts';

const notFound = async () => new Response('Not Found', { status: 404 });

export const mastra = new Mastra({
  agents: { sheyonTutorAgent },
  server: {
    host: '0.0.0.0',
    port: process.env.PORT ? Number(process.env.PORT) : 4111,
    cors: {
      origin: (origin) => corsOriginFor(origin),
      allowHeaders: ['authorization', 'x-client-info', 'apikey', 'content-type'],
      allowMethods: ['GET', 'POST', 'OPTIONS'],
    },
    middleware: [
      async (c, next) => {
        if (c.req.method === 'OPTIONS') {
          return new Response(null, { status: 204, headers: corsHeadersFor(c.req.raw) });
        }
        await next();
      },
      { path: '/api/*', handler: notFound },
      { path: '/swagger-ui', handler: notFound },
      { path: '/swagger-ui/*', handler: notFound },
    ],
    apiRoutes: [
      registerApiRoute('/health', {
        method: 'GET',
        requiresAuth: false,
        handler: async (c) => healthResponse(c.req.raw),
      }),
      registerApiRoute('/v1/chat/stream', {
        method: 'POST',
        requiresAuth: false,
        handler: async (c) => handleChatStream(c.req.raw),
      }),
      registerApiRoute('/v1/rag/stream', {
        method: 'POST',
        requiresAuth: false,
        handler: async (c) => handleRagStream(c.req.raw),
      }),
      registerApiRoute('/v1/documents/process', {
        method: 'POST',
        requiresAuth: false,
        handler: async (c) => handleProcessDocument(c.req.raw),
      }),
      registerApiRoute('/v1/documents/ingest-url', {
        method: 'POST',
        requiresAuth: false,
        handler: async (c) => handleIngestUrl(c.req.raw),
      }),
      registerApiRoute('/v1/images/generate', {
        method: 'POST',
        requiresAuth: false,
        handler: async (c) => handleGenerateImage(c.req.raw),
      }),
      registerApiRoute('/v1/research/search', {
        method: 'POST',
        requiresAuth: false,
        handler: async (c) => handleWebSearch(c.req.raw),
      }),
    ],
  },
});
