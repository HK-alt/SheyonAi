// OpenAI image generation for Diagram mode (commercial cost defaults).
// OPENAI_API_KEY never leaves the server — resolve via Deno.env or edge_secrets.
//
// Cost knobs (override with secrets / env):
//   OPENAI_IMAGE_MODEL   default gpt-image-2.5-flare (everyday tier, same token rate as Sunburst)
//   OPENAI_IMAGE_QUALITY forced to low (~$0.006 / 1024²). medium ~$0.013, high ~$0.053, max ~$0.21
//   OPENAI_IMAGE_SIZE    default 1024x1024; only 1024², 1536x1024, and 1024x1536 are accepted
//   OPENAI_IMAGE_FORMAT  default webp (smaller uploads/storage)

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

const ATTACHMENTS_BUCKET = 'attachments';

const OPENAI_IMAGES_URL = 'https://api.openai.com/v1/images/generations';

/** Prefer 2.5 Flare: fast everyday model. Quality, not the model name, is the cost multiplier. */
const IMAGE_MODEL = Deno.env.get('OPENAI_IMAGE_MODEL') ?? 'gpt-image-2.5-flare';
const IMAGE_FORMAT = (Deno.env.get('OPENAI_IMAGE_FORMAT') ?? 'webp').toLowerCase();

/** Flare defaults to `auto` if quality is omitted, and auto can bill like a higher tier. */
const COST_QUALITY = 'low';
const COST_SIZE = '1024x1024';
const ALLOWED_SIZES = new Set(['1024x1024', '1536x1024', '1024x1536']);

function resolveImageQuality(): string {
  const requested = (Deno.env.get('OPENAI_IMAGE_QUALITY') ?? COST_QUALITY).trim().toLowerCase();
  if (requested === COST_QUALITY) return COST_QUALITY;
  console.warn(`OPENAI_IMAGE_QUALITY=${requested} ignored; using ${COST_QUALITY} to keep image cost down`);
  return COST_QUALITY;
}

function resolveImageSize(): string {
  const requested = (Deno.env.get('OPENAI_IMAGE_SIZE') ?? COST_SIZE).trim().toLowerCase();
  if (ALLOWED_SIZES.has(requested)) return requested;
  console.warn(`OPENAI_IMAGE_SIZE=${requested} ignored; using ${COST_SIZE}`);
  return COST_SIZE;
}
const IMAGE_TIMEOUT_MS = 120_000;
/** Cap prompt tokens — text input is billed too. */
const MAX_IMAGE_PROMPT_CHARS = 700;

export type DiagramImageBrief = {
  title: string;
  imagePrompt: string;
  introText: string;
};

export type GeneratedDiagramImage = {
  path: string;
  title: string;
  alt: string;
  introText: string;
};

/** Reads OPENAI_API_KEY from Edge Function secrets, or private.edge_secrets. */
export async function resolveOpenAiApiKey(admin: SupabaseClient): Promise<string | null> {
  const fromEnv = Deno.env.get('OPENAI_API_KEY');
  if (fromEnv) return fromEnv;

  const { data, error } = await admin
    .from('edge_secrets')
    .select('value')
    .eq('name', 'OPENAI_API_KEY')
    .maybeSingle();
  if (error) {
    console.error('Failed to load OPENAI_API_KEY from edge_secrets:', error);
    return null;
  }
  return data?.value ?? null;
}

function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Trim + tighten prompts so we do not pay for long unused instructions. */
export function compactImagePrompt(prompt: string): string {
  let text = prompt.replace(/\s+/g, ' ').trim();
  if (text.length <= MAX_IMAGE_PROMPT_CHARS) return text;
  return `${text.slice(0, MAX_IMAGE_PROMPT_CHARS - 1).trim()}…`;
}

function contentTypeForFormat(format: string): string {
  if (format === 'jpeg' || format === 'jpg') return 'image/jpeg';
  if (format === 'png') return 'image/png';
  return 'image/webp';
}

function extensionForFormat(format: string): string {
  if (format === 'jpeg' || format === 'jpg') return 'jpg';
  if (format === 'png') return 'png';
  return 'webp';
}

function buildImageRequestBody(prompt: string): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: IMAGE_MODEL,
    prompt,
    size: resolveImageSize(),
    quality: resolveImageQuality(),
    n: 1,
  };
  // Prefer WebP to cut storage + signed-URL bandwidth (not generation tokens).
  if (IMAGE_FORMAT === 'webp' || IMAGE_FORMAT === 'jpeg' || IMAGE_FORMAT === 'jpg') {
    body.output_format = IMAGE_FORMAT === 'jpg' ? 'jpeg' : IMAGE_FORMAT;
    body.output_compression = 80;
  } else if (IMAGE_FORMAT === 'png') {
    body.output_format = 'png';
  }
  return body;
}

/** Calls OpenAI Images API and returns image bytes. */
export async function generateDiagramPng(
  apiKey: string,
  imagePrompt: string,
): Promise<{ bytes: Uint8Array; contentType: string; extension: string }> {
  const prompt = compactImagePrompt(imagePrompt);
  const body = buildImageRequestBody(prompt);

  const res = await fetch(OPENAI_IMAGES_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenAI images ${res.status}: ${text.slice(0, 400)}`);
  }

  const json = (await res.json()) as {
    data?: Array<{ b64_json?: string; url?: string }>;
    usage?: unknown;
  };
  if (json.usage) {
    console.log('diagram_image_usage', JSON.stringify(json.usage));
  }

  const item = json.data?.[0];
  if (!item) throw new Error('OpenAI images response missing data');

  const contentType = contentTypeForFormat(IMAGE_FORMAT);
  const extension = extensionForFormat(IMAGE_FORMAT);

  if (item.b64_json) {
    return { bytes: decodeBase64(item.b64_json), contentType, extension };
  }

  if (item.url) {
    const imgRes = await fetch(item.url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
    if (!imgRes.ok) throw new Error(`Failed to download generated image: ${imgRes.status}`);
    return {
      bytes: new Uint8Array(await imgRes.arrayBuffer()),
      contentType,
      extension,
    };
  }

  throw new Error('OpenAI images response missing b64_json and url');
}

/** Uploads diagram bytes to the attachments bucket under userId/diagrams/. */
export async function uploadDiagramPng(
  admin: SupabaseClient,
  userId: string,
  bytes: Uint8Array,
  contentType = 'image/png',
  extension = 'png',
): Promise<string> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${userId}/diagrams/${id}.${extension}`;
  const { error } = await admin.storage.from(ATTACHMENTS_BUCKET).upload(path, bytes, {
    contentType,
    upsert: false,
  });
  if (error) throw new Error(`Failed to upload diagram image: ${error.message}`);
  return path;
}

/**
 * Parses DeepSeek's non-streamed reply into intro + title + imagePrompt.
 * Expects: one intro sentence, then one ```json fence with { title, imagePrompt }.
 */
export function parseDiagramImageBrief(raw: string): DiagramImageBrief | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const fenceRe = /```(?:json)?\s*\n([\s\S]*?)```/i;
  const match = fenceRe.exec(trimmed);
  let jsonBody = match?.[1]?.trim() ?? '';
  let introText = match ? trimmed.slice(0, match.index).trim() : '';

  if (!jsonBody) {
    // Fallback: whole reply is a JSON object
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      jsonBody = trimmed.slice(start, end + 1);
      introText = trimmed.slice(0, start).trim();
    }
  }

  if (!jsonBody.startsWith('{')) return null;

  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(jsonBody) as Record<string, unknown>;
  } catch {
    return null;
  }

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const imagePrompt =
    typeof obj.imagePrompt === 'string'
      ? obj.imagePrompt.trim()
      : typeof obj.prompt === 'string'
        ? obj.prompt.trim()
        : '';

  if (!imagePrompt) return null;

  return {
    title: title || 'Teaching diagram',
    imagePrompt: compactImagePrompt(imagePrompt),
    introText: introText || `Here is a labeled teaching diagram of ${title || 'the topic'}.`,
  };
}

/** Builds the assistant message content the client will parse. */
export function formatDiagramImageMessage(
  introText: string,
  title: string,
  path: string,
  alt?: string,
): string {
  const payload = {
    kind: 'diagramImage',
    title,
    path,
    alt: alt || title,
  };
  return `${introText}\n\n\`\`\`json\n${JSON.stringify(payload)}\n\`\`\``;
}
