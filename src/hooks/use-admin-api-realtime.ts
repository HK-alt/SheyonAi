import { useEffect, useRef } from 'react';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

type AdminApiRealtimeHandlers = {
  /** ai_providers / ai_models config changes */
  onConfigChange?: () => void;
  /** usage_log / provider_health_checks (incl. generate-image) */
  onObservabilityChange?: () => void;
};

/**
 * Live-sync for the Admin API screen:
 * - providers/models config
 * - usage + health history (OpenAI image gen, DeepSeek chat, probes)
 */
export function useAdminApiRealtime(handlers: AdminApiRealtimeHandlers) {
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let obsTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleObs = () => {
      if (obsTimer) clearTimeout(obsTimer);
      // Debounce burst inserts (e.g. chat + image) into one soft refresh
      obsTimer = setTimeout(() => {
        handlersRef.current.onObservabilityChange?.();
      }, 400);
    };

    // Unique topic so React Strict Mode remounts don't reuse a subscribed channel
    // (adding .on() after subscribe() throws).
    const channel = supabase
      .channel(`admin-api:live:${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ai_providers' },
        () => handlersRef.current.onConfigChange?.(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ai_models' },
        () => handlersRef.current.onConfigChange?.(),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'usage_log' },
        () => scheduleObs(),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'provider_health_checks' },
        () => scheduleObs(),
      )
      .subscribe();

    return () => {
      if (obsTimer) clearTimeout(obsTimer);
      void supabase.removeChannel(channel);
    };
  }, []);
}
