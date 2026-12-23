/**
 * One-shot port of Deno Edge chat modules into the Node Mastra service.
 * Re-run after Edge Function chat changes so Railway stays in sync.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '../../..');
const srcRoot = join(here, '../src');

const sharedFiles = [
  'entitlements.ts',
  'deepseek-vision.ts',
  'openai-image.ts',
  'dzongkha-chat-grammar.ts',
  'dzongkha-long-form.ts',
  'rag-ingest.ts',
  'rag-retrieval.ts',
  'pdf-page-images.ts',
  'tesseract-ocr.ts',
];

function transformCommon(source) {
  return source
    .replaceAll("from 'npm:@supabase/supabase-js@2'", "from '@supabase/supabase-js'")
    .replaceAll('from "npm:@supabase/supabase-js@2"', 'from "@supabase/supabase-js"')
    .replaceAll("import('npm:pdfjs-dist@4/legacy/build/pdf.mjs')", "import('pdfjs-dist/legacy/build/pdf.mjs')")
    .replaceAll("import('npm:jpeg-js@0.4.4')", "import('jpeg-js')")
    .replaceAll("import('npm:tesseract.js@5')", "import('tesseract.js')")
    .replaceAll("import('npm:mammoth@1')", "import('mammoth')")
    .replace(/Deno\.env\.get\('([^']+)'\)/g, 'process.env.$1')
    .replace(/Deno\.env\.get\("([^"]+)"\)/g, 'process.env.$1');
}

function applyNodeFixes(file, source) {
  source = source.replace(/\r\n/g, '\n');
  if (file === 'rag-ingest.ts') {
    return source
      .replace(
        ".map((item: { str?: string }) => item.str ?? '')",
        ".map((item) => ('str' in item ? item.str ?? '' : ''))",
      )
      .replace(
        'mammoth.extractRawText({ buffer: bytes.buffer })',
        'mammoth.extractRawText({ buffer: Buffer.from(bytes) })',
      );
  }
  if (file === 'entitlements.ts') {
    return source.replace(
      `  if (entitlements.is_disabled) {
    throw new EntitlementError(
      'This account has been disabled. Contact an administrator.',
      403,
      'account_disabled',
    );
  }
  if (entitlements.features[feature]) return;`,
      `  if (entitlements.is_disabled) {
    throw new EntitlementError(
      'This account has been disabled. Contact an administrator.',
      403,
      'account_disabled',
    );
  }
  if (entitlements.maintenance_mode && !entitlements.is_admin) {
    throw new EntitlementError(
      'Sheyon Ai is in maintenance mode. Please try again later.',
      503,
      'maintenance',
    );
  }
  if (entitlements.features[feature]) return;`,
    );
  }
  if (file === 'tesseract-ocr.ts') {
    return source
      .replace(
        "const blob = new Blob([bytes], { type: mimeType || 'image/jpeg' });",
        "const blob = new Blob([Buffer.from(bytes)], { type: mimeType || 'image/jpeg' });",
      )
      .replace(
        `    const result = await withTimeout(
      worker.recognize(blob),
      OCR_IMAGE_TIMEOUT_MS,
      'Tesseract recognize',
    );
    const text = typeof result?.data?.text === 'string' ? result.data.text.trim() : '';`,
        `    const result = (await withTimeout(
      worker.recognize(blob),
      OCR_IMAGE_TIMEOUT_MS,
      'Tesseract recognize',
    )) as { data?: { text?: string } };
    const text = typeof result?.data?.text === 'string' ? result.data.text.trim() : '';`,
      );
  }
  return source;
}

function addServerMisconfiguredGuard(source) {
  const needle = `  const admin = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );`;
  if (!source.includes(needle)) {
    throw new Error('Failed to find admin client construction for misconfigured guard');
  }
  if (source.includes("return jsonError('AI backend is not configured', 500, 'server_misconfigured');")) {
    return source;
  }
  return source.replace(
    needle,
    `  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return jsonError('AI backend is not configured', 500, 'server_misconfigured');
  }

  const admin = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );`,
  );
}

function portEdgeHandler(edgeRelativePath, exportName) {
  let source = readFileSync(join(repoRoot, edgeRelativePath), 'utf8');
  source = transformCommon(source)
    .replaceAll("from '../_shared/", "from '../shared/")
    .replace(
      'Deno.serve(async (req) => {',
      `export async function ${exportName}(req: Request): Promise<Response> {`,
    );
  if (!source.includes(`export async function ${exportName}`)) {
    throw new Error(`Failed to convert Deno.serve into ${exportName}`);
  }
  source = addServerMisconfiguredGuard(source);
  source = source.replace(/\n\}\);\s*$/, '\n}\n');
  return source;
}

mkdirSync(join(srcRoot, 'shared'), { recursive: true });
mkdirSync(join(srcRoot, 'chat'), { recursive: true });
mkdirSync(join(srcRoot, 'rag'), { recursive: true });
mkdirSync(join(srcRoot, 'ingest'), { recursive: true });

for (const file of sharedFiles) {
  const input = readFileSync(join(repoRoot, 'supabase/functions/_shared', file), 'utf8');
  writeFileSync(join(srcRoot, 'shared', file), applyNodeFixes(file, transformCommon(input)));
}

let chat = readFileSync(join(repoRoot, 'supabase/functions/deepseek-chat/index.ts'), 'utf8');
chat = transformCommon(chat)
  .replaceAll("from '../_shared/", "from '../shared/")
  .replace(
    'Deno.serve(async (req) => {',
    'export async function handleChatRequest(req: Request): Promise<Response> {',
  );

if (!chat.includes('export async function handleChatRequest')) {
  throw new Error('Failed to convert Deno.serve into handleChatRequest');
}

chat = chat.replace(
  `  const admin = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );`,
  `  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return jsonError('AI backend is not configured', 500, 'server_misconfigured');
  }

  const admin = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );`,
);

chat = chat.replace(/\n\}\);\s*$/, '\n}\n');

writeFileSync(join(srcRoot, 'chat/handle-chat-request.ts'), chat);

writeFileSync(
  join(srcRoot, 'rag/handle-rag-chat-request.ts'),
  portEdgeHandler('supabase/functions/rag-chat/index.ts', 'handleRagChatRequest'),
);
writeFileSync(
  join(srcRoot, 'ingest/handle-process-document-request.ts'),
  portEdgeHandler('supabase/functions/process-document/index.ts', 'handleProcessDocumentRequest'),
);
writeFileSync(
  join(srcRoot, 'ingest/handle-ingest-url-request.ts'),
  portEdgeHandler('supabase/functions/ingest-url/index.ts', 'handleIngestUrlRequest'),
);

console.log('Ported shared chat/RAG modules, deepseek-chat, rag-chat, process-document, and ingest-url.');
