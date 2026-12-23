import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { format } from 'date-fns';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { StatsCard } from '@/components/admin/stats-card';
import { AdminBarChart, ChartCard } from '@/components/admin/charts';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { downloadCsv } from '@/lib/admin-csv';
import { adminNotify, formatCents } from '@/lib/admin-notify';
import { estimateCostUsd } from '@/lib/admin-token-pricing';
import { supabase } from '@/lib/supabase';

type Expense = {
  id: string;
  amount_cents: number;
  currency: string;
  category: string;
  vendor: string | null;
  note: string | null;
  incurred_on: string;
};

type RevenueSummary = {
  sales_cents: number;
  refunds_cents: number;
  failed_count: number;
  expenses_cents: number;
  net_cents: number;
  credits_outstanding: number;
  active_subscriptions: number;
  by_day: { day: string; sales_cents: number; expense_cents: number }[];
};

const RANGES = [7, 14, 30, 90] as const;

export default function AdminRevenueScreen() {
  const theme = useTheme();
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [summary, setSummary] = useState<RevenueSummary | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [aiCost, setAiCost] = useState(0);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('infra');
  const [vendor, setVendor] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (days: number) => {
    setLoading(true);
    try {
      const [rev, exp, usage] = await Promise.all([
        supabase.rpc('admin_revenue_summary', { p_days_back: days }),
        supabase.rpc('admin_list_expenses', { p_limit: 80, p_days_back: days }),
        supabase.rpc('admin_usage_summary', { days_back: days }),
      ]);
      if (rev.error) throw rev.error;
      setSummary(rev.data as unknown as RevenueSummary);
      setExpenses((exp.data ?? []) as Expense[]);
      const byModel =
        ((usage.data as {
          by_model?: {
            model: string;
            prompt_tokens: number;
            completion_tokens: number;
            calls?: number;
          }[];
        }) ?? {}).by_model ?? [];
      setAiCost(
        byModel.reduce(
          (acc, row) =>
            acc +
            estimateCostUsd(row.model, row.prompt_tokens, row.completion_tokens, row.calls ?? 0),
          0,
        ),
      );
    } catch (e: unknown) {
      adminNotify('Revenue', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(range);
  }, [load, range]);

  async function addExpense() {
    const dollars = Number(amount);
    if (!Number.isFinite(dollars) || dollars <= 0) {
      adminNotify('Expense', 'Enter a positive amount in dollars');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc('admin_upsert_expense', {
        p_amount_cents: Math.round(dollars * 100),
        p_category: category.trim() || 'other',
        p_vendor: vendor.trim() || null,
        p_note: note.trim() || null,
      });
      if (error) throw error;
      setAmount('');
      setVendor('');
      setNote('');
      await load(range);
    } catch (e: unknown) {
      adminNotify('Save failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setSaving(false);
    }
  }

  const netAfterAi = (summary?.net_cents ?? 0) - Math.round(aiCost * 100);
  const labels = (summary?.by_day ?? []).map((d) => {
    try {
      return format(new Date(d.day), 'MMM d');
    } catch {
      return d.day;
    }
  });

  return (
    <AdminPage
      title="Revenue & Profit"
      subtitle="Sales, expenses, margins and net profit"
      actions={
        <AdminHeaderActions>
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load(range)}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
          <AdminHeaderAction
            label="Export CSV"
            onPress={() =>
              void downloadCsv(
                `sheyon-revenue-${range}d`,
                (summary?.by_day ?? []).map((d) => ({
                  day: d.day,
                  sales: (d.sales_cents / 100).toFixed(2),
                  expenses: (d.expense_cents / 100).toFixed(2),
                })),
              )
            }
            symbol={{ ios: 'arrow.down.circle', android: 'download', web: 'download' }}
          />
          <View style={styles.ranges}>
            {RANGES.map((r) => (
              <Pressable
                key={r}
                onPress={() => setRange(r)}
                style={[
                  styles.chip,
                  {
                    borderColor: range === r ? theme.accent : theme.headerBorder,
                    backgroundColor: range === r ? theme.accentMuted : theme.composerBackground,
                  },
                ]}>
                <ThemedText style={styles.chipText}>{r}d</ThemedText>
              </Pressable>
            ))}
          </View>
        </AdminHeaderActions>
      }>
      <AdminListBody>
      <ScrollView contentContainerStyle={styles.content}>
        {loading || !summary ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : (
          <>
            <View style={[styles.kpi, Platform.OS === 'web' && styles.kpiWide]}>
              <StatsCard
                symbol={{ ios: 'creditcard.fill', android: 'payments', web: 'payments' }}
                label="Sales"
                value={formatCents(summary.sales_cents)}
                sub={`${summary.active_subscriptions} active subs`}
              />
              <StatsCard
                symbol={{ ios: 'arrow.uturn.left', android: 'undo', web: 'undo' }}
                label="Refunds"
                value={formatCents(summary.refunds_cents)}
                sub={`${summary.failed_count} failed`}
              />
              <StatsCard
                symbol={{ ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' }}
                label="Expenses"
                value={formatCents(summary.expenses_cents)}
              />
              <StatsCard
                symbol={{ ios: 'chart.line.uptrend.xyaxis', android: 'trending_up', web: 'trending_up' }}
                label="Net profit"
                value={formatCents(netAfterAi)}
                sub={`AI cost ${formatCents(Math.round(aiCost * 100))}`}
                positive={netAfterAi >= 0}
              />
            </View>
            <ChartCard title="Sales vs expenses" subtitle={`Last ${range} days`}>
              <AdminBarChart
                labels={labels}
                datasets={[
                  { label: 'Sales', data: summary.by_day.map((d) => d.sales_cents / 100), color: theme.accent },
                  { label: 'Expenses', data: summary.by_day.map((d) => d.expense_cents / 100), color: '#B45309' },
                ]}
                height={240}
              />
            </ChartCard>
            <ThemedText style={styles.section} themeColor="textSecondary">
              RECORD EXPENSE
            </ThemedText>
            <TextInput
              style={[styles.input, { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}
              placeholder="Amount (USD)"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
            <TextInput
              style={[styles.input, { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}
              placeholder="Category (infra, api, payroll…)"
              placeholderTextColor={theme.textSecondary}
              value={category}
              onChangeText={setCategory}
            />
            <TextInput
              style={[styles.input, { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}
              placeholder="Vendor"
              placeholderTextColor={theme.textSecondary}
              value={vendor}
              onChangeText={setVendor}
            />
            <TextInput
              style={[styles.input, { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}
              placeholder="Note"
              placeholderTextColor={theme.textSecondary}
              value={note}
              onChangeText={setNote}
            />
            <Pressable
              onPress={() => void addExpense()}
              disabled={saving}
              style={[styles.primary, { backgroundColor: theme.accent }, saving && { opacity: 0.6 }]}>
              {saving ? <ActivityIndicator color="#fff" /> : (
                <ThemedText style={styles.primaryText}>Add expense</ThemedText>
              )}
            </Pressable>
            <ThemedText style={styles.section} themeColor="textSecondary">
              RECENT EXPENSES
            </ThemedText>
            {expenses.map((e) => (
              <View key={e.id} style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
                <View style={{ flex: 1 }}>
                  <ThemedText style={styles.email}>
                    {formatCents(e.amount_cents, e.currency)} · {e.category}
                  </ThemedText>
                  <ThemedText style={styles.meta} themeColor="textSecondary">
                    {e.vendor || '—'} · {e.note || ''} · {e.incurred_on}
                  </ThemedText>
                </View>
                <Pressable
                  onPress={async () => {
                    await supabase.rpc('admin_delete_expense', { p_id: e.id });
                    await load(range);
                  }}>
                  <ThemedText style={{ color: theme.danger, fontWeight: '600', fontSize: 12 }}>
                    Delete
                  </ThemedText>
                </Pressable>
              </View>
            ))}
          </>
        )}
      </ScrollView>
      </AdminListBody>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    gap: 10,
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 48,
  },
  ranges: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  kpi: { flexDirection: 'column', gap: 10 },
  kpiWide: { flexDirection: 'row' },
  center: { paddingVertical: 48, alignItems: 'center' },
  section: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, marginTop: 8 },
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  email: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12 },
});
