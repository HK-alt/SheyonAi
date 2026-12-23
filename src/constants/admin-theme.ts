import { Platform } from 'react-native';

export type AdminBadgeTone = {
  bg: string;
  border: string;
  text: string;
};

const darkBadges = {
  admin: { bg: 'rgba(251,113,133,0.16)', border: 'rgba(251,113,133,0.36)', text: '#FDA4AF' },
  teacher: { bg: 'rgba(251,191,36,0.16)', border: 'rgba(251,191,36,0.36)', text: '#FCD34D' },
  student: { bg: 'rgba(56,189,248,0.16)', border: 'rgba(56,189,248,0.36)', text: '#7DD3FC' },
  success: { bg: 'rgba(52,211,153,0.16)', border: 'rgba(52,211,153,0.36)', text: '#6EE7B7' },
  danger: { bg: 'rgba(251,113,133,0.16)', border: 'rgba(251,113,133,0.36)', text: '#FDA4AF' },
  warning: { bg: 'rgba(251,191,36,0.16)', border: 'rgba(251,191,36,0.36)', text: '#FCD34D' },
  planPro: { bg: 'rgba(96,165,250,0.16)', border: 'rgba(96,165,250,0.36)', text: '#93C5FD' },
  planPremium: { bg: 'rgba(251,191,36,0.16)', border: 'rgba(251,191,36,0.36)', text: '#FCD34D' },
  planFree: { bg: 'rgba(148,163,184,0.14)', border: 'rgba(148,163,184,0.32)', text: '#CBD5E1' },
} as const satisfies Record<string, AdminBadgeTone>;

const lightBadges = {
  admin: { bg: 'rgba(185,28,28,0.08)', border: 'rgba(185,28,28,0.22)', text: '#991B1B' },
  teacher: { bg: 'rgba(146,64,14,0.08)', border: 'rgba(146,64,14,0.22)', text: '#92400E' },
  student: { bg: 'rgba(37,99,235,0.08)', border: 'rgba(37,99,235,0.22)', text: '#1D4ED8' },
  success: { bg: 'rgba(21,128,61,0.08)', border: 'rgba(21,128,61,0.22)', text: '#166534' },
  danger: { bg: 'rgba(185,28,28,0.08)', border: 'rgba(185,28,28,0.22)', text: '#991B1B' },
  warning: { bg: 'rgba(146,64,14,0.08)', border: 'rgba(146,64,14,0.22)', text: '#92400E' },
  planPro: { bg: 'rgba(37,99,235,0.08)', border: 'rgba(37,99,235,0.22)', text: '#1D4ED8' },
  planPremium: { bg: 'rgba(180,83,9,0.08)', border: 'rgba(180,83,9,0.22)', text: '#B45309' },
  planFree: { bg: 'rgba(75,85,99,0.08)', border: 'rgba(75,85,99,0.22)', text: '#4B5563' },
} as const satisfies Record<string, AdminBadgeTone>;

/** Always-dark console rail — used in both light and dark content themes. */
const consoleSidebar = {
  sidebar: '#06080C',
  sidebarBorder: '#141A24',
  sidebarText: '#E8EDF5',
  sidebarTextMuted: '#7A8499',
  sidebarActive: 'rgba(59,130,246,0.18)',
  sidebarAccent: '#60A5FA',
} as const;

/**
 * Admin-only palette. Deep charcoal console.
 * Does not replace the consumer chat theme in `theme.ts`.
 */
export const AdminColors = {
  light: {
    scheme: 'light' as const,
    text: '#0F172A',
    textSecondary: '#64748B',
    background: '#EEF2F7',
    canvas: '#EEF2F7',
    composerBackground: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    composerBorder: '#E2E8F0',
    headerBorder: '#E2E8F0',
    border: '#E2E8F0',
    borderStrong: '#CBD5E1',
    accent: '#2563EB',
    accentMuted: '#EFF6FF',
    backgroundElement: '#F8FAFC',
    backgroundSelected: '#E2E8F0',
    drawerBackground: consoleSidebar.sidebar,
    drawerItemActive: consoleSidebar.sidebarActive,
    destructive: '#E11D48',
    success: '#059669',
    warning: '#D97706',
    danger: '#E11D48',
    // --- new tokens ---
    hover: 'rgba(37,99,235,0.05)',
    ring: 'rgba(37,99,235,0.35)',
    shimmerBase: '#E2E8F0',
    shimmerHighlight: '#F8FAFC',
    cardShadow: '0 1px 3px rgba(15, 23, 42, 0.07), 0 8px 20px rgba(15, 23, 42, 0.07)',
    cardShadowHover: '0 4px 12px rgba(15,23,42,0.12), 0 16px 32px rgba(15,23,42,0.10)',
    // ---- legacy ----
    activityMessage: '#2563EB',
    activityUpload: '#D97706',
    activitySignup: '#059669',
    badges: lightBadges,
    ...consoleSidebar,
  },
  dark: {
    scheme: 'dark' as const,
    text: '#F1F5F9',
    textSecondary: '#94A3B8',
    background: '#05070A',
    canvas: '#05070A',
    composerBackground: '#0C1018',
    surface: '#0C1018',
    surfaceElevated: '#121826',
    composerBorder: '#1A2332',
    headerBorder: '#1A2332',
    border: '#1A2332',
    borderStrong: '#2A3548',
    accent: '#3B82F6',
    accentMuted: 'rgba(59,130,246,0.16)',
    backgroundElement: '#0F1420',
    backgroundSelected: '#1A2332',
    drawerBackground: consoleSidebar.sidebar,
    drawerItemActive: consoleSidebar.sidebarActive,
    destructive: '#FB7185',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#FB7185',
    // --- new tokens ---
    hover: 'rgba(59,130,246,0.08)',
    ring: 'rgba(59,130,246,0.45)',
    shimmerBase: '#0F1420',
    shimmerHighlight: '#1A2332',
    cardShadow: '0 1px 2px rgba(0,0,0,0.45), 0 8px 24px rgba(0,0,0,0.35)',
    cardShadowHover: '0 4px 16px rgba(0,0,0,0.6), 0 20px 40px rgba(0,0,0,0.5)',
    // ---- legacy ----
    activityMessage: '#60A5FA',
    activityUpload: '#FBBF24',
    activitySignup: '#34D399',
    badges: darkBadges,
    ...consoleSidebar,
  },
} as const;

export type AdminTheme = (typeof AdminColors)['light'] | (typeof AdminColors)['dark'];

export function adminCardChrome(theme: AdminTheme) {
  return {
    backgroundColor: theme.composerBackground,
    borderColor: theme.headerBorder,
    ...Platform.select({
      web: { boxShadow: theme.cardShadow },
    }),
  };
}
