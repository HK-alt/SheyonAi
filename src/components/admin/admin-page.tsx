import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminPageProps {
  title: string;
  subtitle?: string;
  /** Optional right-aligned action elements */
  actions?: ReactNode;
  children: ReactNode;
  /** Hide the large page title (header already shows it). */
  hideTitle?: boolean;
  /** Accent color for the left decorative strip on the title bar */
  accentColor?: string;
  /** An optional kicker label shown above the title (e.g. "ADMIN › USERS") */
  kicker?: string;
}

/**
 * Reusable admin page chrome — consistent title row across admin screens.
 */
export function AdminPage({
  title,
  subtitle,
  actions,
  children,
  hideTitle = false,
  accentColor,
  kicker,
}: AdminPageProps) {
  const theme = useAdminTheme();
  const showChrome = !hideTitle || !!subtitle || !!actions || !!kicker;

  return (
    <View style={[styles.root, { backgroundColor: theme.canvas }]}>
      {showChrome ? (
        <Animated.View
          entering={FadeInDown.duration(220).springify().damping(22)}
          style={[
            styles.titleBar,
            {
              backgroundColor: theme.canvas,
              borderBottomColor: theme.border,
            },
            Platform.select({
              web: { boxShadow: `0 1px 0 ${theme.border}` } as any,
            }),
          ]}>
          <View style={styles.inner}>
            {/* Left accent strip */}
            {accentColor && (
              <View style={[styles.accentStrip, { backgroundColor: accentColor }]} />
            )}

            <View style={[styles.titleText, accentColor ? styles.titleTextIndented : null]}>
              {kicker ? (
                <ThemedText style={[styles.kicker, { color: theme.accent }]}>{kicker}</ThemedText>
              ) : null}
              {!hideTitle ? (
                <ThemedText style={[styles.title, { color: theme.text }]}>{title}</ThemedText>
              ) : null}
              {subtitle ? (
                <ThemedText
                  style={[styles.subtitle, hideTitle && styles.subtitleAlone]}
                  themeColor="textSecondary">
                  {subtitle}
                </ThemedText>
              ) : null}
            </View>

            {actions ? <View style={styles.actions}>{actions}</View> : null}
          </View>
        </Animated.View>
      ) : null}

      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
  },
  titleBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    ...Platform.select({
      web: { paddingHorizontal: 28 } as any,
    }),
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    maxWidth: 1200,
    width: '100%',
    alignSelf: 'center',
    position: 'relative',
  },
  accentStrip: {
    position: 'absolute',
    left: -28,
    top: -16,
    bottom: -14,
    width: 3,
    borderRadius: 0,
  },
  titleText: {
    gap: 4,
    flex: 1,
    paddingRight: 12,
  },
  titleTextIndented: {
    paddingLeft: 4,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
  },
  subtitleAlone: {
    fontSize: 13,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
});
