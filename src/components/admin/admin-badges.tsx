import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';
import type { AppPlan, AppRole, PaymentStatus } from '@/types/database';

const badgeStyles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 5,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});

function capitalize(label: string) {
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function RoleBadge({ role }: { role: AppRole }) {
  const theme = useAdminTheme();
  const p = theme.badges[role];
  return (
    <View style={[badgeStyles.wrap, { backgroundColor: p.bg, borderColor: p.border }]}>
      <ThemedText style={[badgeStyles.text, { color: p.text }]}>{capitalize(role)}</ThemedText>
    </View>
  );
}

export function PlanBadge({ plan }: { plan?: AppPlan }) {
  const theme = useAdminTheme();
  const label = plan ?? 'free';
  const p =
    label === 'pro'
      ? theme.badges.planPro
      : label === 'premium'
        ? theme.badges.planPremium
        : theme.badges.planFree;
  return (
    <View style={[badgeStyles.wrap, { backgroundColor: p.bg, borderColor: p.border }]}>
      <ThemedText style={[badgeStyles.text, { color: p.text }]}>{capitalize(label)}</ThemedText>
    </View>
  );
}

export function StatusBadge({ disabled }: { disabled: boolean }) {
  const theme = useAdminTheme();
  const p = disabled ? theme.badges.danger : theme.badges.success;
  return (
    <View style={[badgeStyles.wrap, { backgroundColor: p.bg, borderColor: p.border }]}>
      <View style={[badgeStyles.dot, { backgroundColor: p.text }]} />
      <ThemedText style={[badgeStyles.text, { color: p.text }]}>
        {disabled ? 'Disabled' : 'Active'}
      </ThemedText>
    </View>
  );
}

/** Subscription / Stripe lifecycle status. */
export function SubStatusBadge({ status }: { status: string }) {
  const theme = useAdminTheme();
  const normalized = status.toLowerCase();
  const p =
    normalized === 'active' || normalized === 'trialing'
      ? theme.badges.success
      : normalized === 'past_due' || normalized === 'unpaid'
        ? theme.badges.warning
        : normalized === 'canceled' || normalized === 'cancelled' || normalized === 'incomplete_expired'
          ? theme.badges.danger
          : theme.badges.planFree;
  const label = status.replaceAll('_', ' ');
  return (
    <View style={[badgeStyles.wrap, { backgroundColor: p.bg, borderColor: p.border }]}>
      <View style={[badgeStyles.dot, { backgroundColor: p.text }]} />
      <ThemedText style={[badgeStyles.text, { color: p.text }]}>{capitalize(label)}</ThemedText>
    </View>
  );
}

/** Payment transaction status. */
export function PaymentStatusBadge({ status }: { status: PaymentStatus | string }) {
  const theme = useAdminTheme();
  const normalized = status.toLowerCase();
  const p =
    normalized === 'succeeded'
      ? theme.badges.success
      : normalized === 'failed'
        ? theme.badges.danger
        : normalized === 'refunded'
          ? theme.badges.warning
          : theme.badges.planFree;
  const label = status.replaceAll('_', ' ');
  return (
    <View style={[badgeStyles.wrap, { backgroundColor: p.bg, borderColor: p.border }]}>
      <View style={[badgeStyles.dot, { backgroundColor: p.text }]} />
      <ThemedText style={[badgeStyles.text, { color: p.text }]}>{capitalize(label)}</ThemedText>
    </View>
  );
}
