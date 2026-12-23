// generate-image handler (Node port of the Supabase Edge Function)
// Authenticated image generation for the home Images tab.
// Reuses cost-effective OpenAI defaults from shared/openai-image.ts.

import { createClient } from '@supabase/supabase-js';

import {
  compactImagePrompt,
  generateDiagramPng,
  resolveOpenAiApiKey,
  uploadDiagramPng,
} from '../shared/openai-image.ts';
import { EntitlementError, loadEntitlements, requireFeature } from '../shared/entitlements.ts';

const ATTACHMENTS_BUCKET = 'attachments';
const SIGNED_URL_TTL_SEC = 3600;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_PROMPT_CHARS = 700;

function jsonError(message: string, status: number, code = 'error') {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** Visual treatment only. Does not restrict the subject. Keep prefixes short for cost. */
function stylePrefix(style: string | undefined): string {
  switch (style) {
    case 'photo':
      return 'Photorealistic photograph, natural light. ';
    case 'cinematic':
      return 'Cinematic still, dramatic lighting, shallow depth of field. ';
    case 'product':
      return 'Clean product photography, soft studio light, simple backdrop. ';
    case 'illustration':
      return 'Digital illustration, polished shapes, intentional color. ';
    case 'watercolor':
      return 'Watercolor painting, soft pigment edges, paper texture. ';
    case 'render':
      return 'High-quality 3D render, crisp materials, studio lighting. ';
    case 'diagram':
      return 'Clear labeled diagram, readable structure. ';
    case 'sketch':
      return 'Clean ink line sketch on white paper. ';
    case 'minimal':
      return 'Minimal composition, restrained palette, ample negative space. ';
    case 'open':
    default:
      return '';
  }
}

export async function handleGenerateImageRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonError('Method not allowed', 405, 'method_not_allowed');
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return jsonError('Missing Authorization header', 401, 'unauthorized');

  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonError('AI backend is not configured', 500, 'server_misconfigured');
  }

  const supabaseAuth = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: userError,
  } = await supabaseAuth.auth.getUser();
  if (userError || !user) return jsonError('Invalid or expired token', 401, 'unauthorized');

  const admin = createClient(supabaseUrl, serviceRoleKey);

  try {
    const entitlements = await loadEntitlements(admin, user.id);
    requireFeature(entitlements, 'image_generation');
  } catch (error) {
    if (error instanceof EntitlementError) {
      return jsonError(error.message, error.status, error.code);
    }
    throw error;
  }

  const openaiKey = await resolveOpenAiApiKey(admin);
  if (!openaiKey) {
    return jsonError('OPENAI_API_KEY is not configured', 500, 'not_configured');
  }

  let prompt = '';
  let style: string | undefined;
  let title = '';
  try {
    const body = await req.json();
    prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    style = typeof body?.style === 'string' ? body.style : undefined;
    title = typeof body?.title === 'string' ? body.title.trim() : '';
  } catch {
    return jsonError('Body must be JSON with a "prompt" string', 400, 'bad_request');
  }

  if (!prompt) return jsonError('prompt is required', 400, 'bad_request');

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Client disconnected.
        }
      };

      const sendProgress = (progress: number, label: string) => {
        send({ progress, label });
      };

      try {
        sendProgress(8, 'Preparing prompt');
        const imagePrompt = compactImagePrompt(
          `${stylePrefix(style)}${prompt}`.slice(0, MAX_PROMPT_CHARS),
        );
        const displayTitle = title || prompt.slice(0, 72);

        sendProgress(20, 'Starting generation');
        let drawProgress = 25;
        sendProgress(drawProgress, 'Generating image');
        const tick = setInterval(() => {
          drawProgress = Math.min(88, drawProgress + 3);
          sendProgress(drawProgress, 'Generating image');
        }, 1600);

        try {
          const image = await generateDiagramPng(openaiKey, imagePrompt);
          clearInterval(tick);

          sendProgress(92, 'Saving image');
          const path = await uploadDiagramPng(
            admin,
            user.id,
            image.bytes,
            image.contentType,
            image.extension,
          );

          const { data: signed, error: signError } = await admin.storage
            .from(ATTACHMENTS_BUCKET)
            .createSignedUrl(path, SIGNED_URL_TTL_SEC);
          if (signError || !signed?.signedUrl) {
            throw new Error(signError?.message ?? 'Failed to create signed URL');
          }

          sendProgress(100, 'Done');
          const { error: usageError } = await admin.from('usage_log').insert({
            user_id: user.id,
            model: 'gpt-image-1',
            prompt_tokens: 0,
            completion_tokens: 0,
            kind: 'image',
            feature: 'image_generation',
            provider_slug: 'openai',
            ok: true,
          });
          if (usageError) console.error('Failed to log image usage:', usageError);
          send({
            done: true,
            title: displayTitle,
            path,
            url: signed.signedUrl,
            mimeType: image.contentType,
          });
        } catch (drawErr) {
          clearInterval(tick);
          throw drawErr;
        }
      } catch (err) {
        console.error('generate-image failed:', err);
        const { error: failLogError } = await admin.from('usage_log').insert({
          user_id: user.id,
          model: 'gpt-image-1',
          prompt_tokens: 0,
          completion_tokens: 0,
          kind: 'image',
          feature: 'image_generation',
          provider_slug: 'openai',
          ok: false,
          error_code: 'generate_failed',
        });
        if (failLogError) console.error('Failed to log image error:', failLogError);
        send({
          error: {
            code: 'generate_failed',
            message: err instanceof Error ? err.message : 'Image generation failed',
          },
        });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
