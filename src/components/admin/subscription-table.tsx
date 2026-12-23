import { useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { PlanBadge, SubStatusBadge } from '@/components/admin/admin-badges';
import { AdminFilterChip } from '@/components/admin/admin-filter-chip';
import { AdminPager } from '@/components/admin/admin-pager';
import { AdminSearchBar } from '@/components/admin/admin-search-bar';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { formatDate } from '@/lib/admin-notify';
import type { AppPlan, BillingPeriod, SubscriptionSource } from '@/types/database';

export type SubRow = {
  user_id: string;
  email: string;
  plan: AppPlan;
  effective_plan: AppPlan;
  status: string;
  source: SubscriptionSource;
  billing_period: BillingPeriod | null;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  updated_at: string;
  total_count: number;
};

export type PlanFilter = 'all' | AppPlan;

const PLANS: AppPlan[] = ['free', 'premium', 'pro'];

const COL = {
  email: 2.2,
  plan: 0.9,
  status: 1.0,
  source: 0.9,
  period: 1.2,
  actions: 2.0,
} as const;

function isStripeLocked(item: SubRow) {
  return item.source === 'stripe' && ['active', 'trialing', 'past_due'].includes(item.status);
}

function SummaryStrip({ rows, totalCount }: { rows: SubRow[]; totalCount: number }) {
  const theme = useTheme();
  const counts = useMemo(() => {
    const free = rows.filter((r) => r.effective_plan === 'free').length;
    const premium = rows.filter((r) => r.effective_plan === 'premium').length;
    const pro = rows.filter((r) => r.effective_plan === 'pro').length;
    const stripe = rows.filter((r) => r.source === 'stripe').length;
    const active = rows.filter((r) =>
      ['active', 'trialing'].includes(r.status.toLowerCase()),
    ).length;
    return { total: totalCount, free, premium, pro, stripe, active };
  }, [rows, totalCount]);

  return (
    <View style={summaryStyles.grid}>
      <StatsCard
        label="Total"
        value={counts.total}
        sub="Matching filters"
        accent={theme.accent}
        symbol={{ ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' }}
        delayMs={0}
      />
      <StatsCard
        label="Active"
        value={counts.active}
        sub="On this page"
        accent={theme.success}
        positive
        symbol={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
        delayMs={40}
      />
      <StatsCard
        label="Free"
        value={counts.free}
        sub="On this page"
        accent={theme.textSecondary}
        symbol={{ ios: 'person.fill', android: 'person', web: 'person' }}
        delayMs={80}
      />
      <StatsCard
        label="Premium"
        value={counts.premium}
        sub="On this page"
        accent={theme.warning}
        symbol={{ ios: 'star.fill', android: 'star', web: 'star' }}
        delayMs={120}
      />
      <StatsCard
        label="Pro"
        value={counts.pro}
        sub="On this page"
        accent={theme.accent}
        symbol={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }}
        delayMs={160}
      />
      <StatsCard
        label="Stripe"
        value={counts.stripe}
        sub="On this page"
        accent={theme.sidebarAccent}
        symbol={{ ios: 'link', android: 'link', web: 'link' }}
        delayMs={200}
      />
    </View>
  );
}

const summaryStyles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
});

function PlanGrantButtons({
  item,
  busy,
  onGrant,
}: {
  item: SubRow;
  busy: boolean;
  onGrant: (userId: string, plan: AppPlan) => void;
}) {
  const theme = useTheme();
  const locked = isStripeLocked(item);

  if (busy) return <ActivityIndicator />;

  return (
    <View style={styles.planActions}>
      {PLANS.map((plan) => {
        const active = item.effective_plan === plan;
        const disabled = locked && plan !== item.effective_plan;
        return (
          <Pressable
            key={plan}
            disabled={disabled}
            onPress={() => onGrant(item.user_id, plan)}
            style={({ pressed }) => [
              styles.planBtn,
              {
                borderColor: active ? theme.accent : theme.headerBorder,
                backgroundColor: active ? theme.accentMuted : theme.composerBackground,
                opacity: disabled ? 0.4 : 1,
              },
              pressed && !disabled && { opacity: 0.7 },
            ]}>
            <ThemedText
              style={[
                styles.planBtnText,
                { color: active ? theme.accent : theme.textSecondary },
              ]}>
              {plan}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

function SubRowWeb({
  item,
  busy,
  onGrant,
}: {
  item: SubRow;
  busy: boolean;
  onGrant: (userId: string, plan: AppPlan) => void;
}) {
  const theme = useTheme();
  const locked = isStripeLocked(item);

  return (
    <View style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
      <View style={[styles.col, { flex: COL.email, minWidth: 0 }]}>
        <ThemedText style={styles.email} numberOfLines={1}>
          {item.email}
        </ThemedText>
        {locked ? (
          <ThemedText style={styles.hint} themeColor="textSecondary" numberOfLines={1}>
            Stripe-managed
          </ThemedText>
        ) : null}
      </View>
      <View style={[styles.col, { flex: COL.plan }]}>
        <PlanBadge plan={item.effective_plan} />
      </View>
      <View style={[styles.col, { flex: COL.status }]}>
        <SubStatusBadge status={item.status} />
      </View>
      <View style={[styles.col, { flex: COL.source }]}>
        <ThemedText style={styles.colText} themeColor="textSecondary" numberOfLines={1}>
          {item.source}
          {item.billing_period ? ` · ${item.billing_period}` : ''}
        </ThemedText>
      </View>
      <View style={[styles.col, { flex: COL.period }]}>
        <ThemedText style={styles.colText} themeColor="textSecondary" numberOfLines={1}>
          {item.current_period_end ? formatDate(item.current_period_end) : '—'}
        </ThemedText>
      </View>
      <View style={[styles.col, { flex: COL.actions }]}>
        <PlanGrantButtons item={item} busy={busy} onGrant={onGrant} />
      </View>
    </View>
  );
}

function SubRowMobile({
  item,
  busy,
  onGrant,
}: {
  item: SubRow;
  busy: boolean;
  onGrant: (userId: string, plan: AppPlan) => void;
}) {
  const theme = useTheme();
  const locked = isStripeLocked(item);

  return (
    <View style={[styles.mobileRow, { borderBottomColor: theme.headerBorder }]}>
      <View style={styles.mobileTop}>
        <View style={styles.mobileInfo}>
          <ThemedText style={styles.email} numberOfLines={1}>
            {item.email}
          </ThemedText>
          <ThemedText style={styles.hint} themeColor="textSecondary" numberOfLines={1}>
            {item.source}
            {item.billing_period ? ` · ${item.billing_period}` : ''}
            {item.current_period_end
              ? ` · ${formatDate(item.current_period_end)}`
              : ' · No expiry'}
            {locked ? ' · Stripe-managed' : ''}
          </ThemedText>
        </View>
        <View style={styles.mobileBadges}>
          <PlanBadge plan={item.effective_plan} />
          <SubStatusBadge status={item.status} />
        </View>
      </View>
      <PlanGrantButtons item={item} busy={busy} onGrant={onGrant} />
    </View>
  );
}

interface SubscriptionTableProps {
  rows: SubRow[];
  loading: boolean;
  totalCount: number;
  pageSize: number;
  offset: number;
  search: string;
  planFilter: PlanFilter;
  busyId: string | null;
  onSearchChange: (value: string) => void;
  onPlanFilterChange: (value: PlanFilter) => void;
  onPageChange: (offset: number) => void;
  onGrantPlan: (userId: string, plan: AppPlan) => void;
  onRefresh?: () => void;
}

export function SubscriptionTable({
  rows,
  loading,
  totalCount,
  pageSize,
  offset,
  search,
  planFilter,
  busyId,
  onSearchChange,
  onPlanFilterChange,
  onPageChange,
  onGrantPlan,
  onRefresh,
}: SubscriptionTableProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' && width >= 900;

  const planCounts = useMemo(
    () => ({
      all: totalCount,
      free: rows.filter((r) => r.effective_plan === 'free').length,
      premium: rows.filter((r) => r.effective_plan === 'premium').length,
      pro: rows.filter((r) => r.effective_plan === 'pro').length,
    }),
    [rows, totalCount],
  );

  const listHeader = (
    <View style={styles.listHeader}>
      <SummaryStrip rows={rows} totalCount={totalCount} />

      <View style={styles.toolbar}>
        <AdminSearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder="Search by email…"
        />
      </View>

      <View style={styles.filters}>
        <AdminFilterChip
          label="All plans"
          active={planFilter === 'all'}
          count={planCounts.all}
          onPress={() => onPlanFilterChange('all')}
        />
        <AdminFilterChip
          label="Free"
          active={planFilter === 'free'}
          count={planCounts.free}
          onPress={() => onPlanFilterChange(planFilter === 'free' ? 'all' : 'free')}
        />
        <AdminFilterChip
          label="Premium"
          active={planFilter === 'premium'}
          count={planCounts.premium}
          onPress={() => onPlanFilterChange(planFilter === 'premium' ? 'all' : 'premium')}
        />
        <AdminFilterChip
          label="Pro"
          active={planFilter === 'pro'}
          count={planCounts.pro}
          onPress={() => onPlanFilterChange(planFilter === 'pro' ? 'all' : 'pro')}
        />
      </View>

      {isWide && !loading && (
        <View style={[styles.headerRow, { borderBottomColor: theme.headerBorder }]}>
          <View style={[styles.th, { flex: COL.email, minWidth: 0 }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary">
              Email
            </ThemedText>
          </View>
          <View style={[styles.th, { flex: COL.plan }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary">
              Plan
            </ThemedText>
          </View>
          <View style={[styles.th, { flex: COL.status }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary">
              Status
            </ThemedText>
          </View>
          <View style={[styles.th, { flex: COL.source }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary">
              Source
            </ThemedText>
          </View>
          <View style={[styles.th, { flex: COL.period }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary">
              Period end
            </ThemedText>
          </View>
          <View style={[styles.th, { flex: COL.actions }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary">
              Grant plan
            </ThemedText>
          </View>
        </View>
      )}

      {!loading && (
        <AdminPager
          offset={offset}
          pageSize={pageSize}
          totalCount={totalCount}
          itemCount={rows.length}
          onPageChange={onPageChange}
        />
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        style={styles.list}
        data={loading ? [] : rows}
        keyExtractor={(item) => item.user_id}
        ListHeaderComponent={listHeader}
        renderItem={({ item }) =>
          isWide ? (
            <SubRowWeb
              item={item}
              busy={busyId === item.user_id}
              onGrant={onGrantPlan}
            />
          ) : (
            <SubRowMobile
              item={item}
              busy={busyId === item.user_id}
              onGrant={onGrantPlan}
            />
          )
        }
        onRefresh={onRefresh}
        refreshing={loading}
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator />
              <ThemedText style={styles.loadingText} themeColor="textSecondary">
                Loading subscriptions…
              </ThemedText>
            </View>
          ) : (
            <View style={styles.center}>
              <SymbolView
                name={{ ios: 'creditcard', android: 'credit_card', web: 'credit_card' }}
                size={28}
                tintColor={theme.textSecondary}
                style={{ opacity: 0.4 }}
              />
              <ThemedText themeColor="textSecondary" style={{ marginTop: 8 }}>
                No subscriptions match your filters
              </ThemedText>
            </View>
          )
        }
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  listHeader: {
    gap: 14,
    paddingBottom: 4,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  th: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  thText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  col: {
    justifyContent: 'center',
    minWidth: 0,
  },
  colText: {
    fontSize: 12,
  },
  email: {
    fontSize: 13,
    fontWeight: '600',
  },
  hint: {
    fontSize: 11,
    marginTop: 2,
  },
  planActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  planBtn: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  planBtnText: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  mobileRow: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  mobileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  mobileInfo: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  mobileBadges: {
    gap: 4,
    alignItems: 'flex-end',
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 8,
    fontSize: 13,
  },
});
