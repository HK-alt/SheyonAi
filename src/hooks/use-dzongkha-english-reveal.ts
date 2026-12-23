import { fetch as expoFetch } from 'expo/fetch';

import { chatRequestHeaders, chatStreamUrls, shouldFallbackChatResponse } from '@/lib/ai-backend';
import { supabase } from '@/lib/supabase';
import { englishRevealSourceText } from '@/subject/dzongkha-lab/english-reveal';

const cache = new Map<string, string>();

export function getCachedDzongkhaEnglish(messageId: string): string | null {
  return cache.get(messageId) ?? null;
}

export function setCachedDzongkhaEnglish(messageId: string, english: string) {
  cache.set(messageId, english);
}

async function postEnglishReveal(
  targetUrl: string,
  accessToken: string,
  conversationId: string,
  text: string,
): Promise<Response> {
  return expoFetch(targetUrl, {
    method: 'POST',
    headers: chatRequestHeaders(accessToken, targetUrl),
    body: JSON.stringify({
      action: 'translateDzongkhaToEnglish',
      conversationId,
      text,
    }),
  });
}

export async function requestDzongkhaEnglishReveal(options: {
  conversationId: string;
  messageId: string;
  content: string;
}): Promise<string> {
  const cached = cache.get(options.messageId);
  if (cached) return cached;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('You must be signed in to reveal English.');
  }

  const { primary, fallback } = chatStreamUrls();
  if (!primary) {
    throw new Error('Translation is not configured.');
  }

  const text = englishRevealSourceText(options.content).trim();
  if (!text) {
    throw new Error('Nothing to translate.');
  }

  let response: Response;
  try {
    response = await postEnglishReveal(primary, session.access_token, options.conversationId, text);
    if (!response.ok && fallback && fallback !== primary && shouldFallbackChatResponse(response.status)) {
      response = await postEnglishReveal(fallback, session.access_token, options.conversationId, text);
    }
  } catch (error) {
    if (!fallback || fallback === primary) throw error;
    response = await postEnglishReveal(fallback, session.access_token, options.conversationId, text);
  }

  const payload = (await response.json().catch(() => null)) as
    | { english?: string; error?: { message?: string } }
    | null;

  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Could not reveal English.');
  }

  const english = payload?.english?.trim() ?? '';
  if (!english) {
    throw new Error('English translation was empty.');
  }

  cache.set(options.messageId, english);
  return english;
}
