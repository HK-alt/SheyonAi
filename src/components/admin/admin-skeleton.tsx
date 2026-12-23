/**
 * AdminSkeleton — animated shimmer loading placeholder.
 *
 * Usage:
 *   <AdminSkeleton height={18} width="60%" borderRadius={6} />
 *   <AdminSkeleton height={80} borderRadius={12} />
 *
 * For list rows:
 *   <AdminSkeletonRow />
 */
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import { useEffect } from 'react';

import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminSkeletonProps {
  height?: number;
  width?: number | `${number}%`;
  borderRadius?: number;
  style?: object;
}

export function AdminSkeleton({ height = 16, width = '100%', borderRadius = 6, style }: AdminSkeletonProps) {
  const theme = useAdminTheme();
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.4, { duration: 700 }),
        withTiming(1, { duration: 700 }),
      ),
      -1,
      false
    );
    return () => cancelAnimation(opacity);
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[
        styles.bone,
        {
          height,
          width: width as any,
          borderRadius,
          backgroundColor: theme.shimmerBase,
        },
        style,
        animStyle,
      ]}
    />
  );
}

/** Pre-built skeleton for a typical list row (icon + two text lines) */
export function AdminSkeletonRow() {
  const theme = useAdminTheme();
  return (
    <View style={[styles.row, { borderBottomColor: theme.border }]}>
      <AdminSkeleton height={36} width={36} borderRadius={9} />
      <View style={styles.rowText}>
        <AdminSkeleton height={13} width="55%" borderRadius={5} />
        <AdminSkeleton height={11} width="35%" borderRadius={4} />
      </View>
      <AdminSkeleton height={22} width={60} borderRadius={6} />
    </View>
  );
}

/** Pre-built skeleton for a stats card */
export function AdminSkeletonCard() {
  return (
    <View style={[styles.card, { flex: 1 }]}>
      <AdminSkeleton height={36} width={36} borderRadius={9} />
      <AdminSkeleton height={11} width="60%" borderRadius={4} style={{ marginTop: 12 }} />
      <AdminSkeleton height={28} width="45%" borderRadius={6} style={{ marginTop: 6 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  bone: {
    flexShrink: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 6,
  },
  card: {
    borderRadius: 14,
    padding: 18,
    minHeight: 112,
    ...Platform.select({ web: { minWidth: 180 } as any }),
  },
});
