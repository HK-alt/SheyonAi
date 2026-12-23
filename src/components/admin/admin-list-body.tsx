import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

interface AdminListBodyProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Shared body chrome for admin data screens — provides consistent max-width, padding, and gap. */
export function AdminListBody({ children, style }: AdminListBodyProps) {
  return <View style={[styles.body, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
    ...Platform.select({
      web: { paddingHorizontal: 28 } as any,
    }),
  },
});
