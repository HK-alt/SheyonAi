# SheyonAI AI backend (Railway + Mastra)

Phase 1 hosts all-subject chat on Railway. Supabase remains auth, database, storage, and pgvector. The existing `deepseek-chat` Edge Function stays deployed as fallback.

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

## Railway

1. New service from this repo, root directory `services/ai-backend`.
2. Region: Singapore (`asia-southeast1-eqsg3a`).
3. Health check path: `/health`.
4. Variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, optional model overrides, `CORS_ORIGINS` (include the production web origin).
5. After the service is live, set `EXPO_PUBLIC_AI_BACKEND_URL` in the Expo app.

Do not expose Mastra `/api/agents` publicly; production traffic uses `/v1/chat/stream`.
