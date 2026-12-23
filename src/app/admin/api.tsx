import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { ThemedText } from '@/components/themed-text';
import { useAdminApiRealtime } from '@/hooks/use-admin-api-realtime';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { edgeFunctionHeaders } from '@/lib/edge-fetch';
import { adminNotify } from '@/lib/admin-notify';
import { formatTokens } from '@/lib/admin-token-pricing';
import { functionsUrl, supabase } from '@/lib/supabase';

type ModelRow = {
  id: string;
  slug: string;
  display_name: string;
  kind: string;
  enabled: boolean;
  input_price_per_1k: number;
  output_price_per_1k: number;
  provider_id: string;
  provider_slug: string;
  provider_name: string;
  base_url: string | null;
  secret_name: string | null;
  provider_enabled: boolean;
};

type ProviderRow = {
  id: string;
  slug: string;
  name: string;
  base_url: string | null;
  secret_name: string | null;
  enabled: boolean;
};

type SecretStatus = { name: string; configured: boolean; updated_at: string | null };

type HealthStatus = 'idle' | 'checking' | 'healthy' | 'unreachable' | 'key_missing';

type HealthState = {
  status: HealthStatus;
  latencyMs: number | null;
  error?: string;
  checkedAt?: string;
};

type ProviderObs = {
  provider_id: string;
  slug: string;
  name: string;
  calls: number;
  errors: number;
  error_rate: number;
  prompt_tokens: number;
  completion_tokens: number;
};

type HealthPoint = {
  provider_id: string;
  ok: boolean;
  latency_ms: number | null;
  checked_at: string;
};

function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: 'neutral' | 'success' | 'danger' | 'warning' | 'accent';
}) {
  const theme = useTheme();
  const colors =
    tone === 'success'
      ? theme.badges.success
      : tone === 'danger'
        ? theme.badges.danger
        : tone === 'warning'
          ? theme.badges.warning
          : tone === 'accent'
            ? { bg: theme.accentMuted, border: theme.accent + '44', text: theme.accent }
            : {
                bg: theme.backgroundElement,
                border: theme.border,
                text: theme.textSecondary,
              };

  return (
    <View style={[pillStyles.wrap, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <ThemedText style={[pillStyles.text, { color: colors.text }]}>{label}</ThemedText>
    </View>
  );
}

const pillStyles = StyleSheet.create({
  wrap: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  text: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});

function formatSyncedAgo(ms: number | null): string {
  if (ms == null) return 'Syncing…';
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 5) return 'Synced just now';
  if (sec < 60) return `Synced ${sec}s ago`;
  const min = Math.floor(sec / 60);
  return `Synced ${min}m ago`;
}

export default function AdminApiScreen() {
  const theme = useTheme();
  const [models, setModels] = useState<ModelRow[]>([]);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [secrets, setSecrets] = useState<SecretStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [healthById, setHealthById] = useState<Record<string, HealthState>>({});
  const [expandedKeyId, setExpandedKeyId] = useState<string | null>(null);
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [savingKeyId, setSavingKeyId] = useState<string | null>(null);
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [obsBySlug, setObsBySlug] = useState<Record<string, ProviderObs>>({});
  const [healthHistory, setHealthHistory] = useState<Record<string, HealthPoint[]>>({});
  const autoProbed = useRef(false);

  const loadSecrets = useCallback(async () => {
    const { data: session } = await supabase.auth.getSession();
    const token = session.session?.access_token;
    if (!token || !functionsUrl) return;
    const res = await fetch(`${functionsUrl}/admin-secrets`, {
      headers: edgeFunctionHeaders(token),
    });
    if (!res.ok) return;
    const json = (await res.json()) as { secrets?: SecretStatus[] };
    setSecrets(json.secrets ?? []);
  }, []);

  const loadObservability = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_provider_observability' as any, {
      days_back: 7,
    });
    if (error) {
      console.warn('Observability load failed:', error.message);
      return;
    }
    const rows = (data as unknown as ProviderObs[]) ?? [];
    const map: Record<string, ProviderObs> = {};
    for (const row of rows) map[row.slug] = row;
    setObsBySlug(map);

    const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const { data: checks, error: checksError } = await supabase
      .from('provider_health_checks' as any)
      .select('provider_id, ok, latency_ms, checked_at')
      .gte('checked_at', since)
      .order('checked_at', { ascending: false })
      .limit(200);
    if (checksError) {
      console.warn('Health history load failed:', checksError.message);
      return;
    }
    const hist: Record<string, HealthPoint[]> = {};
    for (const row of (checks as unknown as HealthPoint[]) ?? []) {
      const list = hist[row.provider_id] ?? [];
      if (list.length < 12) list.push(row);
      hist[row.provider_id] = list;
    }
    // sparklines want oldest → newest
    for (const id of Object.keys(hist)) {
      hist[id] = [...(hist[id] ?? [])].reverse();
    }
    setHealthHistory(hist);
  }, []);

  const loadLists = useCallback(async (soft = false) => {
    if (!soft) setLoading(true);
    try {
      const [m, p] = await Promise.all([
        supabase.rpc('admin_list_models'),
        supabase.rpc('admin_list_providers'),
      ]);
      if (m.error) throw m.error;
      if (p.error) throw p.error;
      setModels((m.data as unknown as ModelRow[]) ?? []);
      setProviders((p.data ?? []) as ProviderRow[]);
      setSyncedAt(Date.now());
    } catch (e: unknown) {
      adminNotify('API', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      if (!soft) setLoading(false);
    }
  }, []);

  const loadAll = useCallback(
    async (soft = false) => {
      await Promise.all([loadLists(soft), loadSecrets(), loadObservability()]);
      setSyncedAt(Date.now());
    },
    [loadLists, loadSecrets, loadObservability],
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useAdminApiRealtime({
    onConfigChange: () => {
      void loadLists(true);
    },
    onObservabilityChange: () => {
      void loadObservability().then(() => setSyncedAt(Date.now()));
    },
  });

  // Secret + observability polling every 20s + refresh on focus
  useEffect(() => {
    const id = setInterval(() => {
      void Promise.all([loadSecrets(), loadObservability()]).then(() => setSyncedAt(Date.now()));
    }, 20_000);

    const onFocus = () => {
      void Promise.all([loadSecrets(), loadObservability()]).then(() => setSyncedAt(Date.now()));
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
  }, [loadSecrets, loadObservability]);

  // Keep "Synced Xs ago" fresh
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(id);
  }, []);

  const probeProvider = useCallback(async (provider: ProviderRow) => {
    setHealthById((prev) => ({
      ...prev,
      [provider.id]: { status: 'checking', latencyMs: null },
    }));
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token || !functionsUrl) throw new Error('Not signed in');
      const res = await fetch(`${functionsUrl}/admin-provider-health`, {
        method: 'POST',
        headers: edgeFunctionHeaders(token),
        body: JSON.stringify({ provider_id: provider.id }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        status?: string;
        code?: string;
        latency_ms?: number | null;
        checked_at?: string;
        error?: string | { message?: string };
      };
      if (!res.ok) {
        const msg =
          typeof json.error === 'string'
            ? json.error
            : json.error?.message ?? 'Health check failed';
        throw new Error(msg);
      }
      const code = json.code;
      const status: HealthStatus =
        json.ok && json.status === 'healthy'
          ? 'healthy'
          : code === 'key_missing'
            ? 'key_missing'
            : 'unreachable';
      setHealthById((prev) => ({
        ...prev,
        [provider.id]: {
          status,
          latencyMs: typeof json.latency_ms === 'number' ? json.latency_ms : null,
          checkedAt: json.checked_at,
          error: typeof json.error === 'string' ? json.error : undefined,
        },
      }));
      void loadObservability();
    } catch (e: unknown) {
      setHealthById((prev) => ({
        ...prev,
        [provider.id]: {
          status: 'unreachable',
          latencyMs: null,
          error: e instanceof Error ? e.message : 'Probe failed',
        },
      }));
    }
  }, [loadObservability]);

  // Staggered auto-probe after first successful load
  useEffect(() => {
    if (loading || autoProbed.current || providers.length === 0) return;
    autoProbed.current = true;
    const eligible = providers.filter((p) => {
      if (!p.enabled) return false;
      const secret = secrets.find((s) => s.name === p.secret_name);
      return !!secret?.configured;
    });
    eligible.forEach((p, i) => {
      setTimeout(() => {
        void probeProvider(p);
      }, 350 * i);
    });
  }, [loading, providers, secrets, probeProvider]);

  async function saveKey(provider: ProviderRow) {
    const secretName = provider.secret_name;
    if (!secretName) {
      adminNotify('API key', 'This provider has no secret name');
      return;
    }
    const value = (keyDrafts[provider.id] ?? '').trim();
    if (!value) {
      adminNotify('API key', 'Paste a key value first');
      return;
    }
    setSavingKeyId(provider.id);
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error('Not signed in');
      const res = await fetch(`${functionsUrl}/admin-secrets`, {
        method: 'POST',
        headers: edgeFunctionHeaders(token),
        body: JSON.stringify({ name: secretName, value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? 'Failed to save key');
      setKeyDrafts((prev) => ({ ...prev, [provider.id]: '' }));
      setExpandedKeyId(null);
      await loadSecrets();
      setSyncedAt(Date.now());
      adminNotify('API key', `${secretName} saved`);
      void probeProvider(provider);
    } catch (e: unknown) {
      adminNotify('Save key failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setSavingKeyId(null);
    }
  }

  async function toggleProvider(provider: ProviderRow, enabled: boolean) {
    setProviders((prev) =>
      prev.map((p) => (p.id === provider.id ? { ...p, enabled } : p)),
    );
    try {
      const { error } = await supabase.rpc('admin_set_provider_enabled', {
        p_provider_id: provider.id,
        p_enabled: enabled,
      });
      if (error) throw error;
      await loadLists(true);
    } catch (e: unknown) {
      adminNotify('Update failed', e instanceof Error ? e.message : 'Unknown error');
      await loadLists(true);
    }
  }

  async function toggleModel(row: ModelRow, enabled: boolean) {
    setBusyId(row.id);
    setModels((prev) => prev.map((m) => (m.id === row.id ? { ...m, enabled } : m)));
    try {
      const { error } = await supabase.rpc('admin_upsert_model', {
        p_id: row.id,
        p_enabled: enabled,
        p_slug: row.slug,
        p_display_name: row.display_name,
        p_kind: row.kind,
        p_input_price_per_1k: row.input_price_per_1k,
        p_output_price_per_1k: row.output_price_per_1k,
      });
      if (error) throw error;
      await loadLists(true);
    } catch (e: unknown) {
      adminNotify('Update failed', e instanceof Error ? e.message : 'Unknown error');
      await loadLists(true);
    } finally {
      setBusyId(null);
    }
  }

  async function savePrice(row: ModelRow, input: string, output: string) {
    setBusyId(row.id);
    try {
      const { error } = await supabase.rpc('admin_upsert_model', {
        p_id: row.id,
        p_input_price_per_1k: Number(input) || 0,
        p_output_price_per_1k: Number(output) || 0,
        p_slug: row.slug,
        p_display_name: row.display_name,
        p_kind: row.kind,
        p_enabled: row.enabled,
      });
      if (error) throw error;
      await loadLists(true);
    } catch (e: unknown) {
      adminNotify('Pricing failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setBusyId(null);
    }
  }

  const summary = useMemo(() => {
    const providersEnabled = providers.filter((p) => p.enabled).length;
    const keysConfigured = providers.filter((p) =>
      secrets.some((s) => s.name === p.secret_name && s.configured),
    ).length;
    const modelsEnabled = models.filter((m) => m.enabled).length;
    const obsRows = Object.values(obsBySlug);
    const calls7d = obsRows.reduce((s, r) => s + (r.calls ?? 0), 0);
    const errors7d = obsRows.reduce((s, r) => s + (r.errors ?? 0), 0);
    const errorRate7d = calls7d === 0 ? 0 : Math.round((errors7d / calls7d) * 1000) / 10;
    return {
      providersEnabled,
      providersTotal: providers.length,
      keysConfigured,
      keysTotal: providers.length,
      modelsEnabled,
      modelsTotal: models.length,
      calls7d,
      errors7d,
      errorRate7d,
    };
  }, [providers, secrets, models, obsBySlug]);

  const modelsByProvider = useMemo(() => {
    const map = new Map<string, ModelRow[]>();
    for (const m of models) {
      const list = map.get(m.provider_id) ?? [];
      list.push(m);
      map.set(m.provider_id, list);
    }
    return map;
  }, [models]);

  // touch tick so formatSyncedAgo re-renders
  void tick;

  return (
    <AdminPage
      title="API Management"
      subtitle="Providers, keys, live health, and model pricing"
      hideTitle
      actions={
        <AdminHeaderActions>
          <View style={styles.liveRow}>
            <View style={[styles.liveDot, { backgroundColor: theme.success }]} />
            <ThemedText style={[styles.liveLabel, { color: theme.success }]}>Live</ThemedText>
            <ThemedText style={styles.liveMeta} themeColor="textSecondary">
              {formatSyncedAgo(syncedAt)}
            </ThemedText>
          </View>
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void loadAll(true)}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
      <ScrollView contentContainerStyle={styles.body}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" />
            <ThemedText style={styles.loadingText} themeColor="textSecondary">
              Loading API config…
            </ThemedText>
          </View>
        ) : (
          <>
            <View style={styles.summaryRow}>
              <SummaryCard
                label="Providers"
                value={`${summary.providersEnabled}/${summary.providersTotal}`}
                hint="enabled"
              />
              <SummaryCard
                label="Keys"
                value={`${summary.keysConfigured}/${summary.keysTotal}`}
                hint="configured"
              />
              <SummaryCard
                label="Models"
                value={`${summary.modelsEnabled}/${summary.modelsTotal}`}
                hint="enabled"
              />
              <SummaryCard
                label="7d errors"
                value={`${summary.errorRate7d}%`}
                hint={`${summary.errors7d}/${summary.calls7d} calls`}
              />
            </View>

            <ThemedText style={styles.section} themeColor="textSecondary">
              PROVIDERS
            </ThemedText>

            {providers.map((p) => {
              const secret = secrets.find((s) => s.name === p.secret_name);
              const health = healthById[p.id] ?? { status: 'idle' as const, latencyMs: null };
              const keyOpen = expandedKeyId === p.id;
              return (
                <View
                  key={p.id}
                  style={[
                    styles.card,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      ...Platform.select({ web: { boxShadow: theme.cardShadow } }),
                    },
                  ]}>
                  <View style={styles.cardHead}>
                    <View style={{ flex: 1, gap: 6 }}>
                      <ThemedText style={styles.cardTitle}>{p.name}</ThemedText>
                      <ThemedText style={styles.meta} themeColor="textSecondary" numberOfLines={1}>
                        {p.base_url || '—'}
                      </ThemedText>
                      <View style={styles.pillRow}>
                        <StatusPill
                          label={p.enabled ? 'Enabled' : 'Disabled'}
                          tone={p.enabled ? 'success' : 'neutral'}
                        />
                        <StatusPill
                          label={secret?.configured ? 'Key set' : 'Key missing'}
                          tone={secret?.configured ? 'accent' : 'danger'}
                        />
                        {health.status === 'checking' ? (
                          <StatusPill label="Checking…" tone="warning" />
                        ) : health.status === 'healthy' ? (
                          <StatusPill
                            label={
                              health.latencyMs != null
                                ? `Healthy · ${health.latencyMs}ms`
                                : 'Healthy'
                            }
                            tone="success"
                          />
                        ) : health.status === 'key_missing' ? (
                          <StatusPill label="Needs key" tone="danger" />
                        ) : health.status === 'unreachable' ? (
                          <StatusPill
                            label={
                              health.latencyMs != null
                                ? `Unreachable · ${health.latencyMs}ms`
                                : 'Unreachable'
                            }
                            tone="danger"
                          />
                        ) : null}
                      </View>
                      {health.error && health.status === 'unreachable' ? (
                        <ThemedText style={styles.errorHint} themeColor="textSecondary" numberOfLines={2}>
                          {health.error}
                        </ThemedText>
                      ) : null}
                    </View>

                    <View style={styles.cardActions}>
                      <Pressable
                        onPress={() => void probeProvider(p)}
                        disabled={health.status === 'checking'}
                        style={({ pressed }) => [
                          styles.ghostBtn,
                          {
                            borderColor: theme.border,
                            backgroundColor: theme.backgroundElement,
                          },
                          (pressed || health.status === 'checking') && { opacity: 0.65 },
                        ]}>
                        {health.status === 'checking' ? (
                          <ActivityIndicator size="small" />
                        ) : (
                          <ThemedText style={[styles.ghostBtnText, { color: theme.text }]}>
                            Test
                          </ThemedText>
                        )}
                      </Pressable>
                      <Switch
                        value={p.enabled}
                        onValueChange={(v) => void toggleProvider(p, v)}
                        trackColor={{ true: theme.accent }}
                      />
                    </View>
                  </View>

                  <ProviderObsRow
                    obs={obsBySlug[p.slug]}
                    points={healthHistory[p.id] ?? []}
                  />

                  <View style={[styles.keyBar, { borderTopColor: theme.border }]}>
                    <ThemedText style={styles.keyMeta} themeColor="textSecondary">
                      {p.secret_name || 'no secret'}
                      {secret?.updated_at
                        ? ` · updated ${new Date(secret.updated_at).toLocaleDateString()}`
                        : ''}
                    </ThemedText>
                    <Pressable
                      onPress={() =>
                        setExpandedKeyId((cur) => (cur === p.id ? null : p.id))
                      }
                      style={({ pressed }) => [pressed && { opacity: 0.7 }]}>
                      <ThemedText style={{ color: theme.accent, fontWeight: '600', fontSize: 12 }}>
                        {keyOpen ? 'Cancel' : 'Rotate key'}
                      </ThemedText>
                    </Pressable>
                  </View>

                  {keyOpen ? (
                    <View style={styles.keyForm}>
                      <TextInput
                        style={[
                          styles.input,
                          {
                            color: theme.text,
                            borderColor: theme.border,
                            backgroundColor: theme.backgroundElement,
                          },
                        ]}
                        placeholder="Paste key (never shown again)"
                        placeholderTextColor={theme.textSecondary}
                        value={keyDrafts[p.id] ?? ''}
                        onChangeText={(t) =>
                          setKeyDrafts((prev) => ({ ...prev, [p.id]: t }))
                        }
                        autoCapitalize="none"
                        secureTextEntry
                      />
                      <Pressable
                        onPress={() => void saveKey(p)}
                        disabled={savingKeyId === p.id}
                        style={[
                          styles.primary,
                          { backgroundColor: theme.accent },
                          savingKeyId === p.id && { opacity: 0.6 },
                        ]}>
                        {savingKeyId === p.id ? (
                          <ActivityIndicator color="#fff" />
                        ) : (
                          <ThemedText style={styles.primaryText}>Save key</ThemedText>
                        )}
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}

            <ThemedText style={styles.section} themeColor="textSecondary">
              MODELS
            </ThemedText>

            {providers.map((p) => {
              const rows = modelsByProvider.get(p.id) ?? [];
              if (rows.length === 0) return null;
              return (
                <View key={`models-${p.id}`} style={styles.modelGroup}>
                  <ThemedText style={styles.groupTitle}>{p.name}</ThemedText>
                  {rows.map((row) => (
                    <ModelEditor
                      key={row.id}
                      row={row}
                      busy={busyId === row.id}
                      onToggle={(v) => void toggleModel(row, v)}
                      onSavePrice={(input, output) => void savePrice(row, input, output)}
                    />
                  ))}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
      </AdminListBody>
    </AdminPage>
  );
}

function LatencySparkline({ points }: { points: HealthPoint[] }) {
  const theme = useTheme();
  if (points.length === 0) {
    return (
      <ThemedText style={styles.sparkEmpty} themeColor="textSecondary">
        No health samples yet
      </ThemedText>
    );
  }
  const max = Math.max(...points.map((p) => p.latency_ms ?? 0), 1);
  return (
    <View style={styles.sparkRow}>
      {points.map((p, i) => {
        const h = Math.max(4, Math.round(((p.latency_ms ?? 0) / max) * 28));
        return (
          <View
            key={`${p.checked_at}-${i}`}
            style={[
              styles.sparkBar,
              {
                height: h,
                backgroundColor: p.ok ? theme.success : theme.danger,
                opacity: p.ok ? 0.85 : 0.7,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function ProviderObsRow({
  obs,
  points,
}: {
  obs?: ProviderObs;
  points: HealthPoint[];
}) {
  const theme = useTheme();
  const calls = obs?.calls ?? 0;
  const errors = obs?.errors ?? 0;
  const rate = obs?.error_rate ?? 0;
  const tokens = (obs?.prompt_tokens ?? 0) + (obs?.completion_tokens ?? 0);
  const lastLatency =
    points.length > 0 ? points[points.length - 1]?.latency_ms ?? null : null;

  return (
    <View style={[styles.obsBlock, { borderTopColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText style={styles.obsTitle} themeColor="textSecondary">
        OBSERVABILITY · 7D
      </ThemedText>
      <View style={styles.obsMetrics}>
        <View style={styles.obsMetric}>
          <ThemedText style={styles.obsValue}>{calls.toLocaleString()}</ThemedText>
          <ThemedText style={styles.obsHint} themeColor="textSecondary">
            Calls
          </ThemedText>
        </View>
        <View style={styles.obsMetric}>
          <ThemedText style={[styles.obsValue, { color: errors > 0 ? theme.danger : theme.text }]}>
            {errors.toLocaleString()}
          </ThemedText>
          <ThemedText style={styles.obsHint} themeColor="textSecondary">
            Errors
          </ThemedText>
        </View>
        <View style={styles.obsMetric}>
          <ThemedText style={[styles.obsValue, { color: rate > 0 ? theme.danger : theme.success }]}>
            {rate}%
          </ThemedText>
          <ThemedText style={styles.obsHint} themeColor="textSecondary">
            Error rate
          </ThemedText>
        </View>
        <View style={styles.obsMetric}>
          <ThemedText style={styles.obsValue}>{formatTokens(tokens)}</ThemedText>
          <ThemedText style={styles.obsHint} themeColor="textSecondary">
            Tokens
          </ThemedText>
        </View>
      </View>
      <View style={styles.sparkHead}>
        <ThemedText style={styles.obsHint} themeColor="textSecondary">
          Health latency
          {lastLatency != null ? ` · last ${lastLatency}ms` : ''}
        </ThemedText>
      </View>
      <LatencySparkline points={points} />
    </View>
  );
}

function SummaryCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.summaryCard,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          ...Platform.select({ web: { boxShadow: theme.cardShadow } }),
        },
      ]}>
      <ThemedText style={styles.summaryLabel} themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText style={styles.summaryValue}>{value}</ThemedText>
      <ThemedText style={styles.summaryHint} themeColor="textSecondary">
        {hint}
      </ThemedText>
    </View>
  );
}

function ModelEditor({
  row,
  busy,
  onToggle,
  onSavePrice,
}: {
  row: ModelRow;
  busy: boolean;
  onToggle: (v: boolean) => void;
  onSavePrice: (input: string, output: string) => void;
}) {
  const theme = useTheme();
  const [input, setInput] = useState(String(row.input_price_per_1k));
  const [output, setOutput] = useState(String(row.output_price_per_1k));

  useEffect(() => {
    setInput(String(row.input_price_per_1k));
    setOutput(String(row.output_price_per_1k));
  }, [row.input_price_per_1k, row.output_price_per_1k]);

  return (
    <View
      style={[
        styles.card,
        {
          borderColor: theme.border,
          backgroundColor: theme.surface,
          ...Platform.select({ web: { boxShadow: theme.cardShadow } }),
        },
      ]}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1, gap: 4 }}>
          <ThemedText style={styles.cardTitle}>{row.display_name}</ThemedText>
          <View style={styles.pillRow}>
            <StatusPill label={row.kind} tone="neutral" />
            <ThemedText style={styles.meta} themeColor="textSecondary">
              {row.slug}
            </ThemedText>
          </View>
        </View>
        {busy ? (
          <ActivityIndicator />
        ) : (
          <Switch value={row.enabled} onValueChange={onToggle} trackColor={{ true: theme.accent }} />
        )}
      </View>
      <View style={styles.priceRow}>
        <View style={styles.priceField}>
          <ThemedText style={styles.priceLabel} themeColor="textSecondary">
            $/1k in
          </ThemedText>
          <TextInput
            style={[
              styles.priceInput,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
            ]}
            value={input}
            onChangeText={setInput}
            keyboardType="decimal-pad"
          />
        </View>
        <View style={styles.priceField}>
          <ThemedText style={styles.priceLabel} themeColor="textSecondary">
            $/1k out
          </ThemedText>
          <TextInput
            style={[
              styles.priceInput,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
            ]}
            value={output}
            onChangeText={setOutput}
            keyboardType="decimal-pad"
          />
        </View>
        <Pressable
          onPress={() => onSavePrice(input, output)}
          style={({ pressed }) => [
            styles.savePriceBtn,
            { borderColor: theme.accent + '55', backgroundColor: theme.accentMuted },
            pressed && { opacity: 0.7 },
          ]}>
          <ThemedText style={{ color: theme.accent, fontWeight: '700', fontSize: 12 }}>
            Save
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 56,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    gap: 10,
    ...Platform.select({ web: { paddingHorizontal: 28 } }),
  },
  center: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: { fontSize: 13 },
  summaryRow: {
    flexDirection: Platform.OS === 'web' ? 'row' : 'column',
    flexWrap: 'wrap',
    gap: 10,
  },
  summaryCard: {
    flexGrow: 1,
    flexBasis: Platform.OS === 'web' ? 140 : '100%',
    minWidth: Platform.OS === 'web' ? 140 : undefined,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  summaryHint: { fontSize: 11 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveLabel: { fontSize: 12, fontWeight: '700' },
  liveMeta: { fontSize: 11 },
  section: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginTop: 14,
    marginBottom: 2,
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardTitle: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  meta: { fontSize: 12 },
  errorHint: { fontSize: 11 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  cardActions: { alignItems: 'flex-end', gap: 10 },
  ghostBtn: {
    minWidth: 64,
    height: 32,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  ghostBtnText: { fontSize: 12, fontWeight: '700' },
  keyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  keyMeta: { fontSize: 11, flex: 1 },
  keyForm: { gap: 8 },
  obsBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  obsTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  obsMetrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  obsMetric: {
    minWidth: 64,
    gap: 2,
  },
  obsValue: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  obsHint: {
    fontSize: 10,
    fontWeight: '600',
  },
  sparkHead: {
    marginTop: 2,
  },
  sparkRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 32,
  },
  sparkBar: {
    width: 8,
    borderRadius: 2,
  },
  sparkEmpty: {
    fontSize: 11,
    paddingVertical: 6,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  primary: {
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  modelGroup: { gap: 8, marginBottom: 4 },
  groupTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  priceField: { flex: 1, gap: 4 },
  priceLabel: { fontSize: 10, fontWeight: '600', letterSpacing: 0.4 },
  priceInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 13,
  },
  savePriceBtn: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
});
