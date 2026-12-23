import { fetch as expoFetch } from 'expo/fetch';
import { useCallback, useRef, useState } from 'react';

import {
  chatRequestHeaders,
  generateImageUrls,
  shouldFallbackAiResponse,
} from '@/lib/ai-backend';
import { supabase } from '@/lib/supabase';
import type { GenerationProgress } from '@/types/chat';

export type ImageStyle =
  | 'open'
  | 'photo'
  | 'cinematic'
  | 'product'
  | 'illustration'
  | 'watercolor'
  | 'render'
  | 'diagram'
  | 'sketch'
  | 'minimal';

export type GeneratedImageResult = {
  title: string;
  path: string;
  url: string;
  mimeType: string;
};

type GenerateArgs = {
  prompt: string;
  style?: ImageStyle;
  title?: string;
};

async function openGenerateImageStream(options: {
  accessToken: string;
  body: { prompt: string; style: ImageStyle; title?: string };
  signal: AbortSignal;
}): Promise<Response> {
  const payload = JSON.stringify(options.body);
  const { primary, fallback } = generateImageUrls();

  const openTarget = async (targetUrl: string) => {
    const response = await expoFetch(targetUrl, {
      method: 'POST',
      headers: chatRequestHeaders(options.accessToken, targetUrl),
      body: payload,
      signal: options.signal,
    });
    if (response.ok && response.body) return response;

    const text = await response.text();
    let message = `Request failed (${response.status})`;
    try {
      message = JSON.parse(text)?.error?.message ?? message;
    } catch {
      // keep generic
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = response.status;
    throw err;
  };

  try {
    if (!primary) throw new Error('Could not reach the image service');
    return await openTarget(primary);
  } catch (error) {
    if (options.signal.aborted) throw error;
    const status = (error as { status?: number } | null)?.status;
    if (typeof status === 'number' && !shouldFallbackAiResponse(status)) {
      throw error;
    }
    if (fallback && fallback !== primary) {
      return await openTarget(fallback);
    }
    throw error;
  }
}

export function useGenerateImage() {
  const abortRef = useRef<AbortController | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [result, setResult] = useState<GeneratedImageResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
    setProgress(null);
  }, []);

  const generate = useCallback(async ({ prompt, style = 'open', title }: GenerateArgs) => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('Enter a prompt for the image.');
      return null;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      setError('You must be signed in to generate images.');
      return null;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsGenerating(true);
    setError(null);
    setResult(null);
    setProgress({ percent: 5, label: 'Starting' });

    try {
      const response = await openGenerateImageStream({
        accessToken: session.access_token,
        body: { prompt: trimmed, style, title },
        signal: controller.signal,
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResult: GeneratedImageResult | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine.startsWith('data:')) continue;
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(trimmedLine.slice(5).trim());
          } catch {
            continue;
          }

          if (typeof payload.progress === 'number') {
            setProgress({
              percent: Math.max(0, Math.min(100, Math.round(payload.progress))),
              label: typeof payload.label === 'string' ? payload.label : 'Generating image',
            });
          }

          if (payload.error) {
            throw new Error(
              (payload.error as { message?: string })?.message ?? 'Image generation failed',
            );
          }

          if (payload.done === true) {
            finalResult = {
              title: typeof payload.title === 'string' ? payload.title : trimmed.slice(0, 72),
              path: String(payload.path ?? ''),
              url: String(payload.url ?? ''),
              mimeType: typeof payload.mimeType === 'string' ? payload.mimeType : 'image/webp',
            };
            if (!finalResult.path || !finalResult.url) {
              throw new Error('Image generation returned an incomplete result');
            }
          }
        }
      }

      if (!finalResult) throw new Error('Image generation ended without a result');
      setResult(finalResult);
      setProgress({ percent: 100, label: 'Done' });
      return finalResult;
    } catch (err) {
      if (controller.signal.aborted) {
        setError(null);
        return null;
      }
      const message = err instanceof Error ? err.message : 'Image generation failed';
      setError(message);
      return null;
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsGenerating(false);
    }
  }, []);

  return { generate, stop, isGenerating, progress, result, error, setResult, setError };
}
