import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/brand-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useEntitlements } from '@/context/entitlements-context';
import { useTheme } from '@/hooks/use-theme';
import { startCheckout } from '@/lib/billing';
import {
  formatPlanPrice,
  parseBillingPeriod,
  parsePaidPlan,
  PLAN_DETAILS,
  planPeriodLabel,
  planPriceHint,
  yearlyMonthlyEquivalent,
  yearlySavingsPercent,
  type BillingPeriod,
  type PaidPlanId,
} from '@/lib/plans';

function TrustRow({
  icon,
  label,
  tint,
}: {
  icon: { ios: string; android: string; web: string };
  label: string;
  tint: string;
}) {
  return (
    <View style={styles.trustRow}>
      <SymbolView name={icon as never} size={16} tintColor={tint} weight="semibold" />
      <ThemedText type="small" themeColor="textSecondary" style={styles.trustLabel}>
        {label}
      </ThemedText>
    </View>
  );
}

export default function BillingScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const params = useLocalSearchParams<{
    plan?: string;
    period?: string;
    checkout?: string;
  }>();
  const { refresh } = useEntitlements();

  const plan = useMemo(() => parsePaidPlan(params.plan), [params.plan]);
  const [period, setPeriod] = useState<BillingPeriod>(() => parseBillingPeriod(params.period));
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setPeriod(parseBillingPeriod(params.period));
  }, [params.period]);

  useEffect(() => {
    if (!plan) {
      router.replace('/premium');
    }
  }, [plan]);

  useEffect(() => {
    if (params.checkout === 'success') {
      setStatusMessage('Payment received. Your plan updates in a few seconds.');
      void refresh();
    } else if (params.checkout === 'cancel') {
      setStatusMessage('Checkout canceled. You can try again anytime.');
    }
  }, [params.checkout, refresh]);

  const details = plan ? PLAN_DETAILS[plan] : null;
  const price = plan ? formatPlanPrice(plan, period) : '';
  const savings = plan && period === 'yearly' ? yearlySavingsPercent(plan) : 0;

  const handleCheckout = useCallback(async () => {
    if (!plan || busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      await startCheckout(plan, period);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not start checkout.';
      setStatusMessage(message);
      if (Platform.OS !== 'web') Alert.alert('Billing', message);
    } finally {
      setBusy(false);
    }
  }, [busy, period, plan]);

  if (!plan || !details) {
    return (
      <ThemedView style={[styles.container, { backgroundColor: theme.chatSurface }]}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </ThemedView>
    );
  }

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
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
              return;
            }
            router.replace('/premium');
          }}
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
          Billing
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
              backgroundColor: theme.background,
              borderColor: theme.composerBorder,
            },
          ]}>
          <View style={[styles.heroIconRing, { backgroundColor: theme.accentMuted }]}>
            <View style={[styles.heroIconBadge, { backgroundColor: theme.accent }]}>
              <SymbolView
                name={{
                  ios: 'creditcard.fill',
                  android: 'credit_card',
                  web: 'credit_card',
                }}
                size={22}
                tintColor="#FFFFFF"
                weight="semibold"
              />
            </View>
          </View>
          <ThemedText style={styles.heroTitle}>Confirm your subscription</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.heroBody}>
            Review your plan, then continue to Stripe for secure payment.
          </ThemedText>
        </View>

        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: theme.background,
              borderColor: theme.composerBorder,
            },
          ]}>
          <View style={styles.summaryHeader}>
            <View style={styles.summaryBrand}>
              <BrandLogo size={36} rounded={10} />
              <View style={styles.summaryBrandText}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.summaryEyebrow}>
                  Sheyon Ai
                </ThemedText>
                <View style={styles.planNameRow}>
                  <ThemedText style={styles.planName}>{details.name}</ThemedText>
                  {details.badge ? (
                    <View style={[styles.badge, { backgroundColor: theme.accent }]}>
                      <ThemedText style={styles.badgeLabel}>{details.badge}</ThemedText>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
            <View style={styles.priceBlock}>
              <ThemedText style={[styles.price, { color: theme.text }]}>{price}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {planPriceHint(period)}
              </ThemedText>
            </View>
          </View>

          <ThemedText type="small" themeColor="textSecondary" style={styles.planTagline}>
            {details.tagline}
          </ThemedText>

          <View style={[styles.divider, { backgroundColor: theme.headerBorder }]} />

          <ThemedText type="smallBold" style={styles.sectionLabel}>
            Billing period
          </ThemedText>
          <View style={[styles.periodToggle, { backgroundColor: theme.backgroundElement }]}>
            {(['monthly', 'yearly'] as const).map((option) => {
              const selected = period === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${planPeriodLabel(option)} billing`}
                  onPress={() => setPeriod(option)}
                  style={({ pressed }) => [
                    styles.periodPill,
                    selected && {
                      backgroundColor: theme.background,
                      borderColor: theme.accent,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    type="smallBold"
                    style={{
                      color: selected ? theme.accent : theme.textSecondary,
                      fontSize: 14,
                    }}>
                    {planPeriodLabel(option)}
                  </ThemedText>
                  {option === 'yearly' ? (
                    <View style={[styles.saveChip, { backgroundColor: theme.accent }]}>
                      <ThemedText style={styles.saveChipLabel}>Save {savings || yearlySavingsPercent(plan)}%</ThemedText>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.orderRows, { borderColor: theme.headerBorder }]}>
            <View style={styles.orderRow}>
              <ThemedText type="small" themeColor="textSecondary">
                Plan
              </ThemedText>
              <ThemedText type="smallBold">{details.name}</ThemedText>
            </View>
            <View style={styles.orderRow}>
              <ThemedText type="small" themeColor="textSecondary">
                Billing
              </ThemedText>
              <ThemedText type="smallBold">{planPeriodLabel(period)}</ThemedText>
            </View>
            {period === 'yearly' ? (
              <View style={styles.orderRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  Effective monthly
                </ThemedText>
                <ThemedText type="smallBold">{yearlyMonthlyEquivalent(plan)}/mo</ThemedText>
              </View>
            ) : null}
            <View
              style={[
                styles.orderRow,
                styles.orderTotal,
                { borderTopColor: theme.headerBorder },
              ]}>
              <ThemedText type="smallBold">Due today</ThemedText>
              <ThemedText style={[styles.dueToday, { color: theme.text }]}>{price}</ThemedText>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.includesCard,
            {
              backgroundColor: theme.background,
              borderColor: theme.composerBorder,
            },
          ]}>
          <ThemedText type="smallBold" style={styles.includesTitle}>
            Included with {details.name}
          </ThemedText>
          <View style={styles.featureList}>
            {details.highlights.map((feature) => (
              <View key={feature} style={styles.featureRow}>
                <SymbolView
                  name={{
                    ios: 'checkmark.circle.fill',
                    android: 'check_circle',
                    web: 'check_circle',
                  }}
                  size={18}
                  tintColor={theme.accent}
                />
                <ThemedText style={styles.featureText}>{feature}</ThemedText>
              </View>
            ))}
          </View>
        </View>

        <View
          style={[
            styles.trustCard,
            {
              backgroundColor: theme.accentMuted,
              borderColor: theme.composerBorder,
            },
          ]}>
          <TrustRow
            icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
            label="Secure checkout powered by Stripe"
            tint={theme.accent}
          />
          <TrustRow
            icon={{ ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' }}
            label="Cancel anytime from Manage billing"
            tint={theme.accent}
          />
          <TrustRow
            icon={{ ios: 'shield.fill', android: 'verified_user', web: 'verified_user' }}
            label="Your card details never touch Sheyon Ai servers"
            tint={theme.accent}
          />
        </View>

        {statusMessage ? (
          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor: theme.background,
                borderColor: theme.composerBorder,
              },
            ]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.statusText}>
              {statusMessage}
            </ThemedText>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pay ${price} and continue to Stripe`}
          disabled={busy}
          onPress={() => {
            void handleCheckout();
          }}
          style={({ pressed }) => [
            styles.payButton,
            { backgroundColor: theme.accent },
            (pressed || busy) && styles.pressed,
          ]}>
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <SymbolView
                name={{
                  ios: 'lock.fill',
                  android: 'lock',
                  web: 'lock',
                }}
                size={16}
                tintColor="#FFFFFF"
                weight="semibold"
              />
              <ThemedText type="smallBold" style={styles.payButtonLabel}>
                Continue to secure checkout
              </ThemedText>
            </>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change plan"
          disabled={busy}
          onPress={() => router.replace('/premium')}
          style={({ pressed }) => [styles.changePlan, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            Change plan
          </ThemedText>
        </Pressable>

        <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
          You will be redirected to Stripe to complete payment. Subscriptions renew automatically
          until canceled.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  heroIconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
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
    maxWidth: 340,
  },
  summaryCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.06,
        shadowRadius: 16,
      },
      android: { elevation: 2 },
      web: { boxShadow: '0 8px 24px rgba(0, 0, 0, 0.06)' },
    }),
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryBrand: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryBrandText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  summaryEyebrow: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  planNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  planName: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  badgeLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  priceBlock: {
    alignItems: 'flex-end',
  },
  price: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  planTagline: {
    lineHeight: 18,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  sectionLabel: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    opacity: 0.7,
  },
  periodToggle: {
    flexDirection: 'row',
    gap: 6,
    padding: 4,
    borderRadius: 14,
  },
  periodPill: {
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
  saveChip: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  saveChipLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  orderRows: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 10,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  orderTotal: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dueToday: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  includesCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 14,
  },
  includesTitle: {
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.2,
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
  trustCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  trustLabel: {
    flex: 1,
    lineHeight: 18,
  },
  statusBanner: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  statusText: {
    textAlign: 'center',
    lineHeight: 18,
  },
  payButton: {
    minHeight: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: Spacing.three,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  payButtonLabel: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 20,
  },
  changePlan: {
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
