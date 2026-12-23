const base = (process.env.AI_BACKEND_URL ?? 'http://127.0.0.1:4111').replace(/\/$/, '');

async function check(name, fn) {
  try {
    await fn();
    console.log(`ok  ${name}`);
  } catch (error) {
    console.error(`fail  ${name}`);
    console.error(error);
    process.exitCode = 1;
  }
}

await check('health', async () => {
  const response = await fetch(`${base}/health`);
  if (!response.ok) throw new Error(`health status ${response.status}`);
  const body = await response.json();
  if (body?.success !== true) throw new Error(`unexpected health body ${JSON.stringify(body)}`);
});

await check('chat requires jwt', async () => {
  const response = await fetch(`${base}/v1/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId: '00000000-0000-0000-0000-000000000000' }),
  });
  if (response.status !== 401) {
    throw new Error(`expected 401, got ${response.status}`);
  }
});

await check('mastra agents are not public', async () => {
  const response = await fetch(`${base}/api/agents`);
  if (response.status !== 404) {
    throw new Error(`expected 404 for /api/agents, got ${response.status}`);
  }
});

await check('rag stream requires jwt', async () => {
  const response = await fetch(`${base}/v1/rag/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId: '00000000-0000-0000-0000-000000000000' }),
  });
  if (response.status !== 401) {
    throw new Error(`expected 401, got ${response.status}`);
  }
});

await check('process document requires jwt', async () => {
  const response = await fetch(`${base}/v1/documents/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentId: '00000000-0000-0000-0000-000000000000',
      storagePath: 'missing.txt',
    }),
  });
  if (response.status !== 401) {
    throw new Error(`expected 401, got ${response.status}`);
  }
});

await check('ingest url requires jwt', async () => {
  const response = await fetch(`${base}/v1/documents/ingest-url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com' }),
  });
  if (response.status !== 401) {
    throw new Error(`expected 401, got ${response.status}`);
  }
});

await check('image generate requires jwt', async () => {
  const response = await fetch(`${base}/v1/images/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'a red apple' }),
  });
  if (response.status !== 401) {
    throw new Error(`expected 401, got ${response.status}`);
  }
});

await check('research search requires jwt', async () => {
  const response = await fetch(`${base}/v1/research/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: 'photosynthesis', source: 'web' }),
  });
  if (response.status !== 401) {
    throw new Error(`expected 401, got ${response.status}`);
  }
});

await check('invalid jwt is rejected', async () => {
  const response = await fetch(`${base}/v1/chat/stream`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer invalid.jwt.token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ conversationId: '00000000-0000-0000-0000-000000000000' }),
  });
  if (response.status !== 401) {
    throw new Error(`expected 401 for invalid jwt, got ${response.status}`);
  }
});

await check('cors allowlists local expo', async () => {
  const response = await fetch(`${base}/health`, {
    headers: { Origin: 'http://localhost:8081' },
  });
  const allowed = response.headers.get('access-control-allow-origin');
  if (allowed !== 'http://localhost:8081') {
    throw new Error(`expected localhost CORS, got ${allowed}`);
  }
});

await check('cors rejects unknown origins', async () => {
  const response = await fetch(`${base}/health`, {
    headers: { Origin: 'http://evil.example' },
  });
  const allowed = response.headers.get('access-control-allow-origin');
  if (allowed === 'http://evil.example' || allowed === '*') {
    throw new Error(`unexpected CORS allow for unknown origin: ${allowed}`);
  }
});
