/**
 * Card chrome for admin charts.
 * Provides a titled container with optional right-side actions slot.
 */
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  noPadding?: boolean;
}

export function ChartCard({ title, subtitle, actions, children, noPadding }: ChartCardProps) {
  const theme = useAdminTheme();
  return (
    <Animated.View
      entering={FadeIn.duration(420).delay(80).easing(Easing.out(Easing.cubic))}
      style={[
        cardStyles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          ...Platform.select({ web: { boxShadow: theme.cardShadow } }),
        },
      ]}>
      <View style={cardStyles.header}>
        <View style={cardStyles.titleGroup}>
          <ThemedText style={[cardStyles.title, { color: theme.textSecondary }]}>
            {title.toUpperCase()}
          </ThemedText>
          {subtitle ? (
            <ThemedText style={cardStyles.subtitle} themeColor="textSecondary">
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        {actions ? <View style={cardStyles.actions}>{actions}</View> : null}
      </View>
      <View style={noPadding ? undefined : cardStyles.body}>{children}</View>
    </Animated.View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  titleGroup: { gap: 2 },
  title: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  body: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
});
