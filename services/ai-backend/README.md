# SheyonAI AI backend (Railway + Mastra)

Phase 1 hosts all-subject chat on Railway. Phase 2 also hosts Documents RAG and ingest. Phase 3 hosts image generation and Research search. Supabase remains auth, database, storage, and pgvector. The existing `deepseek-chat`, `rag-chat`, `process-document`, `ingest-url`, `generate-image`, and `web-search` Edge Functions stay deployed as fallback.

## Local

```bash
cd services/ai-backend
copy .env.example .env   # fill secrets
npm install
npm run port             # refresh Node copies of Edge chat modules
npm run dev
```

Health: `GET http://localhost:4111/health`

Chat: `POST http://localhost:4111/v1/chat/stream` with the same body and SSE contract as `deepseek-chat`.

RAG: `POST http://localhost:4111/v1/rag/stream` with the same body and SSE contract as `rag-chat`.

Ingest: `POST /v1/documents/process` and `POST /v1/documents/ingest-url` with the same JSON contracts as the Edge Functions.

Images: `POST /v1/images/generate` with the same body and SSE contract as `generate-image`.

Research: `POST /v1/research/search` with the same JSON contract as `web-search`.

## Railway

1. New service from this repo, root directory `services/ai-backend`.
2. Region: Singapore (`asia-southeast1-eqsg3a`).
3. Health check path: `/health`.
4. Variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, optional model overrides, `CORS_ORIGINS` (include the production web origin).
5. After the service is live, set `EXPO_PUBLIC_AI_BACKEND_URL` in the Expo app.

Do not expose Mastra `/api/agents` publicly; production traffic uses `/v1/chat/stream`, `/v1/rag/stream`, `/v1/documents/*`, `/v1/images/generate`, and `/v1/research/search`.
