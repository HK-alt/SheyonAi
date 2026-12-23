import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { StatsCard } from '@/components/admin/stats-card';
import {
  AdminDoughnutChart,
  AdminHBarChart,
  ChartCard,
  CHART_COLORS,
  type DoughnutDataset,
} from '@/components/admin/charts';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { useAdminUsageRealtime } from '@/hooks/use-admin-usage-realtime';
import { downloadCsv } from '@/lib/admin-csv';
import {
  estimateCostUsd,
  formatTokens,
  formatUsd,
  isImageModel,
} from '@/lib/admin-token-pricing';
import { supabase } from '@/lib/supabase';

// ── Types ─────────────────────────────────────────────────────────────────

type ModelRow = {
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  calls: number;
  errors?: number;
  is_image?: boolean;
};

type UserRow = {
  email: string;
  prompt_tokens: number;
  completion_tokens: number;
  calls: number;
  image_calls?: number;
};

type KindRow = {
  kind: string;
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
};

type UsageSummary = {
  total_prompt_tokens: number;
  total_completion_tokens: number;
  image_calls: number;
  image_errors: number;
  by_model: ModelRow[];
  top_users: UserRow[];
  by_kind: KindRow[];
};

const RANGES = [7, 14, 30, 90] as const;
type Range = (typeof RANGES)[number];

function formatSyncedAgo(ts: number | null): string {
  if (!ts) return '—';
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 5) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}

// ── Data loading ──────────────────────────────────────────────────────────

async function loadUsage(daysBack: Range): Promise<UsageSummary> {
  const { data, error } = await supabase.rpc('admin_usage_summary', {
    days_back: daysBack,
  });
  if (error) throw error;
  const raw = data as unknown as Partial<UsageSummary> & {
    by_model?: ModelRow[];
    top_users?: UserRow[];
    by_kind?: KindRow[];
  };
  const byModel = raw.by_model ?? [];
  const byKind = raw.by_kind ?? [];
  const imageFromKind = byKind.find((k) => k.kind === 'image')?.calls ?? 0;
  const imageFromModels = byModel
    .filter((m) => m.is_image || isImageModel(m.model))
    .reduce((s, m) => s + m.calls, 0);

  return {
    total_prompt_tokens: raw.total_prompt_tokens ?? 0,
    total_completion_tokens: raw.total_completion_tokens ?? 0,
    image_calls: raw.image_calls ?? Math.max(imageFromKind, imageFromModels),
    image_errors: raw.image_errors ?? 0,
    by_model: byModel,
    top_users: raw.top_users ?? [],
    by_kind: byKind,
  };
}

// ── Sub-components ────────────────────────────────────────────────────────

function RangeSelector({
  range,
  onChange,
}: {
  range: Range;
  onChange: (r: Range) => void;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        rsStyles.wrap,
        { backgroundColor: theme.backgroundElement, borderColor: theme.composerBorder },
      ]}>
      {RANGES.map((r) => (
        <Pressable
          key={r}
          onPress={() => onChange(r)}
          style={[
            rsStyles.seg,
            r === range && {
              backgroundColor: theme.composerBackground,
              ...Platform.select({ web: { boxShadow: theme.cardShadow } }),
            },
          ]}>
          <ThemedText
            style={[
              rsStyles.label,
              { color: r === range ? theme.text : theme.textSecondary },
              r === range && rsStyles.labelActive,
            ]}>
            {r}d
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

const rsStyles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 2,
    gap: 2,
  },
  seg: {
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  label: { fontSize: 12, fontWeight: '500' },
  labelActive: { fontWeight: '700' },
});

// ── Main screen ───────────────────────────────────────────────────────────

export default function AdminUsageScreen() {
  const theme = useTheme();
  const [range, setRange] = useState<Range>(30);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const load = useCallback(async (r: Range, soft = false) => {
    if (!soft) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await loadUsage(r);
      setSummary(data);
      setSyncedAt(Date.now());
      setError(null);
    } catch (e: unknown) {
      if (!soft) {
        setError(e instanceof Error ? e.message : 'Failed to load usage data');
      }
    } finally {
      if (!soft) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(range, false);
  }, [load, range]);

  useAdminUsageRealtime(() => {
    void load(range, true);
  });

  // Focus + light poll as backup
  useEffect(() => {
    const id = setInterval(() => {
      void load(range, true);
    }, 30_000);

    const onFocus = () => {
      void load(range, true);
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('focus', onFocus);
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') onFocus();
    });

    return () => {
      clearInterval(id);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocus);
      }
      sub.remove();
    };
  }, [load, range]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(id);
  }, []);
  void tick;

  const totalCalls = summary?.by_model.reduce((s, r) => s + r.calls, 0) ?? 0;
  const imageModels = (summary?.by_model ?? []).filter(
    (m) => m.is_image || isImageModel(m.model),
  );
  const chatModels = (summary?.by_model ?? []).filter(
    (m) => !(m.is_image || isImageModel(m.model)),
  );

  const totalCost =
    summary?.by_model.reduce(
      (acc, row) =>
        acc + estimateCostUsd(row.model, row.prompt_tokens, row.completion_tokens, row.calls),
      0,
    ) ?? 0;
  const imageCost = imageModels.reduce(
    (acc, row) =>
      acc + estimateCostUsd(row.model, row.prompt_tokens, row.completion_tokens, row.calls),
    0,
  );

  const modelDoughnut: DoughnutDataset[] = chatModels.map((row, i) => ({
    label: row.model.replace('deepseek-', ''),
    value: row.prompt_tokens + row.completion_tokens,
    color: CHART_COLORS[i % CHART_COLORS.length]!,
  }));

  const imageDoughnut: DoughnutDataset[] = imageModels.map((row, i) => ({
    label: row.model.replace(/^gpt-/, ''),
    value: row.calls,
    color: CHART_COLORS[(i + 2) % CHART_COLORS.length]!,
  }));

  const hbarLabels = (summary?.top_users ?? []).map((u) => {
    const [local] = u.email.split('@');
    return local ?? u.email;
  });
  const hbarDatasets = [
    {
      label: 'Total tokens',
      data: (summary?.top_users ?? []).map((u) => u.prompt_tokens + u.completion_tokens),
      color: theme.accent,
    },
  ];

  const costRows = (summary?.by_model ?? []).map((row) => ({
    model: row.model,
    prompt_tokens: row.prompt_tokens,
    completion_tokens: row.completion_tokens,
    calls: row.calls,
    errors: row.errors ?? 0,
    is_image: !!(row.is_image || isImageModel(row.model)),
    est_usd: estimateCostUsd(row.model, row.prompt_tokens, row.completion_tokens, row.calls),
  }));

  async function handleExport() {
    if (!summary) return;
    await downloadCsv(
      `sheyon-usage-${range}d`,
      costRows.map((r) => ({
        model: r.model,
        kind: r.is_image ? 'image' : 'chat',
        prompt_tokens: r.prompt_tokens,
        completion_tokens: r.completion_tokens,
        calls: r.calls,
        errors: r.errors,
        est_usd: r.est_usd.toFixed(4),
      })),
    );
  }

  const isWide = Platform.OS === 'web';
  const hasAny =
    (summary?.by_model.length ?? 0) > 0 ||
    (summary?.by_kind.length ?? 0) > 0 ||
    (summary?.image_calls ?? 0) > 0;

  return (
    <AdminPage
      title="AI Usage & Token Tracking"
      subtitle={`Track tokens, image generations and API usage · last ${range} days`}
      actions={
        <AdminHeaderActions>
          <View style={headerStyles.liveWrap}>
            <View style={[headerStyles.liveDot, { backgroundColor: theme.success }]} />
            <ThemedText style={[headerStyles.liveText, { color: theme.success }]}>Live</ThemedText>
            <ThemedText style={headerStyles.synced} themeColor="textSecondary">
              {formatSyncedAgo(syncedAt)}
            </ThemedText>
          </View>
          <RangeSelector range={range} onChange={setRange} />
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load(range, true)}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
          <AdminHeaderAction
            label="Export CSV"
            onPress={() => void handleExport()}
            symbol={{ ios: 'arrow.down.circle', android: 'download', web: 'download' }}
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { maxWidth: 1100, alignSelf: 'center', width: '100%' },
        ]}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <ThemedText themeColor="textSecondary">{error}</ThemedText>
          </View>
        ) : summary ? (
          <>
            <View style={[styles.kpiRow, isWide && styles.kpiRowWide]}>
              <StatsCard
                symbol={{ ios: 'text.bubble', android: 'chat', web: 'chat' }}
                label="Prompt tokens"
                value={formatTokens(summary.total_prompt_tokens)}
              />
              <StatsCard
                symbol={{
                  ios: 'bubble.left.fill',
                  android: 'mark_chat_read',
                  web: 'mark_chat_read',
                }}
                label="Completion tokens"
                value={formatTokens(summary.total_completion_tokens)}
              />
              <StatsCard
                symbol={{
                  ios: 'photo.on.rectangle',
                  android: 'image',
                  web: 'image',
                }}
                label="Image gens"
                value={summary.image_calls}
                sub={
                  summary.image_errors > 0
                    ? `${summary.image_errors} failed · ${formatUsd(imageCost)}`
                    : formatUsd(imageCost)
                }
              />
              <StatsCard
                symbol={{
                  ios: 'dollarsign.circle',
                  android: 'attach_money',
                  web: 'attach_money',
                }}
                label="Est. cost"
                value={formatUsd(totalCost)}
                sub={`${totalCalls} calls`}
              />
            </View>

            {summary.by_kind.length > 0 && (
              <ChartCard title="Usage by kind" subtitle="Chat, image, embedding, search">
                <AdminDoughnutChart
                  segments={summary.by_kind.map((row, i) => ({
                    label: row.kind,
                    value: row.calls,
                    color: CHART_COLORS[i % CHART_COLORS.length]!,
                  }))}
                  height={220}
                  showLegend
                />
              </ChartCard>
            )}

            {(modelDoughnut.length > 0 || imageDoughnut.length > 0 || hbarLabels.length > 0) && (
              <View style={[styles.chartRow, isWide && styles.chartRowWide]}>
                {modelDoughnut.length > 0 && (
                  <View style={styles.chartCell}>
                    <ChartCard
                      title="Token share by model"
                      subtitle={`${chatModels.length} chat model${chatModels.length !== 1 ? 's' : ''}`}>
                      <AdminDoughnutChart
                        segments={modelDoughnut}
                        height={260}
                        showLegend
                        centerLabel={formatTokens(
                          summary.total_prompt_tokens + summary.total_completion_tokens,
                        )}
                      />
                    </ChartCard>
                  </View>
                )}

                {imageDoughnut.length > 0 && (
                  <View style={styles.chartCell}>
                    <ChartCard
                      title="Image generations"
                      subtitle={`${summary.image_calls} gens · ${formatUsd(imageCost)}`}>
                      <AdminDoughnutChart
                        segments={imageDoughnut}
                        height={260}
                        showLegend
                        centerLabel={String(summary.image_calls)}
                      />
                    </ChartCard>
                  </View>
                )}

                {hbarLabels.length > 0 && (
                  <View style={styles.chartCell}>
                    <ChartCard
                      title="Top users by token usage"
                      subtitle="Prompt + completion tokens">
                      <AdminHBarChart
                        labels={hbarLabels}
                        datasets={hbarDatasets}
                        height={Math.max(200, hbarLabels.length * 34 + 40)}
                        yUnit="tokens"
                      />
                    </ChartCard>
                  </View>
                )}
              </View>
            )}

            {costRows.length > 0 && (
              <ChartCard title="Cost breakdown by model">
                <View style={[tableStyles.table, { borderColor: theme.headerBorder }]}>
                  <View
                    style={[
                      tableStyles.headerRow,
                      {
                        borderBottomColor: theme.headerBorder,
                        backgroundColor: theme.backgroundElement,
                      },
                    ]}>
                    <ThemedText style={[tableStyles.th, { flex: 2 }]} themeColor="textSecondary">
                      Model
                    </ThemedText>
                    <ThemedText style={tableStyles.th} themeColor="textSecondary">
                      Kind
                    </ThemedText>
                    <ThemedText style={tableStyles.th} themeColor="textSecondary">
                      Prompt
                    </ThemedText>
                    <ThemedText style={tableStyles.th} themeColor="textSecondary">
                      Completion
                    </ThemedText>
                    <ThemedText style={tableStyles.th} themeColor="textSecondary">
                      Calls
                    </ThemedText>
                    <ThemedText style={tableStyles.th} themeColor="textSecondary">
                      Est. Cost
                    </ThemedText>
                  </View>
                  {costRows.map((row) => (
                    <View
                      key={row.model}
                      style={[tableStyles.row, { borderBottomColor: theme.headerBorder }]}>
                      <ThemedText style={[tableStyles.td, tableStyles.modelCell, { flex: 2 }]}>
                        {row.model}
                      </ThemedText>
                      <ThemedText style={tableStyles.td}>
                        {row.is_image ? 'image' : 'chat'}
                      </ThemedText>
                      <ThemedText style={tableStyles.td}>
                        {row.is_image ? '—' : formatTokens(row.prompt_tokens)}
                      </ThemedText>
                      <ThemedText style={tableStyles.td}>
                        {row.is_image ? '—' : formatTokens(row.completion_tokens)}
                      </ThemedText>
                      <ThemedText style={tableStyles.td}>
                        {row.calls}
                        {row.errors > 0 ? ` (${row.errors} err)` : ''}
                      </ThemedText>
                      <ThemedText style={[tableStyles.td, { fontWeight: '600' }]}>
                        {formatUsd(row.est_usd)}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              </ChartCard>
            )}

            {!hasAny && (
              <View style={styles.center}>
                <ThemedText themeColor="textSecondary">
                  No usage data for this period.
                </ThemedText>
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
      </AdminListBody>
    </AdminPage>
  );
}

const headerStyles = StyleSheet.create({
  liveWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 4,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  liveText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  synced: {
    fontSize: 11,
  },
});

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 48,
    gap: 14,
  },
  kpiRow: {
    flexDirection: 'column',
    gap: 10,
  },
  kpiRowWide: {
    flexDirection: 'row',
  },
  chartRow: {
    flexDirection: 'column',
    gap: 12,
  },
  chartRowWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  chartCell: {
    flex: 1,
    minWidth: Platform.OS === 'web' ? 280 : 0,
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
  },
});

const tableStyles = StyleSheet.create({
  table: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  th: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  td: {
    flex: 1,
    fontSize: 13,
  },
  modelCell: {
    fontFamily: Platform.OS === 'web' ? 'monospace' : undefined,
  },
});
