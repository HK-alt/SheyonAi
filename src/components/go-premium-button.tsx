import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { useEntitlements } from '@/context/entitlements-context';
import { useTheme } from '@/hooks/use-theme';

type GoPremiumButtonProps = {
  variant?: 'hero' | 'sidebar';
};

/**
 * Opens the Premium screen for Stripe Checkout.
 * Hidden for Premium and Pro subscribers.
 */
export function GoPremiumButton({ variant = 'hero' }: GoPremiumButtonProps) {
  const theme = useTheme();
  const { entitlements } = useEntitlements();
  const isSidebar = variant === 'sidebar';

  if (entitlements.plan !== 'free') {
    return null;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go Premium"
      onPress={() => {
        router.push('/premium');
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        isSidebar ? styles.sidebar : styles.hero,
        {
          backgroundColor: theme.accentMuted,
          borderColor: theme.accent,
          opacity: pressed ? 0.82 : hovered ? 0.92 : 1,
        },
      ]}>
      <View style={[styles.iconWell, { backgroundColor: theme.accent }]}>
        <SymbolView
          name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }}
          size={isSidebar ? 16 : 18}
          weight="semibold"
          tintColor="#FFFFFF"
        />
      </View>
      <ThemedText style={[styles.label, isSidebar && styles.labelSidebar, { color: theme.accent }]}>
        Go Premium
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 10,
    minHeight: 44,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  sidebar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  iconWell: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  labelSidebar: {
    fontSize: 14,
    lineHeight: 18,
  },
});
