import { useCallback, useEffect, useMemo, useState } from 'react';

import { canAccessAdminPath, hasAdminPermission } from '@/lib/admin-permissions';
import { supabase } from '@/lib/supabase';

export function useAdminPermissions() {
  const [permissions, setPermissions] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_my_permissions');
      if (error) throw error;
      setPermissions((data as string[] | null) ?? []);
    } catch {
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const can = useCallback(
    (required: string | string[]) => hasAdminPermission(permissions, required),
    [permissions],
  );

  const canPath = useCallback(
    (path: string) => canAccessAdminPath(permissions, path),
    [permissions],
  );

  const unrestricted = useMemo(
    () => !!permissions?.includes('*'),
    [permissions],
  );

  return {
    permissions,
    loading,
    unrestricted,
    refresh,
    can,
    canPath,
  };
}
