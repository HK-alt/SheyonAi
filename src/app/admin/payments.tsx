import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { PaymentStatusBadge } from '@/components/admin/admin-badges';
import { AdminFilterChip } from '@/components/admin/admin-filter-chip';
import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { AdminPager } from '@/components/admin/admin-pager';
import { AdminSearchBar } from '@/components/admin/admin-search-bar';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { adminNotify, formatCents, formatDate } from '@/lib/admin-notify';
import { supabase } from '@/lib/supabase';
import type { PaymentStatus } from '@/types/database';

type PaymentRow = {
  id: string;
  user_id: string | null;
  email: string | null;
  amount_cents: number;
  currency: string;
  status: PaymentStatus;
  kind: string;
  stripe_invoice_id: string | null;
  stripe_payment_intent_id: string | null;
  description: string | null;
  created_at: string;
  total_count: number;
};

const STATUSES = ['all', 'succeeded', 'failed', 'refunded', 'pending'] as const;
type StatusFilter = (typeof STATUSES)[number];

const PAGE_SIZE = 50;

export default function AdminPaymentsScreen() {
  const theme = useTheme();
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [offset, setOffset] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_payments', {
        p_limit: PAGE_SIZE,
        p_offset: offset,
        p_status: status === 'all' ? null : (status as PaymentStatus),
        p_search: search.trim() || null,
      });
      if (error) throw error;
      const list = (data ?? []) as PaymentRow[];
      setRows(list);
      setTotalCount(Number(list[0]?.total_count ?? list.length));
    } catch (e: unknown) {
      adminNotify('Payments', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [search, status, offset]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  function setStatusAndReset(next: StatusFilter) {
    setStatus(next);
    setOffset(0);
  }

  function setSearchAndReset(value: string) {
    setSearch(value);
    setOffset(0);
  }

  async function refund(id: string) {
    setBusyId(id);
    try {
      const { error } = await supabase.rpc('admin_refund_payment', {
        p_payment_id: id,
        p_reason: 'Admin refund',
      });
      if (error) throw error;
      await load();
    } catch (e: unknown) {
      adminNotify('Refund failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setBusyId(null);
    }
  }

  const kpis = useMemo(() => {
    const succeeded = rows.filter((r) => r.status === 'succeeded').length;
    const failed = rows.filter((r) => r.status === 'failed').length;
    const refunded = rows.filter((r) => r.status === 'refunded').length;
    const pending = rows.filter((r) => r.status === 'pending').length;
    const volume = rows
      .filter((r) => r.status === 'succeeded')
      .reduce((sum, r) => sum + r.amount_cents, 0);
    return { succeeded, failed, refunded, pending, volume };
  }, [rows]);

  const statusCounts = useMemo((): Record<StatusFilter, number> => {
    return {
      all: totalCount,
      succeeded: rows.filter((r) => r.status === 'succeeded').length,
      failed: rows.filter((r) => r.status === 'failed').length,
      refunded: rows.filter((r) => r.status === 'refunded').length,
      pending: rows.filter((r) => r.status === 'pending').length,
    };
  }, [rows, totalCount]);

  const pageStart = totalCount === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + rows.length, totalCount);

  return (
    <AdminPage
      title="Payments & Transactions"
      subtitle={
        loading
          ? 'Payment history, failed payments, refunds and invoices'
          : `${totalCount} transaction${totalCount !== 1 ? 's' : ''} · showing ${pageStart}–${pageEnd}`
      }
      actions={
        <AdminHeaderActions>
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load()}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
        <View style={styles.stack}>
          <View style={styles.kpiGrid}>
            <StatsCard
              label="Total"
              value={totalCount}
              sub="Matching filters"
              accent={theme.accent}
              symbol={{ ios: 'banknote.fill', android: 'payments', web: 'payments' }}
              delayMs={0}
            />
            <StatsCard
              label="Succeeded"
              value={kpis.succeeded}
              sub="On this page"
              accent={theme.success}
              positive
              symbol={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
              delayMs={40}
            />
            <StatsCard
              label="Failed"
              value={kpis.failed}
              sub="On this page"
              accent={theme.danger}
              positive={kpis.failed > 0 ? false : undefined}
              symbol={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
              delayMs={80}
            />
            <StatsCard
              label="Refunded"
              value={kpis.refunded}
              sub="On this page"
              accent={theme.warning}
              symbol={{ ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' }}
              delayMs={120}
            />
            <StatsCard
              label="Pending"
              value={kpis.pending}
              sub="On this page"
              accent={theme.textSecondary}
              symbol={{ ios: 'clock.fill', android: 'schedule', web: 'schedule' }}
              delayMs={160}
            />
            <StatsCard
              label="Volume"
              value={formatCents(kpis.volume)}
              sub="Succeeded on page"
              accent={theme.accent}
              symbol={{ ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' }}
              delayMs={200}
            />
          </View>

          <AdminSearchBar
            value={search}
            onChangeText={setSearchAndReset}
            placeholder="Search email, invoice, or description…"
          />

          <View style={styles.filters}>
            {STATUSES.map((item) => (
              <AdminFilterChip
                key={item}
                label={item === 'all' ? 'All' : item.replaceAll('_', ' ')}
                active={status === item}
                count={statusCounts[item]}
                onPress={() => setStatusAndReset(item)}
              />
            ))}
          </View>

          {!loading && (
            <AdminPager
              offset={offset}
              pageSize={PAGE_SIZE}
              totalCount={totalCount}
              itemCount={rows.length}
              onPageChange={setOffset}
            />
          )}

          <FlatList
            data={loading && rows.length === 0 ? [] : rows}
            keyExtractor={(item) => item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            refreshing={loading}
            onRefresh={() => void load()}
            ListEmptyComponent={
              loading ? (
                <View style={styles.center}>
                  <ActivityIndicator />
                  <ThemedText style={styles.loadingText} themeColor="textSecondary">
                    Loading payments…
                  </ThemedText>
                </View>
              ) : (
                <View style={styles.center}>
                  <SymbolView
                    name={{ ios: 'banknote', android: 'payments', web: 'payments' }}
                    size={28}
                    tintColor={theme.textSecondary}
                    style={{ opacity: 0.4 }}
                  />
                  <ThemedText themeColor="textSecondary" style={{ marginTop: 8 }}>
                    No payments match your filters
                  </ThemedText>
                </View>
              )
            }
            renderItem={({ item }) => (
              <View style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
                <View style={styles.info}>
                  <View style={styles.rowTop}>
                    <ThemedText style={styles.amount}>
                      {formatCents(item.amount_cents, item.currency)}
                    </ThemedText>
                    <PaymentStatusBadge status={item.status} />
                  </View>
                  <ThemedText style={styles.meta} themeColor="textSecondary">
                    {item.email ?? 'unknown'} · {item.kind}
                    {item.stripe_invoice_id ? ` · inv ${item.stripe_invoice_id.slice(-8)}` : ''}
                  </ThemedText>
                  <ThemedText style={styles.meta} themeColor="textSecondary">
                    {item.description || '—'} · {formatDate(item.created_at)}
                  </ThemedText>
                </View>
                {item.status === 'succeeded' ? (
                  busyId === item.id ? (
                    <ActivityIndicator />
                  ) : (
                    <Pressable
                      onPress={() => void refund(item.id)}
                      style={({ pressed }) => [
                        styles.refundBtn,
                        {
                          borderColor: theme.danger,
                          backgroundColor: theme.composerBackground,
                        },
                        pressed && { opacity: 0.7 },
                      ]}>
                      <ThemedText style={{ color: theme.danger, fontWeight: '600', fontSize: 12 }}>
                        Refund
                      </ThemedText>
                    </Pressable>
                  )
                ) : null}
              </View>
            )}
          />
        </View>
      </AdminListBody>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  stack: {
    flex: 1,
    minHeight: 0,
    gap: 14,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 8,
    fontSize: 13,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  info: { flex: 1, gap: 4, minWidth: 0 },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  amount: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12 },
  refundBtn: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
});
