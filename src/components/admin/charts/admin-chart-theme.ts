/**
 * Shared Chart.js theme helpers for the admin dashboard.
 * Call `buildChartTheme(theme)` inside a component to get typed options/colors.
 */

export type AppTheme = {
  text: string;
  textSecondary: string;
  headerBorder: string;
  composerBackground: string;
  background: string;
  accent: string;
};

/** Cool series palette — no purple glow. */
export const CHART_COLORS = [
  '#3B82F6', // blue
  '#34D399', // green
  '#FBBF24', // amber
  '#FB7185', // rose
  '#38BDF8', // cyan
  '#94A3B8', // slate
  '#F59E0B', // gold
  '#64748B', // gray
];

/** Role-specific colors for doughnuts / pie. */
export const ROLE_COLORS = {
  admin: '#FB7185',
  teacher: '#FBBF24',
  student: '#3B82F6',
};

/** Build Chart.js-compatible default options driven by the current theme. */
export function buildChartTheme(theme: AppTheme) {
  const gridColor = theme.headerBorder;
  const labelColor = theme.textSecondary;
  const fontFamily =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const scales = {
    x: {
      grid: { color: 'transparent', drawBorder: false },
      ticks: {
        color: labelColor,
        font: { size: 11, family: fontFamily },
        maxRotation: 0,
      },
      border: { display: false },
    },
    y: {
      grid: { color: gridColor, drawBorder: false },
      ticks: {
        color: labelColor,
        font: { size: 11, family: fontFamily },
        maxTicksLimit: 5,
      },
      border: { display: false },
    },
  };

  const plugins = {
    legend: {
      labels: {
        color: theme.text,
        font: { size: 12, family: fontFamily },
        boxWidth: 12,
        boxHeight: 12,
        padding: 16,
        usePointStyle: true,
        pointStyle: 'circle',
      },
    },
    tooltip: {
      backgroundColor: theme.composerBackground,
      titleColor: theme.text,
      bodyColor: theme.textSecondary,
      borderColor: theme.headerBorder,
      borderWidth: 1,
      padding: 10,
      cornerRadius: 8,
      titleFont: { size: 12, weight: '600' as const, family: fontFamily },
      bodyFont: { size: 12, family: fontFamily },
    },
  };

  return { scales, plugins, fontFamily };
}
