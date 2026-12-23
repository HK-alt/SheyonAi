import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { FEATURE_COPY, type EntitlementFeature } from '@/lib/entitlements';
import {
  isProFeature,
  setUpgradePromptHandler,
  upgradeCtaLabel,
} from '@/lib/prompt-upgrade';

type FeatureIcon = {
  ios: string;
  android: string;
  web: string;
};

const FEATURE_ICONS: Record<EntitlementFeature, FeatureIcon> = {
  general_chat: {
    ios: 'bubble.left.and.bubble.right.fill',
    android: 'forum',
    web: 'forum',
  },
  subject_tutors: {
    ios: 'book.fill',
    android: 'menu_book',
    web: 'menu_book',
  },
  vision: {
    ios: 'eye.fill',
    android: 'visibility',
    web: 'visibility',
  },
  image_generation: {
    ios: 'photo.on.rectangle.angled',
    android: 'image',
    web: 'image',
  },
  research: {
    ios: 'doc.text.magnifyingglass',
    android: 'manage_search',
    web: 'manage_search',
  },
  rag: {
    ios: 'doc.richtext',
    android: 'description',
    web: 'description',
  },
  personal_tutor: {
    ios: 'person.fill',
    android: 'person',
    web: 'person',
  },
  kid_mode: {
    ios: 'figure.and.child.holdinghands',
    android: 'child_care',
    web: 'child_care',
  },
  mind_maps: {
    ios: 'point.3.connected.trianglepath.dotted',
    android: 'hub',
    web: 'hub',
  },
  presentations: {
    ios: 'rectangle.on.rectangle.angled',
    android: 'slideshow',
    web: 'slideshow',
  },
  coding: {
    ios: 'chevron.left.forwardslash.chevron.right',
    android: 'code',
    web: 'code',
  },
};

/**
 * Global host for the premium upgrade dialog. Mount once near the app root.
 * Imperative callers use `promptUpgrade` / `requireFeatureOrUpgrade`.
 */
export function UpgradePromptHost() {
  const theme = useTheme();
  const [feature, setFeature] = useState<EntitlementFeature | null>(null);

  useEffect(() => {
    setUpgradePromptHandler(setFeature);
    return () => setUpgradePromptHandler(null);
  }, []);

  const close = useCallback(() => setFeature(null), []);

  const goPremium = useCallback(() => {
    setFeature(null);
    router.push('/premium');
  }, []);

  const visible = feature !== null;
  const copy = feature ? FEATURE_COPY[feature] : null;
  const icon = feature ? FEATURE_ICONS[feature] : FEATURE_ICONS.general_chat;
  const ctaLabel = feature ? upgradeCtaLabel(feature) : 'Go Premium';
  const eyebrow = feature && isProFeature(feature) ? 'Pro feature' : 'Premium feature';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss upgrade dialog"
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityRole="alert"
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: theme.background,
              borderColor: theme.headerBorder,
            },
          ]}>
          <View style={[styles.iconRing, { backgroundColor: theme.accentMuted }]}>
            <View style={[styles.iconBadge, { backgroundColor: theme.accent }]}>
              <SymbolView
                // Feature icons vary; cast keeps SymbolView typing satisfied.
                name={icon as never}
                size={22}
                tintColor="#FFFFFF"
                weight="semibold"
              />
            </View>
          </View>

          <ThemedText type="small" themeColor="textSecondary" style={styles.eyebrow}>
            {eyebrow}
          </ThemedText>
          <ThemedText style={styles.title}>{copy?.title ?? 'Premium'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
            {copy?.message ?? 'Upgrade to unlock this feature.'}
          </ThemedText>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              onPress={close}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.button,
                styles.cancelButton,
                {
                  backgroundColor:
                    hovered || pressed ? theme.backgroundSelected : theme.backgroundElement,
                  borderColor: theme.composerBorder,
                },
              ]}>
              <ThemedText type="small" style={styles.cancelLabel}>
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={ctaLabel}
              onPress={goPremium}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.button,
                styles.premiumButton,
                { backgroundColor: theme.accent },
                { opacity: pressed ? 0.86 : hovered ? 0.94 : 1 },
              ]}>
              <SymbolView
                name={{
                  ios: 'crown.fill',
                  android: 'workspace_premium',
                  web: 'workspace_premium',
                }}
                size={15}
                tintColor="#FFFFFF"
                weight="semibold"
              />
              <ThemedText type="small" style={styles.premiumLabel}>
                {ctaLabel}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.18,
        shadowRadius: 30,
      },
      android: { elevation: 12 },
      web: { boxShadow: '0 16px 40px rgba(0, 0, 0, 0.18)' },
    }),
  },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  title: {
    marginTop: 6,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.35,
    textAlign: 'center',
  },
  message: {
    maxWidth: 320,
    marginTop: 8,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 26,
  },
  button: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  cancelButton: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  cancelLabel: {
    fontWeight: '600',
    fontSize: 14,
  },
  premiumButton: {
    borderWidth: 0,
  },
  premiumLabel: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});
