import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/brand-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useEntitlements } from '@/context/entitlements-context';
import { useTheme } from '@/hooks/use-theme';
import { startCustomerPortal } from '@/lib/billing';

type PlanId = 'free' | 'premium' | 'pro';
type BillingPeriod = 'monthly' | 'yearly';

const PRICES = {
  premium: { monthly: '$9.99', yearly: '$79.99' },
  pro: { monthly: '$19.99', yearly: '$159.99' },
} as const;

const PLANS: {
  id: PlanId;
  name: string;
  tagline: string;
  badge?: string;
  included: string[];
  excluded?: string[];
}[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Get started with the basics',
    included: [
      'General chat',
      'Basic homework Q&A',
      '1 learning level',
      'Conversation history on this device',
    ],
    excluded: ['Subject tutors & Vision', 'Images, Research & Tutor toolkit'],
  },
  {
    id: 'premium',
    name: 'Premium',
    tagline: 'Full study toolkit for everyday learning',
    badge: 'Most popular',
    included: [
      'All subject tutors',
      'Vision homework help',
      'Image generation + library',
      'Research libraries + Ask AI',
      'Personal Tutor toolkit (lesson, quiz, plan, cards)',
      'Learning levels Kindergarten–Doctorate',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Everything in Premium, plus advanced labs',
    included: [
      'Everything in Premium',
      'Mind maps and presentations',
      'Coding workspace modes',
      'Priority responses',
      'Early access to new labs',
      'Priority support (support@sheyonai.app)',
    ],
  },
];

function planPrice(planId: PlanId, billing: BillingPeriod): string {
  if (planId === 'free') return '$0';
  return PRICES[planId][billing];
}

function planPriceHint(planId: PlanId, billing: BillingPeriod): string {
  if (planId === 'free') return 'forever';
  return billing === 'monthly' ? 'per month' : 'per year';
}

function continueLabel(planId: PlanId): string {
  if (planId === 'free') return 'Continue with Free';
  if (planId === 'premium') return 'Continue with Premium';
  return 'Continue with Pro';
}

export default function PremiumScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const params = useLocalSearchParams<{ checkout?: string }>();
  const { entitlements, refresh } = useEntitlements();
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('premium');
  const [billing, setBilling] = useState<BillingPeriod>('yearly');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const currentPlan = entitlements.plan;
  const hasStripeCustomer = Boolean(entitlements.stripe_customer_id);

  useEffect(() => {
    if (params.checkout === 'success') {
      setStatusMessage('Payment received. Your plan updates in a few seconds.');
      void refresh();
    } else if (params.checkout === 'cancel') {
      setStatusMessage('Checkout canceled. You can try again anytime.');
    }
  }, [params.checkout, refresh]);

  const footnote =
    selectedPlan === 'free'
      ? 'Stay on Free anytime. Upgrade when you need more.'
      : 'Cancel anytime. Subscriptions renew until you manage them in billing.';

  return (
    <ThemedView style={[styles.container, { backgroundColor: theme.chatSurface }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + Spacing.one,
            borderBottomColor: theme.headerBorder,
            backgroundColor: theme.background,
          },
        ]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityLabel="Go back"
          style={({ pressed }) => [
            styles.backButton,
            { backgroundColor: theme.backgroundElement },
            pressed && styles.pressed,
          ]}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
            size={22}
            weight="semibold"
            tintColor={theme.text}
          />
        </Pressable>
        <ThemedText type="smallBold" style={styles.headerTitle}>
          {currentPlan === 'free' ? 'Go Premium' : 'Your plan'}
        </ThemedText>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          isWeb && styles.contentWeb,
          { paddingBottom: insets.bottom + Spacing.five },
        ]}
        showsVerticalScrollIndicator={false}>
        <View
          style={[
            styles.hero,
            {
              backgroundColor: theme.accentMuted,
              borderColor: theme.composerBorder,
            },
          ]}>
          <View style={[styles.heroLogo, { backgroundColor: theme.background }]}>
            <BrandLogo size={40} rounded={10} />
          </View>
          <ThemedText style={styles.heroTitle}>Choose your Sheyon Ai plan</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.heroBody}>
            Free to start. Premium and Pro unlock tutors, Vision, Research, Images, and labs.
          </ThemedText>
        </View>

        <ThemedText type="smallBold" style={styles.sectionLabel}>
          Billing
        </ThemedText>

        <View style={[styles.billingToggle, { backgroundColor: theme.backgroundElement }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: billing === 'monthly' }}
            accessibilityLabel="Monthly billing"
            onPress={() => setBilling('monthly')}
            style={({ pressed }) => [
              styles.billingPill,
              billing === 'monthly' && {
                backgroundColor: theme.background,
                borderColor: theme.accent,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              type="smallBold"
              style={[
                styles.billingPillLabel,
                { color: billing === 'monthly' ? theme.accent : theme.textSecondary },
              ]}>
              Monthly
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: billing === 'yearly' }}
            accessibilityLabel="Yearly billing"
            onPress={() => setBilling('yearly')}
            style={({ pressed }) => [
              styles.billingPill,
              billing === 'yearly' && {
                backgroundColor: theme.background,
                borderColor: theme.accent,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              type="smallBold"
              style={[
                styles.billingPillLabel,
                { color: billing === 'yearly' ? theme.accent : theme.textSecondary },
              ]}>
              Yearly
            </ThemedText>
            {billing === 'yearly' ? (
              <View style={[styles.saveChipInline, { backgroundColor: theme.accent }]}>
                <ThemedText style={styles.saveChipLabel}>Save 33%</ThemedText>
              </View>
            ) : null}
          </Pressable>
        </View>

        <ThemedText type="smallBold" style={styles.sectionLabel}>
          Choose a plan
        </ThemedText>

        <View style={styles.planStack}>
          {PLANS.map((plan) => {
            const selected = selectedPlan === plan.id;
            const price = planPrice(plan.id, billing);
            const hint = planPriceHint(plan.id, billing);

            return (
              <Pressable
                key={plan.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${plan.name} plan ${price} ${hint}`}
                onPress={() => setSelectedPlan(plan.id)}
                style={({ pressed }) => [
                  styles.tierCard,
                  {
                    backgroundColor: selected ? theme.accentMuted : theme.background,
                    borderColor: selected ? theme.accent : theme.composerBorder,
                  },
                  pressed && styles.pressed,
                ]}>
                <View style={styles.tierHeader}>
                  <View style={styles.tierTitleBlock}>
                    <View style={styles.tierNameRow}>
                      <ThemedText type="smallBold" style={styles.tierName}>
                        {plan.name}
                      </ThemedText>
                      {plan.badge ? (
                        <View style={[styles.popularChip, { backgroundColor: theme.accent }]}>
                          <ThemedText style={styles.saveChipLabel}>{plan.badge}</ThemedText>
                        </View>
                      ) : null}
                    </View>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.tierTagline}>
                      {plan.tagline}
                    </ThemedText>
                  </View>
                  <View style={styles.tierPriceBlock}>
                    <ThemedText style={[styles.tierPrice, { color: theme.text }]}>{price}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {hint}
                    </ThemedText>
                  </View>
                </View>

                <View style={styles.featureList}>
                  {plan.included.map((feature) => (
                    <View key={feature} style={styles.featureRow}>
                      <SymbolView
                        name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
                        size={18}
                        tintColor={theme.accent}
                      />
                      <ThemedText style={styles.featureText}>{feature}</ThemedText>
                    </View>
                  ))}
                  {plan.excluded?.map((feature) => (
                    <View key={feature} style={styles.featureRow}>
                      <SymbolView
                        name={{ ios: 'xmark.circle', android: 'cancel', web: 'cancel' }}
                        size={18}
                        tintColor={theme.textSecondary}
                      />
                      <ThemedText
                        themeColor="textSecondary"
                        style={[styles.featureText, styles.featureExcluded]}>
                        {feature}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>

        {statusMessage ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
            {statusMessage}
          </ThemedText>
        ) : null}

        {currentPlan !== 'free' ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
            You are on {currentPlan === 'pro' ? 'Pro' : 'Premium'}
            {entitlements.source === 'admin' ? ' (comped by admin)' : ''}.
          </ThemedText>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={continueLabel(selectedPlan)}
          disabled={busy}
          onPress={() => {
            if (selectedPlan === 'free') {
              router.back();
              return;
            }
            router.push({
              pathname: '/billing',
              params: { plan: selectedPlan, period: billing },
            });
          }}
          style={({ pressed }) => [
            styles.continueButton,
            { backgroundColor: theme.sendButton },
            (pressed || busy) && styles.pressed,
          ]}>
          <ThemedText type="smallBold" style={{ color: theme.sendButtonIcon }}>
            {continueLabel(selectedPlan)}
          </ThemedText>
        </Pressable>

        {hasStripeCustomer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Manage billing"
            disabled={busy}
            onPress={() => {
              void (async () => {
                setBusy(true);
                try {
                  await startCustomerPortal();
                } catch (error) {
                  const message =
                    error instanceof Error ? error.message : 'Could not open billing portal.';
                  setStatusMessage(message);
                  if (Platform.OS !== 'web') Alert.alert('Billing', message);
                } finally {
                  setBusy(false);
                }
              })();
            }}
            style={({ pressed }) => [styles.manageLink, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.accent }}>
              Manage billing
            </ThemedText>
          </Pressable>
        ) : null}

        <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
          {footnote}
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  headerSpacer: {
    width: 44,
  },
  content: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  contentWeb: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
  },
  hero: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroLogo: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  heroBody: {
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 360,
  },
  sectionLabel: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.2,
    textTransform: 'uppercase',
    opacity: 0.7,
  },
  billingToggle: {
    flexDirection: 'row',
    gap: 6,
    padding: 4,
    borderRadius: 14,
  },
  billingPill: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  billingPillLabel: {
    fontSize: 14,
    lineHeight: 18,
  },
  saveChipInline: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  saveChipLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  planStack: {
    gap: 12,
  },
  tierCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 14,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  tierHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  tierTitleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  tierNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  tierName: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  popularChip: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  tierTagline: {
    lineHeight: 18,
  },
  tierPriceBlock: {
    alignItems: 'flex-end',
  },
  tierPrice: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  featureList: {
    gap: 10,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  featureText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  featureExcluded: {
    textDecorationLine: 'none',
    opacity: 0.85,
  },
  continueButton: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  manageLink: {
    alignItems: 'center',
    paddingVertical: 4,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  footnote: {
    textAlign: 'center',
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.72,
  },
});
