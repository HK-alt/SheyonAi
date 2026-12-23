import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { useAuthContext } from '@/context/auth-context';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminHeaderProps {
  title?: string;
  onMenuPress?: () => void;
  showMenu?: boolean;
  /** Unread notification count badge (0 = hidden) */
  notificationCount?: number;
}

export function AdminHeader({
  title = 'Admin',
  onMenuPress,
  showMenu,
  notificationCount = 0,
}: AdminHeaderProps) {
  const theme = useAdminTheme();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuthContext();

  const email = user?.email ?? '';
  const displayName =
    user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? email;

  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((n: string) => n[0] ?? '')
    .join('')
    .toUpperCase() || email.slice(0, 2).toUpperCase();

  const truncatedEmail = email.length > 28 ? email.slice(0, 26) + '…' : email;

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: theme.surface,
          borderBottomColor: theme.border,
          paddingTop: insets.top + 2,
        },
        Platform.select({ web: { boxShadow: theme.cardShadow } as any }),
      ]}>
      {/* ── Left: menu + brand ── */}
      <View style={styles.left}>
        {showMenu && onMenuPress && (
          <Pressable
            onPress={onMenuPress}
            hitSlop={8}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.65 }]}>
            <SymbolView
              name={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' } as any}
              size={20}
              weight="semibold"
              tintColor={theme.text}
            />
          </Pressable>
        )}
        <View>
          <ThemedText style={[styles.kicker, { color: theme.accent }]}>SHEYON AI</ThemedText>
          <ThemedText style={[styles.title, { color: theme.text }]}>{title}</ThemedText>
        </View>
      </View>

      {/* ── Right: notifications + identity + sign-out ── */}
      <View style={styles.right}>
        {/* Notification bell */}
        <Pressable
          hitSlop={8}
          style={({ pressed }) => [
            styles.iconBtn,
            {
              backgroundColor: pressed ? theme.hover : 'transparent',
            },
          ]}>
          <View>
            <SymbolView
              name={{ ios: 'bell', android: 'notifications_none', web: 'notifications_none' } as any}
              size={19}
              weight="medium"
              tintColor={theme.textSecondary}
            />
            {notificationCount > 0 && (
              <View style={[styles.badge, { backgroundColor: theme.accent }]}>
                <ThemedText style={styles.badgeText}>
                  {notificationCount > 9 ? '9+' : notificationCount}
                </ThemedText>
              </View>
            )}
          </View>
        </Pressable>

        {/* Email + role chip (web only) */}
        <View style={styles.identity}>
          {email ? (
            <ThemedText style={[styles.email, { color: theme.textSecondary }]} numberOfLines={1}>
              {truncatedEmail}
            </ThemedText>
          ) : null}
          <View
            style={[
              styles.roleChip,
              { backgroundColor: theme.accentMuted, borderColor: `${theme.accent}44` },
            ]}>
            <ThemedText style={[styles.roleChipText, { color: theme.accent }]}>Admin</ThemedText>
          </View>
        </View>

        {/* Avatar */}
        <View
          style={[
            styles.avatarRing,
            { borderColor: `${theme.accent}55` },
          ]}>
          <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
            <ThemedText style={styles.initials}>{initials}</ThemedText>
          </View>
        </View>

        {/* Sign out */}
        <Pressable
          onPress={signOut}
          style={({ pressed }) => [
            styles.signOutBtn,
            {
              borderColor: theme.border,
              backgroundColor: pressed ? theme.hover : theme.backgroundElement,
            },
          ]}>
          <SymbolView
            name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' } as any}
            size={13}
            weight="semibold"
            tintColor={theme.textSecondary}
          />
          <ThemedText style={[styles.signOutText, { color: theme.textSecondary }]}>
            Sign out
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 60,
    zIndex: 100,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  kicker: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 1,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...Platform.select({ default: { display: 'none' as any }, web: { display: 'flex' as any } }),
  },
  email: {
    fontSize: 12,
  },
  roleChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  roleChipText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  avatarRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 29,
    height: 29,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: 11,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.5,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
