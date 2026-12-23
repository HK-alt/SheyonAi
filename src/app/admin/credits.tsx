import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AdminFilterChip } from '@/components/admin/admin-filter-chip';
import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { AdminPager } from '@/components/admin/admin-pager';
import { AdminSearchBar } from '@/components/admin/admin-search-bar';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { adminNotify } from '@/lib/admin-notify';
import { supabase } from '@/lib/supabase';
import type { CreditEntryKind } from '@/types/database';

type CreditRow = {
  user_id: string;
  email: string;
  full_name: string | null;
  balance: number;
  updated_at: string;
  total_count: number;
};

type LedgerRow = {
  id: string;
  amount: number;
  kind: CreditEntryKind;
  reason: string;
  actor_email: string | null;
  balance_after: number;
  created_at: string;
};

const KINDS: { id: CreditEntryKind; label: string }[] = [
  { id: 'grant', label: 'Give' },
  { id: 'deduct', label: 'Deduct' },
  { id: 'refund', label: 'Refund' },
  { id: 'adjust', label: 'Adjust' },
];

const PAGE_SIZE = 50;

export default function AdminCreditsScreen() {
  const theme = useTheme();
  const [rows, setRows] = useState<CreditRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<CreditRow | null>(null);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [kind, setKind] = useState<CreditEntryKind>('grant');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_credits', {
        p_limit: PAGE_SIZE,
        p_offset: offset,
        p_search: search.trim() || null,
      });
      if (error) throw error;
      const list = (data ?? []) as CreditRow[];
      setRows(list);
      setTotalCount(Number(list[0]?.total_count ?? list.length));
    } catch (e: unknown) {
      adminNotify('Credits', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [search, offset]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  function setSearchAndReset(value: string) {
    setSearch(value);
    setOffset(0);
  }

  async function openUser(row: CreditRow) {
    setSelected(row);
    setAmount('');
    setReason('');
    setKind('grant');
    const { data } = await supabase.rpc('admin_list_credit_ledger', {
      p_user_id: row.user_id,
      p_limit: 40,
    });
    setLedger((data ?? []) as LedgerRow[]);
  }

  async function apply() {
    if (!selected) return;
    const n = Number(amount);
    if (!Number.isFinite(n) || n === 0) {
      adminNotify('Credits', 'Enter a non-zero amount');
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc('admin_adjust_credits', {
        p_user_id: selected.user_id,
        p_amount: Math.trunc(n),
        p_kind: kind,
        p_reason: reason.trim(),
      });
      if (error) throw error;
      setAmount('');
      setReason('');
      await load();
      const { data } = await supabase.rpc('admin_list_credit_ledger', {
        p_user_id: selected.user_id,
        p_limit: 40,
      });
      setLedger((data ?? []) as LedgerRow[]);
      const refreshed = (
        await supabase.rpc('admin_list_credits', {
          p_limit: 1,
          p_offset: 0,
          p_search: selected.email,
        })
      ).data as CreditRow[] | null;
      const match = refreshed?.find((r) => r.user_id === selected.user_id);
      if (match) setSelected(match);
    } catch (e: unknown) {
      adminNotify('Adjust failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setBusy(false);
    }
  }

  const kpis = useMemo(() => {
    const balances = rows.map((r) => r.balance);
    const totalBalance = balances.reduce((s, b) => s + b, 0);
    const zero = balances.filter((b) => b === 0).length;
    const low = balances.filter((b) => b > 0 && b < 10).length;
    const avg = balances.length ? Math.round(totalBalance / balances.length) : 0;
    return { totalBalance, zero, low, avg };
  }, [rows]);

  const pageStart = totalCount === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + rows.length, totalCount);

  return (
    <AdminPage
      title="Credit Management"
      subtitle={
        loading
          ? 'Give, deduct, refund and adjust student credits'
          : `${totalCount} student${totalCount !== 1 ? 's' : ''} · showing ${pageStart}–${pageEnd}`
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
              label="Students"
              value={totalCount}
              sub="Matching search"
              accent={theme.accent}
              symbol={{ ios: 'person.3.fill', android: 'group', web: 'group' }}
              delayMs={0}
            />
            <StatsCard
              label="Page balance"
              value={kpis.totalBalance}
              sub="Sum on this page"
              accent={theme.success}
              symbol={{ ios: 'bitcoinsign.circle.fill', android: 'toll', web: 'toll' }}
              delayMs={40}
            />
            <StatsCard
              label="Avg balance"
              value={kpis.avg}
              sub="On this page"
              accent={theme.sidebarAccent}
              symbol={{ ios: 'chart.bar.fill', android: 'bar_chart', web: 'bar_chart' }}
              delayMs={80}
            />
            <StatsCard
              label="Low (<10)"
              value={kpis.low}
              sub="On this page"
              accent={theme.warning}
              symbol={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
              delayMs={120}
            />
            <StatsCard
              label="Zero"
              value={kpis.zero}
              sub="On this page"
              accent={theme.danger}
              positive={kpis.zero > 0 ? false : undefined}
              symbol={{ ios: 'nosign', android: 'block', web: 'block' }}
              delayMs={160}
            />
          </View>

          <AdminSearchBar
            value={search}
            onChangeText={setSearchAndReset}
            placeholder="Search students…"
          />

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
            keyExtractor={(item) => item.user_id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            refreshing={loading}
            onRefresh={() => void load()}
            ListEmptyComponent={
              loading ? (
                <View style={styles.center}>
                  <ActivityIndicator />
                  <ThemedText style={styles.loadingText} themeColor="textSecondary">
                    Loading credits…
                  </ThemedText>
                </View>
              ) : (
                <View style={styles.center}>
                  <SymbolView
                    name={{ ios: 'person.slash', android: 'person_off', web: 'person_off' }}
                    size={28}
                    tintColor={theme.textSecondary}
                    style={{ opacity: 0.4 }}
                  />
                  <ThemedText themeColor="textSecondary" style={{ marginTop: 8 }}>
                    No students match your search
                  </ThemedText>
                </View>
              )
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => void openUser(item)}
                style={({ pressed }) => [
                  styles.row,
                  { borderBottomColor: theme.headerBorder },
                  pressed && { opacity: 0.75 },
                ]}>
                <View style={styles.info}>
                  <ThemedText style={styles.email}>{item.full_name || item.email}</ThemedText>
                  <ThemedText style={styles.meta} themeColor="textSecondary">
                    {item.email}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.balanceChip,
                    {
                      backgroundColor: theme.accentMuted,
                      borderColor: theme.accent,
                    },
                  ]}>
                  <ThemedText style={[styles.balance, { color: theme.accent }]}>
                    {item.balance}
                  </ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </AdminListBody>

      <Modal visible={!!selected} animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={[styles.modal, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHead, { borderBottomColor: theme.headerBorder }]}>
            <ThemedText style={styles.modalTitle}>{selected?.email}</ThemedText>
            <Pressable onPress={() => setSelected(null)}>
              <ThemedText style={{ color: theme.accent, fontWeight: '600' }}>Close</ThemedText>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <ThemedText style={styles.bigBalance}>{selected?.balance ?? 0} credits</ThemedText>
            <View style={styles.filters}>
              {KINDS.map((k) => (
                <AdminFilterChip
                  key={k.id}
                  label={k.label}
                  active={kind === k.id}
                  onPress={() => setKind(k.id)}
                />
              ))}
            </View>
            <TextInput
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: theme.headerBorder,
                  backgroundColor: theme.composerBackground,
                },
              ]}
              placeholder="Amount"
              placeholderTextColor={theme.textSecondary}
              keyboardType="numeric"
              value={amount}
              onChangeText={setAmount}
            />
            <TextInput
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: theme.headerBorder,
                  backgroundColor: theme.composerBackground,
                },
              ]}
              placeholder="Reason"
              placeholderTextColor={theme.textSecondary}
              value={reason}
              onChangeText={setReason}
            />
            <Pressable
              onPress={() => void apply()}
              disabled={busy}
              style={[styles.primary, { backgroundColor: theme.accent }, busy && { opacity: 0.6 }]}>
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <ThemedText style={styles.primaryText}>Apply</ThemedText>
              )}
            </Pressable>
            <ThemedText style={styles.section} themeColor="textSecondary">
              LEDGER
            </ThemedText>
            {ledger.map((entry) => (
              <View
                key={entry.id}
                style={[styles.ledgerRow, { borderBottomColor: theme.headerBorder }]}>
                <ThemedText style={styles.email}>
                  {entry.kind} · {entry.amount > 0 ? '+' : ''}
                  {entry.amount}
                </ThemedText>
                <ThemedText style={styles.meta} themeColor="textSecondary">
                  {entry.reason || '—'} · {entry.actor_email ?? 'system'} ·{' '}
                  {new Date(entry.created_at).toLocaleString()}
                </ThemedText>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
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
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  center: { paddingVertical: 48, alignItems: 'center' },
  loadingText: { marginTop: 8, fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  info: { flex: 1, gap: 2, minWidth: 0 },
  email: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12 },
  balanceChip: {
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  balance: { fontSize: 15, fontWeight: '700' },
  modal: { flex: 1 },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  modalBody: { padding: 20, gap: 10, paddingBottom: 48 },
  bigBalance: { fontSize: 28, fontWeight: '700', marginBottom: 8 },
  filters: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  primary: {
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  section: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, marginTop: 12 },
  ledgerRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, gap: 2 },
});
