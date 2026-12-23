import { DzongkhaPalette } from '@/constants/theme';
import { useThemePreference } from '@/context/theme-preference-context';

export function useDzongkhaPalette() {
  const { resolvedScheme } = useThemePreference();
  return DzongkhaPalette[resolvedScheme];
}
