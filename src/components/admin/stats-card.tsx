import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

export type StatsCardProps = {
  label: string;
  value: string | number;
  /** SF Symbol / MDI / web icon name */
  symbol?: SymbolViewProps['name'];
  /** Icon + accent strip color */
  accent?: string;
  /** Sub-label shown below the value */
  sub?: string;
  /**
   * Optional sentiment coloring override for the sub-label:
   *   true = green (good), false = red (bad), undefined = neutral
   */
  positive?: boolean;
  delayMs?: number;
  /**
   * Optional trend badge: positive = green ↑, negative = red ↓.
   * Pass `{ pct: 12 }` for "↑12%", `{ pct: -5 }` for "↓5%".
   */
  trend?: { pct: number; label?: string };
};

export function StatsCard({
  label,
  value,
  symbol,
  accent,
  sub,
  positive,
  delayMs = 0,
  trend,
}: StatsCardProps) {
  const theme = useAdminTheme();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.97, { damping: 15 });
  };
  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 12 });
  };

  const iconColor = accent ?? theme.accent;
  const trendPositive = trend && trend.pct >= 0;
  const trendColor = trendPositive ? theme.success : theme.danger;
  const trendArrow = trendPositive ? '↑' : '↓';
  const trendPct = trend ? Math.abs(trend.pct).toFixed(1) : null;

  const subColor =
    positive === true
      ? theme.success
      : positive === false
        ? theme.danger
        : theme.textSecondary;

  return (
    <Animated.View
      entering={FadeInDown.delay(delayMs).springify().damping(18)}
      style={styles.animWrap}>
      <Animated.View
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
          Platform.select({
            web: {
              boxShadow: theme.cardShadow,
              cursor: 'default',
              transition: 'box-shadow 0.18s ease, transform 0.18s ease',
            } as any,
          }),
          animStyle,
        ]}
        onStartShouldSetResponder={() => true}
        onResponderGrant={handlePressIn}
        onResponderRelease={handlePressOut}
        onResponderTerminate={handlePressOut}>
        {/* Left accent strip */}
        <View style={[styles.accentStrip, { backgroundColor: iconColor }]} />

        {/* Icon chip */}
        {symbol && (
          <View style={[styles.iconChip, { backgroundColor: `${iconColor}1A` }]}>
            <SymbolView
              name={symbol}
              size={20}
              tintColor={iconColor}
              weight="semibold"
              type="hierarchical"
            />
          </View>
        )}

        {/* Label */}
        <ThemedText style={[styles.label, { color: theme.textSecondary }]}>{label}</ThemedText>

        {/* Value */}
        <ThemedText style={[styles.value, { color: theme.text }]}>{value}</ThemedText>

        {/* Sub-label */}
        {sub ? (
          <ThemedText style={[styles.sub, { color: subColor }]}>{sub}</ThemedText>
        ) : null}

        {/* Trend badge */}
        {trend != null && (
          <View style={[styles.trendBadge, { backgroundColor: `${trendColor}18` }]}>
            <ThemedText style={[styles.trendText, { color: trendColor }]}>
              {trendArrow}
              {trendPct}%{trend.label ? ` ${trend.label}` : ''}
            </ThemedText>
          </View>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  animWrap: {
    flex: 1,
    flexBasis: Platform.select({ web: '22%', default: '100%' }),
    minWidth: Platform.select({ web: 190, default: 150 }),
    maxWidth: Platform.select({ web: 340, default: undefined }),
  },
  card: {
    flex: 1,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
    paddingBottom: 16,
    paddingLeft: 20,
    paddingRight: 16,
    minHeight: 112,
    overflow: 'hidden',
  },
  accentStrip: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  value: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
    lineHeight: 32,
  },
  sub: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 3,
  },
  trendBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 20,
    marginTop: 6,
  },
  trendText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
