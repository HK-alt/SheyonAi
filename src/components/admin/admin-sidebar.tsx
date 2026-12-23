import { useEffect } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { usePathname, router } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { BrandLogo } from '@/components/brand-logo';
import { ThemedText } from '@/components/themed-text';
import { useAdminPermissions } from '@/hooks/use-admin-permissions';
import { useAdminTheme } from '@/hooks/use-admin-theme';

type SymbolName = SymbolViewProps['name'];

interface NavItem {
  label: string;
  symbol: SymbolName;
  path: string;
  badge?: number;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Platform',
    items: [
      {
        label: 'Overview',
        symbol: { ios: 'square.grid.2x2.fill', android: 'grid_view', web: 'grid_view' },
        path: '/admin',
      },
      {
        label: 'Users',
        symbol: { ios: 'person.2.fill', android: 'group', web: 'group' },
        path: '/admin/users',
      },
      {
        label: 'Conversations',
        symbol: {
          ios: 'bubble.left.and.bubble.right.fill',
          android: 'forum',
          web: 'forum',
        },
        path: '/admin/conversations',
      },
      {
        label: 'Security',
        symbol: { ios: 'lock.shield.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' },
        path: '/admin/security',
      },
    ],
  },
  {
    label: 'Commerce',
    items: [
      {
        label: 'Subscriptions',
        symbol: { ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' },
        path: '/admin/subscriptions',
      },
      {
        label: 'Credits',
        symbol: { ios: 'star.circle.fill', android: 'stars', web: 'stars' },
        path: '/admin/credits',
      },
      {
        label: 'Payments',
        symbol: { ios: 'creditcard.fill', android: 'payments', web: 'payments' },
        path: '/admin/payments',
      },
      {
        label: 'Revenue',
        symbol: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up', web: 'trending_up' },
        path: '/admin/revenue',
      },
      {
        label: 'Coupons',
        symbol: { ios: 'tag.fill', android: 'sell', web: 'sell' },
        path: '/admin/coupons',
      },
    ],
  },
  {
    label: 'AI',
    items: [
      {
        label: 'Analytics',
        symbol: { ios: 'chart.bar.fill', android: 'analytics', web: 'analytics' },
        path: '/admin/analytics',
      },
      {
        label: 'Usage',
        symbol: { ios: 'bolt.fill', android: 'electric_bolt', web: 'electric_bolt' },
        path: '/admin/usage',
      },
      {
        label: 'API',
        symbol: { ios: 'key.fill', android: 'vpn_key', web: 'vpn_key' },
        path: '/admin/api',
      },
    ],
  },
  {
    label: 'Learning',
    items: [
      {
        label: 'Courses',
        symbol: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
        path: '/admin/courses',
      },
      {
        label: 'Materials',
        symbol: { ios: 'doc.text.fill', android: 'description', web: 'description' },
        path: '/admin/content',
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        label: 'Activity',
        symbol: { ios: 'list.clipboard.fill', android: 'assignment', web: 'assignment' },
        path: '/admin/activity',
      },
      {
        label: 'Support',
        symbol: { ios: 'lifepreserver.fill', android: 'support_agent', web: 'support_agent' },
        path: '/admin/support',
      },
      {
        label: 'Notifications',
        symbol: { ios: 'megaphone.fill', android: 'campaign', web: 'campaign' },
        path: '/admin/notifications',
      },
      {
        label: 'Settings',
        symbol: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
        path: '/admin/settings',
      },
    ],
  },
];

interface AdminSidebarProps {
  onNavigate?: () => void;
}

function SidebarNavItem({
  item,
  isActive,
  onPress,
}: {
  item: NavItem;
  isActive: boolean;
  onPress: () => void;
}) {
  const theme = useAdminTheme();
  const progress = useSharedValue(isActive ? 1 : 0);
  const hoverProgress = useSharedValue(0);

  useEffect(() => {
    progress.value = withSpring(isActive ? 1 : 0, { damping: 20, stiffness: 220 });
  }, [isActive, progress]);

  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scaleY: 0.5 + 0.5 * progress.value }],
  }));

  const rowStyle = useAnimatedStyle(() => ({
    backgroundColor: isActive
      ? theme.sidebarActive
      : `rgba(255,255,255,${0.04 * hoverProgress.value})`,
  }));

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => { hoverProgress.value = withTiming(1, { duration: 120 }); }}
      onHoverOut={() => { hoverProgress.value = withTiming(0, { duration: 180 }); }}
      style={styles.navItemPressable}>
      <Animated.View style={[styles.navItem, rowStyle]}>
        <Animated.View
          style={[styles.activeIndicator, { backgroundColor: theme.sidebarAccent }, indicatorStyle]}
        />
        <SymbolView
          name={item.symbol}
          size={16}
          tintColor={isActive ? theme.sidebarAccent : theme.sidebarTextMuted}
          weight={isActive ? 'bold' : 'medium'}
        />
        <ThemedText
          style={[
            styles.navLabel,
            { color: isActive ? theme.sidebarText : theme.sidebarTextMuted },
            isActive && styles.navLabelActive,
          ]}>
          {item.label}
        </ThemedText>

        {/* Badge count */}
        {item.badge != null && item.badge > 0 && (
          <View style={[styles.navBadge, { backgroundColor: isActive ? theme.sidebarAccent : '#3B82F6' }]}>
            <ThemedText style={styles.navBadgeText}>
              {item.badge > 99 ? '99+' : item.badge}
            </ThemedText>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

export function AdminSidebar({ onNavigate }: AdminSidebarProps) {
  const theme = useAdminTheme();
  const pathname = usePathname();
  const { canPath, loading: permsLoading } = useAdminPermissions();

  function navigate(path: string) {
    router.push(path as any);
    onNavigate?.();
  }

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: permsLoading
      ? group.items
      : group.items.filter((item) => canPath(item.path)),
  })).filter((group) => group.items.length > 0);

  return (
    <View
      style={[
        styles.sidebar,
        { backgroundColor: theme.sidebar, borderRightColor: theme.sidebarBorder },
      ]}>
      {/* Brand area */}
      <View style={[styles.brand, { borderBottomColor: theme.sidebarBorder }]}>
        <BrandLogo size={30} rounded={9} />
        <View style={styles.brandText}>
          <ThemedText style={[styles.brandName, { color: theme.sidebarText }]}>
            Sheyon Ai
          </ThemedText>
          <ThemedText style={[styles.brandSub, { color: theme.sidebarTextMuted }]}>
            Admin Console
          </ThemedText>
        </View>
        {/* Online status dot */}
        <View style={styles.onlineDot} />
      </View>

      {/* Nav groups */}
      <ScrollView style={styles.nav} contentContainerStyle={styles.navContent} showsVerticalScrollIndicator={false}>
        {visibleGroups.map((group) => (
          <View key={group.label} style={styles.group}>
            <View style={[styles.sectionLabelRow, { borderLeftColor: `${theme.sidebarTextMuted}44` }]}>
              <ThemedText style={[styles.sectionLabel, { color: theme.sidebarTextMuted }]}>
                {group.label.toUpperCase()}
              </ThemedText>
            </View>
            {group.items.map((item) => {
              const isActive =
                pathname === item.path ||
                (item.path !== '/admin' && pathname.startsWith(item.path));
              return (
                <SidebarNavItem
                  key={item.path}
                  item={item}
                  isActive={isActive}
                  onPress={() => navigate(item.path)}
                />
              );
            })}
          </View>
        ))}
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { borderTopColor: theme.sidebarBorder }]}>
        <Pressable
          onPress={() => {
            router.replace('/');
            onNavigate?.();
          }}
          style={({ pressed }) => [styles.footerBtn, pressed && { opacity: 0.65 }]}>
          <SymbolView
            name={{ ios: 'arrow.left.circle', android: 'arrow_back', web: 'arrow_back' } as any}
            size={16}
            tintColor={theme.sidebarTextMuted}
          />
          <ThemedText style={[styles.navLabel, { color: theme.sidebarTextMuted }]}>
            Back to App
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 248,
    height: '100%',
    borderRightWidth: StyleSheet.hairlineWidth,
    flexDirection: 'column',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  brandText: {
    flex: 1,
    gap: 2,
  },
  brandName: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 10,
    letterSpacing: 0.5,
    fontWeight: '500',
    textTransform: 'uppercase',
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
    position: 'absolute',
    top: 22,
    right: 18,
  },
  nav: {
    flex: 1,
  },
  navContent: {
    paddingHorizontal: 10,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 20,
  },
  group: {
    gap: 1,
  },
  sectionLabelRow: {
    paddingHorizontal: 10,
    paddingBottom: 7,
    paddingTop: 2,
    borderLeftWidth: 0,
  },
  sectionLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.3,
    opacity: 0.75,
  },
  navItemPressable: {
    borderRadius: 9,
    overflow: 'hidden',
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
    position: 'relative',
  },
  activeIndicator: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
  },
  navLabel: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  navLabelActive: {
    fontWeight: '650',
  },
  navBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  navBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0,
  },
  footer: {
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 9,
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
});
