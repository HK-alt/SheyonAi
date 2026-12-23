import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminFilterChipProps {
  label: string;
  active: boolean;
  onPress: () => void;
  count?: number;
  /** Optional colored dot indicator before the label */
  dotColor?: string;
}

export function AdminFilterChip({ label, active, onPress, count, dotColor }: AdminFilterChipProps) {
  const theme = useAdminTheme();
  const pressed = useSharedValue(0);

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(1 - 0.03 * pressed.value, { damping: 15 }) }],
  }));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => { pressed.value = withTiming(1, { duration: 60 }); }}
      onPressOut={() => { pressed.value = withTiming(0, { duration: 100 }); }}
      style={styles.pressable}>
      <Animated.View
        style={[
          styles.chip,
          {
            backgroundColor: active ? theme.accent : theme.composerBackground,
            borderColor: active ? theme.accent : theme.headerBorder,
          },
          Platform.select({ web: { transition: 'background-color 0.15s ease, border-color 0.15s ease' } as any }),
          scaleStyle,
        ]}>
        {/* Dot indicator */}
        {dotColor && (
          <View
            style={[
              styles.dot,
              {
                backgroundColor: dotColor,
                opacity: active ? 1 : 0.55,
              },
            ]}
          />
        )}

        <ThemedText
          style={[
            styles.label,
            { color: active ? '#fff' : theme.textSecondary },
            active && styles.labelActive,
          ]}>
          {label}
        </ThemedText>

        {count !== undefined && (
          <View
            style={[
              styles.count,
              {
                backgroundColor: active
                  ? 'rgba(255,255,255,0.22)'
                  : theme.backgroundElement,
              },
            ]}>
            <ThemedText style={[styles.countText, { color: active ? '#fff' : theme.textSecondary }]}>
              {count > 999 ? '999+' : count}
            </ThemedText>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: {
    flexShrink: 0,
    flexGrow: 0,
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontWeight: '500',
  },
  labelActive: {
    fontWeight: '700',
  },
  count: {
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
    minWidth: 20,
    alignItems: 'center',
  },
  countText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
