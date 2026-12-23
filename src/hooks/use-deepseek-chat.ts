import { fetch as expoFetch } from 'expo/fetch';
import { useCallback, useRef } from 'react';

import { chatRequestHeaders, chatStreamUrls, shouldFallbackChatResponse } from '@/lib/ai-backend';
import { supabase } from '@/lib/supabase';

export type DeepSeekUsage = {
  prompt_tokens: number;
  completion_tokens: number;
};

export type StreamReplyResult = {
  /** Full assistant reply accumulated so far (partial when aborted). */
  fullText: string;
  /** DB id of the persisted assistant message, when the stream completed. */
  messageId: string | null;
  usage: DeepSeekUsage | null;
  aborted: boolean;
};

type StreamReplyOptions = {
  conversationId: string;
  /** Subject mode; the Edge Function adds tutor instructions for it. */
  subject?: string;
  /** When true, the Edge Function adds mind-map formatting instructions. */
  mindMap?: boolean;
  /** Coding workspace sub-mode. */
  codingMode?: string;
  /** Personal Tutor workspace sub-mode. */
  tutorMode?: string;
  /** Personal Tutor learner level. */
  tutorLevel?: string;
  /** Global education level from Settings. */
  learningLevel?: string;
  /** Kindergarten activity mode. */
  kindergartenMode?: string;
  /** Kindergarten learning stage topic. */
  kindergartenStage?: string;
  /** Math workspace sub-mode (Solve). */
  mathMode?: string;
  /** Biology generate mode (3D anatomy or simulation). */
  biologyMode?: string;
  /** Physics generate mode (graph, diagram, lab, or field 3D). */
  physicsMode?: string;
  /** Chemistry generate mode (graph, diagram, lab, or molecule 3D). */
  chemistryMode?: string;
  /** Geography generate mode (graph, diagram, lab, or map). */
  geographyMode?: string;
  /** History generate mode (timeline, diagram, lab, or map). */
  historyMode?: string;
  /** English generate mode (essay, diagram, lab, or map). */
  englishMode?: string;
  /** Dzongkha generate mode (library RAG, or vocab/diagram/lab/map). */
  dzongkhaMode?: string;
  /** Home Tools D3 tree visualization layout. */
  treeVizMode?: string;
  /** When true, generates structured slide JSON for a .pptx presentation. */
  presentation?: boolean;
  /** Use the same token as the send flow; falls back to getSession() when omitted. */
  accessToken?: string;
  /** Called for every received token with the accumulated text so far. */
  onDelta: (fullText: string) => void;
  /** Diagram / Dzongkha Chat grammar-check progress from SSE `{ progress, label? }`. */
  onProgress?: (percent: number, label?: string) => void;
};

const MAX_CONNECT_ATTEMPTS = 2;

async function resolveAccessToken(explicit?: string): Promise<string> {
  if (explicit) return explicit;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('You must be signed in to chat.');
  }
  return session.access_token;
}

async function openStream(
  conversationId: string,
  subject: string | undefined,
  mindMap: boolean | undefined,
  codingMode: string | undefined,
  tutorMode: string | undefined,
  tutorLevel: string | undefined,
  learningLevel: string | undefined,
  kindergartenMode: string | undefined,
  kindergartenStage: string | undefined,
  mathMode: string | undefined,
  biologyMode: string | undefined,
  physicsMode: string | undefined,
  chemistryMode: string | undefined,
  geographyMode: string | undefined,
  historyMode: string | undefined,
  englishMode: string | undefined,
  dzongkhaMode: string | undefined,
  treeVizMode: string | undefined,
  presentation: boolean | undefined,
  accessToken: string,
  signal: AbortSignal,
  longFormJobId?: string,
) {
  const payload = JSON.stringify({
    conversationId,
    subject,
    mindMap: mindMap === true ? true : undefined,
    codingMode,
    tutorMode,
    tutorLevel,
    learningLevel,
    kindergartenMode,
    kindergartenStage,
    mathMode,
    biologyMode,
    physicsMode,
    chemistryMode,
    geographyMode,
    historyMode,
    englishMode,
    dzongkhaMode,
    treeVizMode,
    presentation: presentation === true ? true : undefined,
    longFormJobId,
  });

  const { primary, fallback } = chatStreamUrls();

  const openTarget = async (targetUrl: string) => {
    let lastError: unknown;
    for (let attempt = 0; attempt < MAX_CONNECT_ATTEMPTS; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 600));
      try {
        const response = await expoFetch(targetUrl, {
          method: 'POST',
          headers: chatRequestHeaders(accessToken, targetUrl),
          body: payload,
          signal,
        });
        if (response.ok && response.body) return response;

        const text = await response.text();
        let message = `Request failed (${response.status})`;
        try {
          message = JSON.parse(text)?.error?.message ?? message;
        } catch {
          // Non-JSON error body; keep the generic message.
        }
        const httpError = Object.assign(new Error(message), { status: response.status });
        lastError = httpError;
        if (!shouldFallbackChatResponse(response.status)) {
          throw httpError;
        }
      } catch (error) {
        if (signal.aborted) throw error;
        const status = (error as { status?: number } | null)?.status;
        if (typeof status === 'number' && !shouldFallbackChatResponse(status)) {
          throw error;
        }
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Could not reach the AI service');
  };

  try {
    if (!primary) throw new Error('Could not reach the AI service');
    return await openTarget(primary);
  } catch (error) {
    if (signal.aborted) throw error;
    const status = (error as { status?: number } | null)?.status;
    if (typeof status === 'number' && !shouldFallbackChatResponse(status)) {
      throw error;
    }
    if (fallback && fallback !== primary) {
      return await openTarget(fallback);
    }
    throw error;
  }
}

/**
 * Streams an AI reply for a conversation through Railway when configured,
 * otherwise through the deepseek-chat Edge Function. History is loaded
 * server-side, so the pending user message must already be persisted.
 */
export function useDeepSeekChat() {
  const abortRef = useRef<AbortController | null>(null);

  const streamReply = useCallback(
    async ({
      conversationId,
      subject,
      mindMap,
      codingMode,
      tutorMode,
      tutorLevel,
      learningLevel,
      kindergartenMode,
      kindergartenStage,
      mathMode,
      biologyMode,
      physicsMode,
      chemistryMode,
      geographyMode,
      historyMode,
      englishMode,
      dzongkhaMode,
      treeVizMode,
      presentation,
      accessToken,
      onDelta,
      onProgress,
    }: StreamReplyOptions): Promise<StreamReplyResult> => {
      const token = await resolveAccessToken(accessToken);

      const controller = new AbortController();
      abortRef.current?.abort();
      abortRef.current = controller;

      const result: StreamReplyResult = {
        fullText: '',
        messageId: null,
        usage: null,
        aborted: false,
      };

      try {
        let longFormJobId: string | undefined;
        let batches = 0;
        while (batches < 16) {
          batches += 1;
          const response = await openStream(
            conversationId,
            subject,
            mindMap,
            codingMode,
            tutorMode,
            tutorLevel,
            learningLevel,
            kindergartenMode,
            kindergartenStage,
            mathMode,
            biologyMode,
            physicsMode,
            chemistryMode,
            geographyMode,
            historyMode,
            englishMode,
            dzongkhaMode,
            treeVizMode,
            presentation,
            token,
            controller.signal,
            longFormJobId,
          );

          const reader = response.body!.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let continueJobId: string | null = null;
          let sawDone = false;

          const applySseLine = (line: string): boolean => {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) return false;

            let payload: Record<string, unknown>;
            try {
              payload = JSON.parse(trimmed.slice(5).trim());
            } catch {
              return false;
            }

            let textChanged = false;
            if (payload.snapshot === true && typeof payload.delta === 'string') {
              result.fullText = payload.delta;
              textChanged = true;
            } else if (typeof payload.replace === 'string') {
              result.fullText = payload.replace;
              textChanged = true;
            } else if (typeof payload.delta === 'string') {
              result.fullText += payload.delta;
              textChanged = true;
            }
            // Progress, continue, done, and error can share one SSE payload.
            if (typeof payload.progress === 'number' && Number.isFinite(payload.progress)) {
              const percent = Math.max(0, Math.min(100, Math.round(payload.progress)));
              const label =
                typeof payload.label === 'string'
                  ? payload.label
                  : typeof payload.status === 'string'
                    ? payload.status
                    : undefined;
              onProgress?.(percent, label);
            }
            if (payload.error) {
              throw new Error(
                (payload.error as { message?: string })?.message ?? 'The AI response failed.',
              );
            }
            if (
              payload.continue &&
              typeof payload.continue === 'object' &&
              typeof (payload.continue as { jobId?: unknown }).jobId === 'string'
            ) {
              continueJobId = (payload.continue as { jobId: string }).jobId;
            }
            if (payload.done) {
              sawDone = true;
              result.messageId = (payload.messageId as string) ?? null;
              result.usage = (payload.usage as DeepSeekUsage) ?? null;
            }
            return textChanged;
          };

          const consumeSseBuffer = (flush: boolean) => {
            const lines = buffer.split('\n');
            buffer = flush ? '' : (lines.pop() ?? '');
            let textChanged = false;
            for (const line of lines) {
              if (applySseLine(line)) textChanged = true;
            }
            // One UI update per network chunk — not per SSE line (avoids max update depth).
            if (textChanged) {
              onDelta(result.fullText);
            }
          };

          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              buffer += decoder.decode();
              consumeSseBuffer(true);
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            consumeSseBuffer(false);
          }

          if (continueJobId) {
            longFormJobId = continueJobId;
            continue;
          }
          if (!sawDone) {
            throw new Error('The long Dzongkha translation was interrupted before it finished. Please retry.');
          }
          return result;
        }
        throw new Error('The long Dzongkha translation was interrupted before it finished. Please retry.');
      } catch (error) {
        if (controller.signal.aborted) {
          result.aborted = true;
          return result;
        }
        throw error;
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [],
  );

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  return { streamReply, stopStreaming };
}
