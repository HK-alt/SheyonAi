import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AdminHeader } from '@/components/admin/admin-header';
import { AdminSidebar } from '@/components/admin/admin-sidebar';
import { AdminThemeProvider, useAdminTheme } from '@/hooks/use-admin-theme';

const SCREEN_TITLES: Record<string, string> = {
  '/admin': 'Overview',
  '/admin/users': 'User Management',
  '/admin/conversations': 'Conversations',
  '/admin/analytics': 'Analytics',
  '/admin/usage': 'AI Usage',
  '/admin/content': 'Learning Materials',
  '/admin/billing': 'Subscriptions',
  '/admin/subscriptions': 'Subscriptions',
  '/admin/credits': 'Credits',
  '/admin/revenue': 'Revenue',
  '/admin/api': 'API Management',
  '/admin/courses': 'Courses',
  '/admin/activity': 'Activity Logs',
  '/admin/payments': 'Payments',
  '/admin/coupons': 'Coupons',
  '/admin/support': 'Support',
  '/admin/notifications': 'Notifications',
  '/admin/announcements': 'Notifications',
  '/admin/audit': 'Activity Logs',
  '/admin/security': 'Security',
  '/admin/settings': 'Platform Settings',
};

export default function AdminLayout() {
  return (
    <AdminThemeProvider>
      <AdminLayoutInner />
    </AdminThemeProvider>
  );
}

function AdminLayoutInner() {
  const theme = useAdminTheme();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isWeb = Platform.OS === 'web';
  const title = SCREEN_TITLES[pathname] ?? 'Admin';

  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        <View style={[styles.shell, { backgroundColor: theme.canvas }]}>
          {isWeb && <AdminSidebar />}

          <View style={styles.main}>
            <AdminHeader
              title={title}
              showMenu={!isWeb}
              onMenuPress={() => setDrawerOpen(true)}
            />
            <View style={styles.stackWrap}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { flex: 1 } }} />
            </View>
          </View>

          {!isWeb && (
            <Modal
              visible={drawerOpen}
              transparent
              animationType="slide"
              onRequestClose={() => setDrawerOpen(false)}>
              <View style={styles.drawerOverlay}>
                <Pressable
                  style={styles.drawerBackdrop}
                  onPress={() => setDrawerOpen(false)}
                />
                <AdminSidebar onNavigate={() => setDrawerOpen(false)} />
              </View>
            </Modal>
          )}
        </View>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  shell: {
    flex: 1,
    flexDirection: 'row',
  },
  main: {
    flex: 1,
    flexDirection: 'column',
    minHeight: 0,
    minWidth: 0,
  },
  stackWrap: {
    flex: 1,
    minHeight: 0,
  },
  drawerOverlay: {
    flex: 1,
    flexDirection: 'row',
  },
  drawerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
});
