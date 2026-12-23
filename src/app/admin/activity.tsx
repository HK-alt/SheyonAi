import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';

import { AdminFilterChip } from '@/components/admin/admin-filter-chip';
import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { AdminSearchBar } from '@/components/admin/admin-search-bar';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { supabase } from '@/lib/supabase';

type ActivityRow = {
  event_type: string;
  label: string;
  detail: string;
  actor_email: string | null;
  occurred_at: string;
  total_count: number;
};

const KINDS = [
  { id: 'all', label: 'All' },
  { id: 'audit', label: 'Admin' },
  { id: 'user', label: 'User actions' },
  { id: 'ai', label: 'AI requests' },
] as const;

const PAGE = 40;

export default function AdminActivityScreen() {
  const theme = useTheme();
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('all');
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);

  const load = useCallback(
    async (nextOffset: number, append: boolean) => {
      setLoading(true);
      try {
        const { data, error } = await supabase.rpc('admin_list_activity', {
          p_limit: PAGE,
          p_offset: nextOffset,
          p_kind: kind,
          p_search: search.trim() || null,
        });
        if (error) throw error;
        const list = (data ?? []) as ActivityRow[];
        setTotal(list[0]?.total_count ?? 0);
        setRows((prev) => (append ? [...prev, ...list] : list));
        setOffset(nextOffset);
      } catch (e) {
        console.error('Activity load error:', e);
      } finally {
        setLoading(false);
      }
    },
    [kind, search],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(0, false), 250);
    return () => clearTimeout(t);
  }, [load]);

  const kindCounts = useMemo(() => {
    const audit = rows.filter((r) => r.event_type.includes('audit') || r.event_type.startsWith('admin')).length;
    const ai = rows.filter((r) => r.event_type.includes('ai') || r.event_type.includes('llm')).length;
    const user = Math.max(0, rows.length - audit - ai);
    return { all: total, audit, user, ai };
  }, [rows, total]);

  return (
    <AdminPage
      title="Activity Logs"
      subtitle={
        total
          ? `${total} event${total !== 1 ? 's' : ''} · ${rows.length} loaded`
          : 'Monitor user actions and AI request history'
      }
      actions={
        <AdminHeaderActions>
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load(0, false)}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
          <AdminHeaderAction
            label="Conversations"
            onPress={() => router.push('/admin/conversations' as never)}
            symbol={{ ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' }}
            primary
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
        <View style={styles.stack}>
          <View style={styles.kpiGrid}>
            <StatsCard
              label="Total"
              value={total}
              sub="Matching filters"
              accent={theme.accent}
              symbol={{ ios: 'list.bullet.rectangle', android: 'list_alt', web: 'list_alt' }}
              delayMs={0}
            />
            <StatsCard
              label="Loaded"
              value={rows.length}
              sub="In view"
              accent={theme.sidebarAccent}
              symbol={{ ios: 'eye.fill', android: 'visibility', web: 'visibility' }}
              delayMs={40}
            />
            <StatsCard
              label="Admin"
              value={kindCounts.audit}
              sub="On this page"
              accent={theme.danger}
              symbol={{ ios: 'shield.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' }}
              delayMs={80}
            />
            <StatsCard
              label="AI"
              value={kindCounts.ai}
              sub="On this page"
              accent={theme.warning}
              symbol={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }}
              delayMs={120}
            />
          </View>

          <AdminSearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search events…"
          />

          <View style={styles.filters}>
            {KINDS.map((item) => (
              <AdminFilterChip
                key={item.id}
                label={item.label}
                active={kind === item.id}
                count={
                  item.id === 'all'
                    ? kindCounts.all
                    : item.id === 'audit'
                      ? kindCounts.audit
                      : item.id === 'ai'
                        ? kindCounts.ai
                        : kindCounts.user
                }
                onPress={() => setKind(item.id)}
              />
            ))}
          </View>

          {loading && rows.length === 0 ? (
            <View style={styles.center}>
              <ActivityIndicator />
              <ThemedText style={styles.loadingText} themeColor="textSecondary">
                Loading activity…
              </ThemedText>
            </View>
          ) : (
            <FlatList
              data={rows}
              keyExtractor={(item, i) => `${item.occurred_at}-${item.label}-${i}`}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <View style={styles.center}>
                  <SymbolView
                    name={{ ios: 'tray', android: 'inbox', web: 'inbox' }}
                    size={28}
                    tintColor={theme.textSecondary}
                    style={{ opacity: 0.4 }}
                  />
                  <ThemedText themeColor="textSecondary" style={{ marginTop: 8 }}>
                    No activity matches your filters
                  </ThemedText>
                </View>
              }
              onEndReached={() => {
                if (!loading && rows.length < total) void load(offset + PAGE, true);
              }}
              renderItem={({ item }) => (
                <View style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
                  <ThemedText style={styles.action}>{item.label}</ThemedText>
                  <ThemedText style={styles.meta} themeColor="textSecondary">
                    {item.event_type}
                    {item.actor_email ? ` · ${item.actor_email}` : ''}
                    {item.detail ? ` · ${item.detail}` : ''}
                  </ThemedText>
                  <ThemedText style={styles.date} themeColor="textSecondary">
                    {new Date(item.occurred_at).toLocaleString()}
                  </ThemedText>
                </View>
              )}
            />
          )}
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
  center: { paddingVertical: 48, alignItems: 'center' },
  loadingText: { marginTop: 8, fontSize: 13 },
  row: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  action: { fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 12 },
  date: { fontSize: 11 },
});
