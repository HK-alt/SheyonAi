import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { AdminEmptyState } from '@/components/admin/admin-empty-state';
import { AdminFilterChip } from '@/components/admin/admin-filter-chip';
import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { AdminPager } from '@/components/admin/admin-pager';
import { AdminSearchBar } from '@/components/admin/admin-search-bar';
import { AdminSkeletonRow } from '@/components/admin/admin-skeleton';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { supabase } from '@/lib/supabase';

// ---- Types ---------------------------------------------------------------

type ConvRow = {
  id: string;
  title: string;
  user_email: string;
  user_id: string;
  message_count: number;
  hidden_at: string | null;
  moderation_note: string | null;
  updated_at: string;
  created_at: string;
  total_count: number;
};

type MessageRow = {
  id: string;
  role: string;
  content: string;
  created_at: string;
};

// ---- Data loading --------------------------------------------------------

const PAGE_SIZE = 50;

async function loadConversations(
  search: string | null,
  offset: number,
  hiddenOnly: boolean | null,
): Promise<ConvRow[]> {
  const { data, error } = await supabase.rpc('admin_list_conversations', {
    p_limit: PAGE_SIZE,
    p_offset: offset,
    p_search: search ?? null,
    p_hidden_only: hiddenOnly,
  });
  if (error) throw error;
  return (data ?? []) as ConvRow[];
}

async function moderateConversation(id: string, action: 'hide' | 'unhide' | 'delete', note?: string) {
  const { error } = await supabase.rpc('admin_moderate_conversation', {
    p_conversation_id: id,
    p_action: action,
    p_note: note ?? null,
  });
  if (error) throw error;
}

async function loadMessages(conversationId: string): Promise<MessageRow[]> {
  const { data, error } = await supabase.rpc('admin_conversation_messages', {
    p_conversation_id: conversationId,
  });
  if (error) throw error;
  return (data ?? []) as MessageRow[];
}

// ---- Thread detail modal --------------------------------------------------

function ThreadModal({
  conv,
  onClose,
  onModerated,
}: {
  conv: ConvRow;
  onClose: () => void;
  onModerated: () => void;
}) {
  const theme = useTheme();
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadMessages(conv.id)
      .then(setMessages)
      .catch(() => setMessages([]))
      .finally(() => setLoading(false));
  }, [conv.id]);

  async function moderate(action: 'hide' | 'unhide' | 'delete') {
    setBusy(true);
    try {
      await moderateConversation(conv.id, action);
      onModerated();
      onClose();
    } catch (e: unknown) {
      if (Platform.OS === 'web') alert(e instanceof Error ? e.message : 'Moderation failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[modalStyles.root, { backgroundColor: theme.background }]}>
        {/* Header */}
        <View style={[modalStyles.header, { borderBottomColor: theme.headerBorder }]}>
          <View style={modalStyles.headerText}>
            <ThemedText style={modalStyles.title} numberOfLines={1}>
              {conv.title || 'Untitled conversation'}
            </ThemedText>
            <ThemedText style={modalStyles.sub} themeColor="textSecondary" numberOfLines={1}>
              {conv.user_email} · {conv.message_count} msgs
            </ThemedText>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            style={({ pressed }) => [modalStyles.closeBtn, pressed && { opacity: 0.6 }]}>
            <SymbolView
              name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
              size={22}
              tintColor={theme.textSecondary}
            />
          </Pressable>
        </View>

        {loading ? (
          <View style={modalStyles.center}>
            <ActivityIndicator />
          </View>
        ) : (
          <ScrollView
            style={modalStyles.scroll}
            contentContainerStyle={modalStyles.scrollContent}>
            {messages.map((msg) => (
              <View
                key={msg.id}
                style={[
                  bubbleStyles.wrap,
                  msg.role === 'user' ? bubbleStyles.userWrap : bubbleStyles.assistantWrap,
                ]}>
                <View
                  style={[
                    bubbleStyles.bubble,
                    msg.role === 'user'
                      ? { backgroundColor: theme.accent }
                      : {
                          backgroundColor: theme.composerBackground,
                          borderColor: theme.headerBorder,
                          borderWidth: StyleSheet.hairlineWidth,
                        },
                  ]}>
                  <ThemedText
                    style={[
                      bubbleStyles.text,
                      { color: msg.role === 'user' ? '#fff' : theme.text },
                    ]}>
                    {msg.content}
                  </ThemedText>
                </View>
                <ThemedText style={bubbleStyles.meta} themeColor="textSecondary">
                  {msg.role === 'user' ? 'User' : 'Sheyon Ai'} ·{' '}
                  {new Date(msg.created_at).toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </ThemedText>
              </View>
            ))}
            {messages.length === 0 && (
              <ThemedText style={{ textAlign: 'center', marginTop: 40 }} themeColor="textSecondary">
                No messages found.
              </ThemedText>
            )}
          </ScrollView>
        )}
        <View style={[modalStyles.footer, { borderTopColor: theme.headerBorder }]}>
          {busy ? (
            <ActivityIndicator />
          ) : (
            <>
              <Pressable
                onPress={() => void moderate(conv.hidden_at ? 'unhide' : 'hide')}
                style={[modalStyles.modBtn, { borderColor: theme.headerBorder }]}>
                <ThemedText style={modalStyles.modText}>
                  {conv.hidden_at ? 'Unhide' : 'Hide from user'}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => void moderate('delete')}
                style={[modalStyles.modBtn, { borderColor: theme.badges.danger.border }]}>
                <ThemedText style={[modalStyles.modText, { color: theme.danger }]}>Delete</ThemedText>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const modalStyles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  closeBtn: { padding: 2, ...Platform.select({ web: { cursor: 'pointer' } }) },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 10, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  footer: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  modBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  modText: { fontSize: 13, fontWeight: '600' },
});

const bubbleStyles = StyleSheet.create({
  wrap: { gap: 3 },
  userWrap: { alignItems: 'flex-end' },
  assistantWrap: { alignItems: 'flex-start' },
  bubble: {
    maxWidth: '85%',
    borderRadius: 14,
    padding: 12,
  },
  text: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 10, marginHorizontal: 4 },
});

// ---- Conversation row ----------------------------------------------------

function ConvRowItem({
  conv,
  onPress,
}: {
  conv: ConvRow;
  onPress: () => void;
}) {
  const theme = useTheme();
  const date = new Date(conv.updated_at).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        rowStyles.row,
        { borderBottomColor: theme.headerBorder },
        pressed && { backgroundColor: theme.backgroundElement },
      ]}>
      <View style={[rowStyles.icon, { backgroundColor: theme.backgroundElement }]}>
        <SymbolView
          name={{ ios: 'bubble.left.fill', android: 'chat', web: 'chat' }}
          size={14}
          tintColor={theme.textSecondary}
        />
      </View>
      <View style={rowStyles.content}>
        <ThemedText style={rowStyles.title} numberOfLines={1}>
          {conv.title || 'Untitled conversation'}
        </ThemedText>
        <ThemedText style={rowStyles.email} themeColor="textSecondary" numberOfLines={1}>
          {conv.user_email}
          {conv.hidden_at ? ' · hidden' : ''}
        </ThemedText>
      </View>
      <View style={rowStyles.meta}>
        <ThemedText style={rowStyles.count} themeColor="textSecondary">
          {conv.message_count} msgs
        </ThemedText>
        <ThemedText style={rowStyles.date} themeColor="textSecondary">
          {date}
        </ThemedText>
      </View>
      <SymbolView
        name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
        size={13}
        tintColor={theme.textSecondary}
      />
    </Pressable>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  content: { flex: 1, gap: 2 },
  title: { fontSize: 13, fontWeight: '600' },
  email: { fontSize: 12 },
  meta: { alignItems: 'flex-end', gap: 2 },
  count: { fontSize: 11 },
  date: { fontSize: 11 },
});

// ---- Main screen ---------------------------------------------------------

const HIDDEN_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'visible', label: 'Visible' },
  { id: 'hidden', label: 'Hidden' },
] as const;

export default function AdminConversationsScreen() {
  const theme = useTheme();
  const [convs, setConvs] = useState<ConvRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [hiddenFilter, setHiddenFilter] = useState<'all' | 'visible' | 'hidden'>('all');
  const [selected, setSelected] = useState<ConvRow | null>(null);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hiddenOnly =
    hiddenFilter === 'hidden' ? true : hiddenFilter === 'visible' ? false : null;

  const load = useCallback(
    async (q: string, nextOffset = 0, append = false) => {
      setLoading(true);
      try {
        const data = await loadConversations(q.trim() || null, nextOffset, hiddenOnly);
        setTotal(data[0]?.total_count ?? 0);
        setOffset(nextOffset);
        setConvs((prev) => (append ? [...prev, ...data] : data));
      } catch (e: any) {
        console.error('Conversations load error:', e);
      } finally {
        setLoading(false);
      }
    },
    [hiddenOnly],
  );

  useEffect(() => {
    void load('');
  }, [load]);

  function handleSearchChange(text: string) {
    setSearch(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => load(text), 400);
  }

  function setFilterAndReset(filter: 'all' | 'visible' | 'hidden') {
    setHiddenFilter(filter);
    setOffset(0);
  }

  const visibleCount = convs.filter((c) => !c.hidden_at).length;
  const hiddenCount = convs.filter((c) => !!c.hidden_at).length;

  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + convs.length, total);

  return (
    <AdminPage
      title="Conversations"
      subtitle={
        loading
          ? 'Review and moderate user conversations'
          : `${total} conversation${total !== 1 ? 's' : ''} · showing ${pageStart}–${pageEnd}`
      }
      actions={
        <AdminHeaderActions>
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load(search)}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
        <View style={styles.stack}>
          {/* KPI strip */}
          <View style={styles.kpiGrid}>
            <StatsCard
              label="Total"
              value={total}
              sub="Matching filters"
              accent={theme.accent}
              symbol={{ ios: 'bubble.left.and.bubble.right.fill', android: 'forum', web: 'forum' }}
              delayMs={0}
            />
            <StatsCard
              label="Visible"
              value={visibleCount}
              sub="On this page"
              accent={theme.success}
              symbol={{ ios: 'eye.fill', android: 'visibility', web: 'visibility' }}
              delayMs={40}
            />
            <StatsCard
              label="Hidden"
              value={hiddenCount}
              sub="On this page"
              accent={theme.warning}
              positive={hiddenCount > 0 ? false : undefined}
              symbol={{ ios: 'eye.slash.fill', android: 'visibility_off', web: 'visibility_off' }}
              delayMs={80}
            />
            <StatsCard
              label="Loaded"
              value={convs.length}
              sub="In view"
              accent={theme.sidebarAccent}
              symbol={{ ios: 'list.bullet', android: 'list_alt', web: 'list_alt' }}
              delayMs={120}
            />
          </View>

          <AdminSearchBar
            value={search}
            onChangeText={handleSearchChange}
            placeholder="Search by title or email…"
          />

          <View style={styles.filters}>
            {HIDDEN_FILTERS.map((item) => (
              <AdminFilterChip
                key={item.id}
                label={item.label}
                active={hiddenFilter === item.id}
                count={
                  item.id === 'all'
                    ? total
                    : item.id === 'visible'
                      ? visibleCount
                      : hiddenCount
                }
                onPress={() => setFilterAndReset(item.id)}
              />
            ))}
          </View>

          {!loading && (
            <AdminPager
              offset={offset}
              pageSize={PAGE_SIZE}
              totalCount={total}
              itemCount={convs.length}
              onPageChange={(next) => void load(search, next)}
            />
          )}

          <FlatList
            data={loading && convs.length === 0 ? [] : convs}
            keyExtractor={(c) => c.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <ConvRowItem conv={item} onPress={() => setSelected(item)} />
            )}
            onRefresh={() => void load(search)}
            refreshing={loading}
            onEndReached={() => {
              if (!loading && convs.length < total) {
                void load(search, offset + PAGE_SIZE, true);
              }
            }}
            ListEmptyComponent={
              loading ? (
                <View style={styles.skeletonList}>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <AdminSkeletonRow key={i} />
                  ))}
                </View>
              ) : (
                <AdminEmptyState
                  symbol={{ ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' }}
                  title="No conversations found"
                  description={
                    search.trim()
                      ? `No conversations match "${search}". Try a different search term.`
                      : 'Conversations will appear here once users start chatting.'
                  }
                />
              )
            }
          />
        </View>
      </AdminListBody>

      {selected && (
        <ThreadModal
          conv={selected}
          onClose={() => setSelected(null)}
          onModerated={() => void load(search)}
        />
      )}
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
});
