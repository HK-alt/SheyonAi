import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useAuthContext } from '@/context/auth-context';
import {
  canUseFeature,
  openEntitlements,
  parseEntitlements,
  type EntitlementFeature,
  type Entitlements,
} from '@/lib/entitlements';
import { supabase } from '@/lib/supabase';

type EntitlementsContextValue = {
  entitlements: Entitlements;
  loading: boolean;
  refresh: () => Promise<void>;
  canUse: (feature: EntitlementFeature) => boolean;
};

const EntitlementsContext = createContext<EntitlementsContextValue | null>(null);

export function EntitlementsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuthContext();
  const [entitlements, setEntitlements] = useState<Entitlements>(openEntitlements());
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!session) {
      setEntitlements(openEntitlements());
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_my_entitlements');
      if (error) {
        // Migration not applied yet — keep the app usable; the server is the lock.
        console.warn('get_my_entitlements:', error.message);
        setEntitlements(openEntitlements());
        return;
      }
      setEntitlements(parseEntitlements(data));
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<EntitlementsContextValue>(
    () => ({
      entitlements,
      loading,
      refresh,
      canUse: (feature) => canUseFeature(entitlements, feature),
    }),
    [entitlements, loading, refresh],
  );

  return <EntitlementsContext.Provider value={value}>{children}</EntitlementsContext.Provider>;
}

export function useEntitlements() {
  const context = useContext(EntitlementsContext);
  if (!context) {
    throw new Error('useEntitlements must be used within an EntitlementsProvider');
  }
  return context;
}
