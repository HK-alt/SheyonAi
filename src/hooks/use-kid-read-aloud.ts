import { useCallback, useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';

import {
  KID_SPEECH_OPTIONS,
  pickKidFriendlyVoice,
  textForKidSpeech,
} from '@/lib/kid-speech';

type UseKidReadAloudOptions = {
  enabled: boolean;
  /** Last assistant message id + content; speak when a new finished reply arrives. */
  messageId: string | null;
  content: string | null;
  /** True while the assistant is still streaming this message. */
  isStreaming: boolean;
};

/**
 * Auto-reads finished Kindergarten assistant replies when read-aloud is enabled.
 * Uses the friendliest on-device English voice at a slower kid pace (free, no API).
 */
export function useKidReadAloud({
  enabled,
  messageId,
  content,
  isStreaming,
}: UseKidReadAloudOptions) {
  const [speaking, setSpeaking] = useState(false);
  const spokenIdRef = useRef<string | null>(null);
  const voiceIdRef = useRef<string | null>(null);
  const voiceReadyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void Speech.getAvailableVoicesAsync()
      .then((voices) => {
        if (cancelled) return;
        const best = pickKidFriendlyVoice(voices);
        voiceIdRef.current = best?.identifier ?? null;
        voiceReadyRef.current = true;
      })
      .catch(() => {
        voiceReadyRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const stop = useCallback(() => {
    void Speech.stop();
    setSpeaking(false);
  }, []);

  const speakText = useCallback((text: string) => {
    const cleaned = textForKidSpeech(text);
    if (!cleaned) return;
    void Speech.stop();
    setSpeaking(true);
    Speech.speak(cleaned, {
      ...KID_SPEECH_OPTIONS,
      voice: voiceIdRef.current ?? undefined,
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  }, []);

  const replay = useCallback(() => {
    if (!content) return;
    speakText(content);
  }, [content, speakText]);

  useEffect(() => {
    if (!enabled) {
      stop();
    }
  }, [enabled, stop]);

  useEffect(() => {
    if (isStreaming) {
      stop();
    }
  }, [isStreaming, stop]);

  useEffect(() => {
    if (!enabled || !messageId || !content || isStreaming) return;
    if (spokenIdRef.current === messageId) return;
    spokenIdRef.current = messageId;

    // Wait briefly for voice list if it is still loading.
    if (!voiceReadyRef.current) {
      const timer = setTimeout(() => speakText(content), 120);
      return () => clearTimeout(timer);
    }
    speakText(content);
  }, [enabled, messageId, content, isStreaming, speakText]);

  useEffect(() => () => {
    void Speech.stop();
  }, []);

  return { speaking, stop, replay };
}
