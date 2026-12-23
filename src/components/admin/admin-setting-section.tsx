import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { adminCardChrome } from '@/constants/admin-theme';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminSettingSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  delayMs?: number;
  symbol?: SymbolViewProps['name'];
}

/**
 * Professional settings panel — titled card with quiet chrome.
 */
export function AdminSettingSection({
  title,
  description,
  children,
  delayMs = 0,
  symbol,
}: AdminSettingSectionProps) {
  const theme = useAdminTheme();

  return (
    <Animated.View
      entering={FadeInDown.duration(280)
        .delay(delayMs)
        .easing(Easing.out(Easing.cubic))}
      style={styles.wrap}>
      <View
        style={[
          styles.card,
          adminCardChrome(theme),
          { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
        ]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <View style={styles.headerLeft}>
            {symbol ? (
              <View
                style={[
                  styles.symbolWrap,
                  {
                    backgroundColor: theme.accentMuted,
                    borderColor: `${theme.accent}22`,
                  },
                ]}>
                <SymbolView name={symbol} size={15} tintColor={theme.accent} />
              </View>
            ) : null}
            <View style={styles.headerText}>
              <ThemedText style={styles.title}>{title}</ThemedText>
              {description ? (
                <ThemedText style={styles.description} themeColor="textSecondary">
                  {description}
                </ThemedText>
              ) : null}
            </View>
          </View>
        </View>
        <View>{children}</View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  card: {
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  headerText: {
    flex: 1,
    gap: 3,
    minWidth: 0,
    paddingTop: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  description: {
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
  },
  symbolWrap: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
