import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useAuthContext } from '@/context/auth-context';
import { useEntitlements } from '@/context/entitlements-context';
import { useTheme } from '@/hooks/use-theme';

export function AppStatusBanners() {
  const theme = useTheme();
  const { session, userRole } = useAuthContext();
  const { entitlements } = useEntitlements();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const announcements = useMemo(
    () => entitlements.announcements.filter((item) => !dismissed.has(item.id)),
    [entitlements.announcements, dismissed],
  );

  if (!session) return null;

  const showMaintenance = entitlements.maintenance_mode && userRole !== 'admin';

  if (!showMaintenance && announcements.length === 0) return null;

  return (
    <View style={[styles.stack, { backgroundColor: theme.background }]}>
      {showMaintenance ? (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.accentMuted, borderBottomColor: theme.composerBorder },
          ]}>
          <ThemedText style={[styles.bannerText, { color: theme.text }]}>
            Sheyon Ai is in maintenance mode. Some features may be unavailable.
          </ThemedText>
        </View>
      ) : null}
      {announcements.map((item) => (
        <View
          key={item.id}
          style={[
            styles.banner,
            { backgroundColor: theme.accentMuted, borderBottomColor: theme.composerBorder },
          ]}>
          <View style={styles.bannerBody}>
            <ThemedText style={[styles.bannerTitle, { color: theme.text }]}>{item.title}</ThemedText>
            {item.body ? (
              <ThemedText style={[styles.bannerText, { color: theme.textSecondary }]}>
                {item.body}
              </ThemedText>
            ) : null}
          </View>
          <Pressable
            onPress={() => setDismissed((prev) => new Set(prev).add(item.id))}
            hitSlop={8}
            style={({ pressed }) => pressed && { opacity: 0.7 }}>
            <ThemedText style={[styles.dismiss, { color: theme.text }]}>Dismiss</ThemedText>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    width: '100%',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  bannerBody: {
    flex: 1,
    gap: 2,
  },
  bannerTitle: {
    fontWeight: '700',
    fontSize: 13,
  },
  bannerText: {
    fontSize: 12,
    lineHeight: 16,
    flex: 1,
  },
  dismiss: {
    fontSize: 12,
    fontWeight: '600',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
});
