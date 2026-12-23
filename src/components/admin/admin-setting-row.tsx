import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminSettingRowProps {
  label: string;
  description?: string;
  children: ReactNode;
  variant?: 'inline' | 'stack';
  last?: boolean;
  /** Soft warning tint (e.g. maintenance on). */
  danger?: boolean;
}

export function AdminSettingRow({
  label,
  description,
  children,
  variant = 'inline',
  last = false,
  danger = false,
}: AdminSettingRowProps) {
  const theme = useAdminTheme();
  const stacked = variant === 'stack';

  return (
    <View
      style={[
        styles.row,
        stacked && styles.rowStack,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
        danger && { backgroundColor: `${theme.danger}0A` },
      ]}>
      <View style={[styles.text, stacked && styles.textStack]}>
        <ThemedText style={[styles.label, danger && { color: theme.danger }]}>{label}</ThemedText>
        {description ? (
          <ThemedText style={styles.desc} themeColor="textSecondary">
            {description}
          </ThemedText>
        ) : null}
      </View>
      <View style={stacked ? styles.controlStack : styles.controlInline}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 20,
    minHeight: 56,
  },
  rowStack: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
    minHeight: undefined,
    paddingVertical: 16,
  },
  text: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  textStack: {
    flex: 0,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.15,
  },
  desc: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '400',
  },
  controlInline: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  controlStack: {
    width: '100%',
  },
});
