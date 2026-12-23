import { createContext, useContext, useMemo, type ReactNode } from 'react';

import { AdminColors, type AdminTheme } from '@/constants/admin-theme';
import { useThemePreference } from '@/context/theme-preference-context';

const AdminThemeContext = createContext<AdminTheme | null>(null);

/**
 * Admin console follows Light / Dark / System preference
 * (same preference as the consumer app).
 */
export function AdminThemeProvider({ children }: { children: ReactNode }) {
  const { resolvedScheme } = useThemePreference();
  const value = useMemo(() => AdminColors[resolvedScheme], [resolvedScheme]);

  return <AdminThemeContext.Provider value={value}>{children}</AdminThemeContext.Provider>;
}

export function useAdminTheme(): AdminTheme {
  const context = useContext(AdminThemeContext);
  if (!context) {
    throw new Error('useAdminTheme must be used within an AdminThemeProvider');
  }
  return context;
}

export function useOptionalAdminTheme(): AdminTheme | null {
  return useContext(AdminThemeContext);
}
