import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AppStatusBanners } from '@/components/app-status-banners';
import { UpgradePromptHost } from '@/components/upgrade-prompt-modal';
import { Colors } from '@/constants/theme';
import { AuthProvider, useAuthContext } from '@/context/auth-context';
import { EntitlementsProvider } from '@/context/entitlements-context';
import { SessionChatProvider } from '@/context/session-chat-provider';
import { AppSettingsProvider } from '@/context/app-settings-context';
import {
  ThemePreferenceProvider,
  useThemePreference,
} from '@/context/theme-preference-context';

function RootNavigator() {
  const { resolvedScheme } = useThemePreference();
  const { session, isLoading, userRole } = useAuthContext();
  const palette = Colors[resolvedScheme];

  const isAdmin = !!session && userRole === 'admin';

  const navigationTheme = useMemo(() => {
    const base = resolvedScheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.text,
        background: palette.background,
        card: palette.background,
        text: palette.text,
        border: palette.headerBorder,
        notification: palette.accent,
      },
    };
  }, [palette, resolvedScheme]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.background);
  }, [palette.background]);

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar hidden />
      <AnimatedSplashOverlay />
      {/* Keep the splash overlay up until the persisted session is restored,
          so signed-in users never flash the sign-in screen. */}
      {isLoading ? (
        <View style={[styles.boot, { backgroundColor: palette.background }]}>
          <ActivityIndicator />
        </View>
      ) : (
        <View style={[styles.flex, { backgroundColor: palette.background }]}>
          <AppStatusBanners />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.background } }}>
            {/* Admin routes — only accessible to admin role */}
            <Stack.Protected guard={isAdmin}>
              <Stack.Screen name="admin" />
            </Stack.Protected>
            {/* Regular user routes */}
            <Stack.Protected guard={!!session}>
              <Stack.Screen name="index" />
              <Stack.Screen name="subject/[id]" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="premium" />
              <Stack.Screen name="billing" />
              <Stack.Screen name="explore" />
            </Stack.Protected>
            <Stack.Protected guard={!session}>
              <Stack.Screen name="sign-in" />
            </Stack.Protected>
          </Stack>
        </View>
      )}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    NotoSerifTibetan: require('../../assets/fonts/NotoSerifTibetan-Regular.ttf'),
    'NotoSerifTibetan-Medium': require('../../assets/fonts/NotoSerifTibetan-Medium.ttf'),
    'NotoSerifTibetan-Bold': require('../../assets/fonts/NotoSerifTibetan-Bold.ttf'),
  });

  // Native needs the bundled faces before Uchen can shape. Web also self-hosts
  // the same files via CSS, so a font error should not block the shell.
  if (Platform.OS !== 'web' && !fontsLoaded && !fontError) {
    return (
      <View style={[styles.flex, styles.boot, styles.root]}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={[styles.flex, styles.root]}>
      <ThemePreferenceProvider>
        <AppSettingsProvider>
          <AuthProvider>
            <EntitlementsProvider>
              <SessionChatProvider>
                <RootNavigator />
                <UpgradePromptHost />
              </SessionChatProvider>
            </EntitlementsProvider>
          </AuthProvider>
        </AppSettingsProvider>
      </ThemePreferenceProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  root: {
    backgroundColor: Colors.light.background,
  },
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
