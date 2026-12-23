import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { FEATURE_COPY, type EntitlementFeature } from '@/lib/entitlements';
import { upgradeCtaLabel } from '@/lib/prompt-upgrade';

export function UpgradeGate({
  feature,
  compact,
}: {
  feature: EntitlementFeature;
  compact?: boolean;
}) {
  const theme = useTheme();
  const copy = FEATURE_COPY[feature];
  const ctaLabel = upgradeCtaLabel(feature);
  return (
    <View
      style={[
        styles.wrap,
        compact && styles.compact,
        { backgroundColor: theme.accentMuted, borderColor: theme.accent },
      ]}>
      <ThemedText style={styles.title}>{copy.title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.body}>
        {copy.message}
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ctaLabel}
        onPress={() => router.push('/premium')}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.accent },
          pressed && { opacity: 0.85 },
        ]}>
        <ThemedText style={styles.buttonLabel}>{ctaLabel}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    margin: 20,
    padding: 20,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
    alignItems: 'flex-start',
  },
  compact: {
    margin: 12,
    padding: 14,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  body: {
    lineHeight: 18,
  },
  button: {
    marginTop: 8,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  buttonLabel: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
});
