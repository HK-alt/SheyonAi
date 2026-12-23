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

import { AdminEmptyState } from '@/components/admin/admin-empty-state';
import { AdminFilterChip } from '@/components/admin/admin-filter-chip';
import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { AdminSearchBar } from '@/components/admin/admin-search-bar';
import { AdminSkeletonRow } from '@/components/admin/admin-skeleton';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { adminNotify, formatDate } from '@/lib/admin-notify';
import { supabase } from '@/lib/supabase';
import type { TicketStatus } from '@/types/database';

type Ticket = {
  id: string;
  user_id: string;
  email: string;
  subject: string;
  status: TicketStatus;
  priority: string;
  created_at: string;
  updated_at: string;
  total_count: number;
};

type Message = {
  id: string;
  author_id: string | null;
  email: string | null;
  body: string;
  is_staff: boolean;
  created_at: string;
};

type Feedback = {
  id: string;
  email: string | null;
  rating: number;
  comment: string | null;
  source: string;
  created_at: string;
};

const STATUSES: (TicketStatus | 'all')[] = ['all', 'open', 'pending', 'resolved', 'closed'];
const TABS = [
  { id: 'tickets', label: 'Tickets' },
  { id: 'ratings', label: 'Ratings' },
] as const;

export default function AdminSupportScreen() {
  const theme = useTheme();
  const [tab, setTab] = useState<'tickets' | 'ratings'>('tickets');
  const [rows, setRows] = useState<Ticket[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TicketStatus | 'all'>('all');
  const [open, setOpen] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, f] = await Promise.all([
        supabase.rpc('admin_list_tickets', {
          p_limit: 80,
          p_offset: 0,
          p_status: status === 'all' ? null : status,
          p_search: search.trim() || null,
        }),
        supabase.rpc('admin_list_feedback', { p_limit: 80 }),
      ]);
      if (t.error) throw t.error;
      setRows((t.data ?? []) as Ticket[]);
      setFeedback((f.data ?? []) as Feedback[]);
    } catch (e: unknown) {
      adminNotify('Support', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function openTicket(row: Ticket) {
    setOpen(row);
    setReply('');
    const { data } = await supabase.rpc('admin_ticket_messages', { p_ticket_id: row.id });
    setMessages((data ?? []) as Message[]);
  }

  async function sendReply() {
    if (!open || !reply.trim()) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('admin_reply_ticket', {
        p_ticket_id: open.id,
        p_body: reply,
        p_status: 'pending',
      });
      if (error) throw error;
      setReply('');
      await openTicket(open);
      await load();
    } catch (e: unknown) {
      adminNotify('Reply failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setBusy(false);
    }
  }

  const kpis = useMemo(() => {
    const openCount = rows.filter((r) => r.status === 'open').length;
    const pendingCount = rows.filter((r) => r.status === 'pending').length;
    const resolvedCount = rows.filter((r) => r.status === 'resolved').length;
    const avgRating =
      feedback.length > 0
        ? Math.round((feedback.reduce((s, f) => s + f.rating, 0) / feedback.length) * 10) / 10
        : 0;
    return { openCount, pendingCount, resolvedCount, avgRating };
  }, [rows, feedback]);

  const statusCounts = useMemo(() => ({
    all: rows.length,
    open: rows.filter((r) => r.status === 'open').length,
    pending: rows.filter((r) => r.status === 'pending').length,
    resolved: rows.filter((r) => r.status === 'resolved').length,
    closed: rows.filter((r) => r.status === 'closed').length,
  }), [rows]);

  return (
    <AdminPage
      title="Feedback & Support"
      subtitle="Student complaints, ratings and support tickets"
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
          {/* KPI strip */}
          <View style={styles.kpiGrid}>
            <StatsCard
              label="Tickets"
              value={rows.length}
              sub="Matching filters"
              accent={theme.accent}
              symbol={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
              delayMs={0}
            />
            <StatsCard
              label="Open"
              value={kpis.openCount}
              sub="Need attention"
              accent={theme.danger}
              positive={kpis.openCount > 0 ? false : undefined}
              symbol={{ ios: 'exclamationmark.circle.fill', android: 'error', web: 'error' }}
              delayMs={40}
            />
            <StatsCard
              label="Pending"
              value={kpis.pendingCount}
              sub="Awaiting reply"
              accent={theme.warning}
              symbol={{ ios: 'clock.fill', android: 'schedule', web: 'schedule' }}
              delayMs={80}
            />
            <StatsCard
              label="Avg rating"
              value={kpis.avgRating}
              sub={`${feedback.length} ratings`}
              accent={theme.success}
              positive={kpis.avgRating >= 4 ? true : kpis.avgRating > 0 ? false : undefined}
              symbol={{ ios: 'star.fill', android: 'star', web: 'star' }}
              delayMs={120}
            />
          </View>

          {/* Tab + status filters */}
          <View style={styles.filters}>
            {TABS.map((item) => (
              <AdminFilterChip
                key={item.id}
                label={item.label}
                active={tab === item.id}
                count={item.id === 'tickets' ? rows.length : feedback.length}
                onPress={() => setTab(item.id)}
              />
            ))}
          </View>

          {tab === 'tickets' ? (
            <>
              <AdminSearchBar
                value={search}
                onChangeText={setSearch}
                placeholder="Search tickets…"
              />
              <View style={styles.filters}>
                {STATUSES.map((item) => (
                  <AdminFilterChip
                    key={item}
                    label={item === 'all' ? 'All' : item}
                    active={status === item}
                    count={statusCounts[item as keyof typeof statusCounts] ?? 0}
                    onPress={() => setStatus(item)}
                  />
                ))}
              </View>
              {loading ? (
                <View style={styles.skeletonList}>
                  {[0, 1, 2, 3].map((i) => (
                    <AdminSkeletonRow key={i} />
                  ))}
                </View>
              ) : (
                <FlatList
                  data={rows}
                  keyExtractor={(item) => item.id}
                  style={styles.list}
                  contentContainerStyle={styles.listContent}
                  ListEmptyComponent={
                    <AdminEmptyState
                      symbol={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
                      title="No tickets found"
                      description="Support tickets will appear here when users submit them."
                    />
                  }
                  renderItem={({ item }) => (
                    <Pressable
                      onPress={() => void openTicket(item)}
                      style={({ pressed }) => [
                        styles.row,
                        { borderBottomColor: theme.headerBorder },
                        pressed && { backgroundColor: theme.backgroundElement },
                      ]}>
                      <View style={styles.rowInfo}>
                        <ThemedText style={styles.rowTitle}>{item.subject}</ThemedText>
                        <ThemedText style={styles.rowMeta} themeColor="textSecondary">
                          {item.email} · {item.status} · {item.priority} · {formatDate(item.updated_at)}
                        </ThemedText>
                      </View>
                    </Pressable>
                  )}
                />
              )}
            </>
          ) : loading ? (
            <View style={styles.skeletonList}>
              {[0, 1, 2, 3].map((i) => (
                <AdminSkeletonRow key={i} />
              ))}
            </View>
          ) : (
            <FlatList
              data={feedback}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <AdminEmptyState
                  symbol={{ ios: 'star.fill', android: 'star', web: 'star' }}
                  title="No ratings yet"
                  description="User ratings will appear here as users provide feedback."
                  iconColor={theme.warning}
                />
              }
              renderItem={({ item }) => (
                <View style={[styles.row, { borderBottomColor: theme.headerBorder }]}>
                  <View style={styles.rowInfo}>
                    <ThemedText style={styles.rowTitle}>
                      {'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}
                    </ThemedText>
                    <ThemedText style={styles.rowMeta} themeColor="textSecondary">
                      {item.email ?? 'anonymous'} · {item.comment || '—'} · {formatDate(item.created_at)}
                    </ThemedText>
                  </View>
                </View>
              )}
            />
          )}
        </View>
      </AdminListBody>

      <Modal visible={!!open} animationType="slide" onRequestClose={() => setOpen(null)}>
        <View style={[styles.modal, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHead, { borderBottomColor: theme.headerBorder }]}>
            <ThemedText style={styles.modalTitle}>{open?.subject}</ThemedText>
            <Pressable onPress={() => setOpen(null)}>
              <ThemedText style={{ color: theme.accent, fontWeight: '600' }}>Close</ThemedText>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            {messages.map((m) => (
              <View key={m.id} style={[styles.bubble, { backgroundColor: theme.composerBackground }]}>
                <ThemedText style={styles.rowMeta} themeColor="textSecondary">
                  {m.is_staff ? 'Staff' : m.email} · {new Date(m.created_at).toLocaleString()}
                </ThemedText>
                <ThemedText>{m.body}</ThemedText>
              </View>
            ))}
            <View style={styles.statusChips}>
              {(['open', 'pending', 'resolved', 'closed'] as TicketStatus[]).map((s) => (
                <Pressable
                  key={s}
                  onPress={() =>
                    open &&
                    void supabase.rpc('admin_set_ticket_status', { p_ticket_id: open.id, p_status: s }).then(load)
                  }
                  style={[
                    styles.statusChip,
                    {
                      borderColor: open?.status === s ? theme.accent : theme.headerBorder,
                      backgroundColor: open?.status === s ? theme.accentMuted : theme.composerBackground,
                    },
                  ]}>
                  <ThemedText style={[styles.chipText, { color: open?.status === s ? theme.accent : theme.textSecondary }]}>
                    {s}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={[styles.input, { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}
              placeholder="Reply"
              value={reply}
              onChangeText={setReply}
              multiline
              placeholderTextColor={theme.textSecondary}
            />
            <Pressable
              onPress={() => void sendReply()}
              disabled={busy}
              style={[styles.primary, { backgroundColor: theme.accent }]}>
              {busy ? <ActivityIndicator color="#fff" /> : (
                <ThemedText style={styles.primaryText}>Send reply</ThemedText>
              )}
            </Pressable>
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
  skeletonList: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 2,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  rowInfo: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowMeta: { fontSize: 12 },
  modal: { flex: 1 },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', flex: 1, paddingRight: 12 },
  modalBody: { padding: 20, gap: 10, paddingBottom: 48 },
  bubble: { borderRadius: 10, padding: 12, gap: 4 },
  statusChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statusChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  chipText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    padding: 12,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  primary: {
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: { color: '#fff', fontWeight: '700' },
});
