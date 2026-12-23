import { fetch as expoFetch } from 'expo/fetch';

import { edgeFunctionHeaders } from '@/lib/edge-fetch';
import { functionsUrl } from '@/lib/supabase';
import { publicEnv } from '@/lib/public-env';

const configuredAiBackendUrl = (
  process.env.EXPO_PUBLIC_AI_BACKEND_URL?.trim() ||
  publicEnv.aiBackendUrl ||
  ''
).replace(/\/$/, '');

/** Railway Mastra origin when configured; otherwise empty and AI stays on Edge. */
export const aiBackendUrl = configuredAiBackendUrl;

type UrlPair = { primary: string; fallback: string | null };

function routedUrls(railwayPath: string, edgeFunction: string): UrlPair {
  const edgeUrl = functionsUrl ? `${functionsUrl}/${edgeFunction}` : '';
  if (aiBackendUrl) {
    return {
      primary: `${aiBackendUrl}${railwayPath}`,
      fallback: edgeUrl || null,
    };
  }
  return { primary: edgeUrl, fallback: null };
}

export function chatStreamUrls(): UrlPair {
  return routedUrls('/v1/chat/stream', 'deepseek-chat');
}

export function ragStreamUrls(): UrlPair {
  return routedUrls('/v1/rag/stream', 'rag-chat');
}

export function processDocumentUrls(): UrlPair {
  return routedUrls('/v1/documents/process', 'process-document');
}

export function ingestUrlUrls(): UrlPair {
  return routedUrls('/v1/documents/ingest-url', 'ingest-url');
}

export function generateImageUrls(): UrlPair {
  return routedUrls('/v1/images/generate', 'generate-image');
}

export function researchSearchUrls(): UrlPair {
  return routedUrls('/v1/research/search', 'web-search');
}

export function chatRequestHeaders(accessToken: string, targetUrl: string): Record<string, string> {
  if (aiBackendUrl && targetUrl.startsWith(aiBackendUrl)) {
    return {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    };
  }
  return edgeFunctionHeaders(accessToken);
}

export function shouldFallbackChatResponse(status: number): boolean {
  return status >= 500;
}

export const shouldFallbackAiResponse = shouldFallbackChatResponse;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export async function postAiJsonWithFallback(options: {
  urls: UrlPair;
  accessToken: string;
  body: unknown;
  fetchImpl?: FetchLike;
}): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? (expoFetch as FetchLike);
  const payload = JSON.stringify(options.body);

  const post = (targetUrl: string) =>
    fetchImpl(targetUrl, {
      method: 'POST',
      headers: chatRequestHeaders(options.accessToken, targetUrl),
      body: payload,
    });

  try {
    if (!options.urls.primary) throw new Error('Could not reach the AI service');
    const response = await post(options.urls.primary);
    if (
      options.urls.fallback &&
      options.urls.fallback !== options.urls.primary &&
      shouldFallbackAiResponse(response.status)
    ) {
      return await post(options.urls.fallback);
    }
    return response;
  } catch (error) {
    if (options.urls.fallback && options.urls.fallback !== options.urls.primary) {
      return await post(options.urls.fallback);
    }
    throw error;
  }
}
