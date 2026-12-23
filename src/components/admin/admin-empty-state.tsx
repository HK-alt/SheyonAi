import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminEmptyStateProps {
  /** SF Symbol / MDI / web icon name */
  symbol?: SymbolViewProps['name'];
  title: string;
  description?: string;
  /** Optional CTA button */
  action?: {
    label: string;
    onPress: () => void;
    primary?: boolean;
  };
  /** Accent color for icon chip. Defaults to theme.accent */
  iconColor?: string;
}

export function AdminEmptyState({
  symbol,
  title,
  description,
  action,
  iconColor,
}: AdminEmptyStateProps) {
  const theme = useAdminTheme();
  const color = iconColor ?? theme.accent;

  return (
    <Animated.View
      entering={FadeInDown.duration(300).springify().damping(20)}
      style={styles.root}>
      {symbol && (
        <View style={[styles.iconChip, { backgroundColor: `${color}16` }]}>
          <SymbolView
            name={symbol}
            size={28}
            tintColor={color}
            weight="medium"
            type="hierarchical"
          />
        </View>
      )}

      <ThemedText style={[styles.title, { color: theme.text }]}>{title}</ThemedText>

      {description ? (
        <ThemedText style={[styles.description, { color: theme.textSecondary }]}>
          {description}
        </ThemedText>
      ) : null}

      {action && (
        <Pressable
          onPress={action.onPress}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: action.primary ? theme.accent : theme.composerBackground,
              borderColor: action.primary ? theme.accent : theme.headerBorder,
            },
            pressed && { opacity: 0.7 },
          ]}>
          <ThemedText
            style={[
              styles.actionText,
              { color: action.primary ? '#fff' : theme.textSecondary },
            ]}>
            {action.label}
          </ThemedText>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    paddingHorizontal: 24,
    gap: 12,
  },
  iconChip: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  description: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
    fontWeight: '400',
  },
  actionBtn: {
    marginTop: 8,
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
