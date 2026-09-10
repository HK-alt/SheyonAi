import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/brand-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useSupabaseAuth, type OAuthProvider } from '@/hooks/use-supabase-auth';
import { useTheme } from '@/hooks/use-theme';

function showError(message: string) {
  if (Platform.OS === 'web') {
    alert(message);
    return;
  }
  Alert.alert('Sign in failed', message);
}

export default function SignInScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { isConfigured, signInWithProvider, signInWithEmail } = useSupabaseAuth();
  const [pendingProvider, setPendingProvider] = useState<OAuthProvider | null>(null);
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const isWeb = Platform.OS === 'web';

  async function handleSignIn(provider: OAuthProvider) {
    if (pendingProvider) return;
    setPendingProvider(provider);
    try {
      await signInWithProvider(provider);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Something went wrong.');
    } finally {
      setPendingProvider(null);
    }
  }

  async function handleAdminSignIn() {
    if (!adminEmail.trim() || !adminPassword.trim()) {
      showError('Enter your admin email and password.');
      return;
    }
    setAdminLoading(true);
    try {
      await signInWithEmail(adminEmail.trim(), adminPassword);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Admin sign in failed.');
    } finally {
      setAdminLoading(false);
    }
  }

  const notices = !isConfigured ? (
    <View
      style={[
        styles.notice,
        { backgroundColor: theme.backgroundElement, borderColor: theme.composerBorder },
      ]}>
      <ThemedText type="smallBold">Supabase is not configured</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Copy .env.example to .env, fill in EXPO_PUBLIC_SUPABASE_URL and
        EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart the dev server. See
        docs/INTEGRATION_GUIDE.md.
      </ThemedText>
    </View>
  ) : null;

  const adminForm = showAdminForm ? (
    <View style={[styles.adminForm, { backgroundColor: theme.backgroundElement, borderColor: theme.composerBorder }]}>
      <ThemedText type="smallBold" style={styles.adminFormTitle}>Admin Sign In</ThemedText>
      <TextInput
        style={[
          styles.input,
          { backgroundColor: theme.composerBackground, borderColor: theme.composerBorder, color: theme.text },
        ]}
        placeholder="Admin email"
        placeholderTextColor={theme.textSecondary}
        autoCapitalize="none"
        keyboardType="email-address"
        value={adminEmail}
        onChangeText={setAdminEmail}
        editable={!adminLoading}
      />
      <TextInput
        style={[
          styles.input,
          { backgroundColor: theme.composerBackground, borderColor: theme.composerBorder, color: theme.text },
        ]}
        placeholder="Password"
        placeholderTextColor={theme.textSecondary}
        secureTextEntry
        value={adminPassword}
        onChangeText={setAdminPassword}
        editable={!adminLoading}
        onSubmitEditing={handleAdminSignIn}
        returnKeyType="go"
      />
      <View style={styles.adminButtons}>
        <Pressable
          onPress={() => setShowAdminForm(false)}
          style={[styles.adminCancelBtn, { borderColor: theme.composerBorder }]}>
          <ThemedText type="small" themeColor="textSecondary">Cancel</ThemedText>
        </Pressable>
        <Pressable
          onPress={handleAdminSignIn}
          disabled={adminLoading || !isConfigured}
          style={[styles.adminSignInBtn, { backgroundColor: theme.accent }, adminLoading && styles.dimmed]}>
          {adminLoading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <ThemedText type="smallBold" style={{ color: '#fff' }}>Sign In</ThemedText>
          )}
        </Pressable>
      </View>
    </View>
  ) : null;

  const actions = (
    <>
      <Pressable
        disabled={!isConfigured || pendingProvider !== null}
        onPress={() => handleSignIn('google')}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.sendButton },
          (pressed || !isConfigured) && styles.dimmed,
        ]}>
        {pendingProvider === 'google' ? (
          <ActivityIndicator size="small" color={theme.sendButtonIcon} />
        ) : (
          <ThemedText type="smallBold" style={{ color: theme.sendButtonIcon }}>
            Start with Google
          </ThemedText>
        )}
      </Pressable>

      <Pressable
        disabled={!isConfigured || pendingProvider !== null}
        onPress={() => handleSignIn('apple')}
        style={({ pressed }) => [
          styles.button,
          styles.secondaryButton,
          { backgroundColor: theme.backgroundElement, borderColor: theme.composerBorder },
          (pressed || !isConfigured) && styles.dimmed,
        ]}>
        {pendingProvider === 'apple' ? (
          <ActivityIndicator size="small" color={theme.text} />
        ) : (
          <ThemedText type="smallBold">Start with Apple</ThemedText>
        )}
      </Pressable>

      {adminForm}

      {!showAdminForm && (
        <Pressable
          onPress={() => setShowAdminForm(true)}
          style={styles.adminLink}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.adminLinkText}>
            Admin Login
          </ThemedText>
        </Pressable>
      )}

      <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
        Your conversations are stored securely and only visible to you.
      </ThemedText>
    </>
  );

  if (isWeb) {
    return (
      <ThemedView style={[styles.webPage, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View
          style={[
            styles.webCard,
            {
              backgroundColor: theme.composerBackground,
              borderColor: theme.composerBorder,
            },
          ]}>
          <View style={styles.webHero}>
            <BrandLogo size={72} rounded={18} />
            <ThemedText type="subtitle" style={styles.webTitle}>
              SheyonAI
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.tagline}>
              Homework help, explained step-by-step.
            </ThemedText>
            <ThemedText themeColor="textSecondary" type="small" style={styles.supporting}>
              Ask questions, get clear explanations, and learn as you go.
            </ThemedText>
          </View>
          <View style={styles.webActions}>
            {notices}
            {actions}
          </View>
        </View>
      </ThemedView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ThemedView
        style={[
          styles.container,
          { paddingTop: insets.top + Spacing.six, paddingBottom: insets.bottom + Spacing.five },
        ]}>
        <View style={styles.hero}>
          <BrandLogo size={96} rounded={24} />
          <ThemedText type="subtitle" style={styles.title}>
            SheyonAI
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.tagline}>
            Homework help, explained step-by-step.
          </ThemedText>
          <ThemedText themeColor="textSecondary" type="small" style={styles.supporting}>
            Ask questions, get clear explanations, and learn as you go.
          </ThemedText>
        </View>

        <View style={styles.actions}>
          {notices}
          {actions}
        </View>
      </ThemedView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    justifyContent: 'space-between',
  },
  webPage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  webCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.five,
    gap: Spacing.four,
    ...Platform.select({
      web: {
        boxShadow: '0 18px 48px rgba(26, 25, 21, 0.08)',
      },
    }),
  },
  webHero: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  webTitle: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  hero: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
  },
  title: {
    fontSize: 40,
    lineHeight: 48,
  },
  tagline: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  supporting: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: Spacing.three,
  },
  actions: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: Spacing.two,
  },
  webActions: {
    width: '100%',
    gap: Spacing.two,
  },
  notice: {
    borderRadius: 12,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.one,
    marginBottom: Spacing.two,
  },
  button: {
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  secondaryButton: {
    borderWidth: 1,
  },
  dimmed: {
    opacity: 0.6,
  },
  footnote: {
    textAlign: 'center',
    marginTop: Spacing.two,
  },
  adminLink: {
    alignSelf: 'center',
    paddingVertical: Spacing.one,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  adminLinkText: {
    textDecorationLine: 'underline',
  },
  adminForm: {
    borderRadius: 12,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  adminFormTitle: {
    marginBottom: Spacing.one,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontSize: 15,
  },
  adminButtons: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  adminCancelBtn: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  adminSignInBtn: {
    flex: 2,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
});
