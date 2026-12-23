import { useEffect, useRef } from 'react';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

/**
 * Soft-refresh Admin Usage when usage_log rows are inserted
 * (chat + image generation).
 */
export function useAdminUsageRealtime(onChange: () => void) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => onChangeRef.current(), 400);
    };

    const channel = supabase
      .channel(`admin-usage:live:${Date.now()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'usage_log' },
        () => schedule(),
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, []);
}
