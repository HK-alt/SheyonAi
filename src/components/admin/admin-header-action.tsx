import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminHeaderActionProps {
  label: string;
  onPress: () => void;
  symbol?: SymbolViewProps['name'];
  /** Primary accent style. Default is secondary ghost style. */
  primary?: boolean;
  /** Show a spinner instead of icon (async loading state) */
  loading?: boolean;
  /** Render icon only — no label text (saves space in tight toolbars) */
  iconOnly?: boolean;
  /** Danger/destructive variant */
  danger?: boolean;
  disabled?: boolean;
}

export function AdminHeaderAction({
  label,
  onPress,
  symbol,
  primary = false,
  loading = false,
  iconOnly = false,
  danger = false,
  disabled = false,
}: AdminHeaderActionProps) {
  const theme = useAdminTheme();

  const tint = danger
    ? theme.danger
    : primary
      ? '#fff'
      : theme.textSecondary;

  const bgColor = danger
    ? `${theme.danger}18`
    : primary
      ? theme.accent
      : theme.composerBackground;

  const borderColor = danger
    ? `${theme.danger}55`
    : primary
      ? theme.accent
      : theme.headerBorder;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.btn,
        { borderColor, backgroundColor: bgColor },
        iconOnly && styles.btnIconOnly,
        (pressed || disabled) && { opacity: 0.65 },
        loading && { opacity: 0.75 },
        Platform.select({ web: { transition: 'opacity 0.1s ease, transform 0.1s ease' } as any }),
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={primary ? '#fff' : theme.accent} />
      ) : symbol ? (
        <SymbolView name={symbol} size={14} tintColor={tint} weight="semibold" />
      ) : null}
      {!iconOnly ? (
        <ThemedText style={[styles.btnText, { color: danger ? theme.danger : primary ? '#fff' : theme.textSecondary }]}>
          {label}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

export function AdminHeaderActions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 7,
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  btnIconOnly: {
    paddingHorizontal: 8,
    paddingVertical: 7,
    minWidth: 34,
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
