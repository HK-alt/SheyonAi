import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { adminNotify, formatDate, isoDateInput, toIsoOrNull } from '@/lib/admin-notify';
import { supabase } from '@/lib/supabase';
import type { AnnouncementAudience, AnnouncementChannel } from '@/types/database';

type Announcement = {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  channel: AnnouncementChannel;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

const AUDIENCES: AnnouncementAudience[] = ['all', 'free', 'premium', 'pro', 'student', 'teacher'];
const CHANNELS: AnnouncementChannel[] = ['in_app', 'email', 'push'];

export default function AdminNotificationsScreen() {
  const theme = useTheme();
  const [rows, setRows] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [channel, setChannel] = useState<AnnouncementChannel>('in_app');
  const [active, setActive] = useState(true);
  const [starts, setStarts] = useState('');
  const [ends, setEnds] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_announcements');
      if (error) throw error;
      setRows((data ?? []) as unknown as Announcement[]);
    } catch (e: unknown) {
      adminNotify('Notifications', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function startEdit(row: Announcement) {
    setEditingId(row.id);
    setTitle(row.title);
    setBody(row.body);
    setAudience(row.audience);
    setChannel(row.channel ?? 'in_app');
    setActive(row.active);
    setStarts(isoDateInput(row.starts_at));
    setEnds(isoDateInput(row.ends_at));
  }

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setBody('');
    setAudience('all');
    setChannel('in_app');
    setActive(true);
    setStarts('');
    setEnds('');
  }

  async function save() {
    if (!title.trim()) {
      adminNotify('Notifications', 'Title is required');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc('admin_upsert_announcement', {
        p_id: editingId,
        p_title: title.trim(),
        p_body: body,
        p_audience: audience,
        p_active: active,
        p_starts_at: toIsoOrNull(starts),
        p_ends_at: toIsoOrNull(ends),
        p_channel: channel,
      });
      if (error) throw error;
      resetForm();
      await load();
    } catch (e: unknown) {
      adminNotify('Save failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      const { error } = await supabase.rpc('admin_delete_announcement', { p_id: id });
      if (error) throw error;
      if (editingId === id) resetForm();
      await load();
    } catch (e: unknown) {
      adminNotify('Delete failed', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  const kpis = useMemo(() => ({
    total: rows.length,
    active: rows.filter((r) => r.active).length,
    scheduled: rows.filter((r) => r.starts_at || r.ends_at).length,
    channels: new Set(rows.map((r) => r.channel)).size,
  }), [rows]);

  return (
    <AdminPage
      title="Notifications"
      subtitle="Send announcements, offers and maintenance alerts"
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
      <ScrollView contentContainerStyle={styles.body}>
        {/* KPI strip */}
        <View style={styles.kpiGrid}>
          <StatsCard
            label="Total"
            value={kpis.total}
            sub="All alerts"
            accent={theme.accent}
            symbol={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
            delayMs={0}
          />
          <StatsCard
            label="Active"
            value={kpis.active}
            sub="Currently live"
            accent={theme.success}
            symbol={{ ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' }}
            delayMs={40}
          />
          <StatsCard
            label="Scheduled"
            value={kpis.scheduled}
            sub="With a date range"
            accent={theme.warning}
            symbol={{ ios: 'calendar.badge.clock', android: 'event', web: 'event' }}
            delayMs={80}
          />
          <StatsCard
            label="Channels"
            value={kpis.channels}
            sub="Distinct channels"
            accent={theme.sidebarAccent}
            symbol={{ ios: 'antenna.radiowaves.left.and.right', android: 'wifi_tethering', web: 'wifi_tethering' }}
            delayMs={120}
          />
        </View>

        <ThemedText style={styles.section} themeColor="textSecondary">
          {editingId ? 'EDIT ALERT' : 'NEW ALERT'}
        </ThemedText>
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="Title"
          placeholderTextColor={theme.textSecondary}
          value={title}
          onChangeText={setTitle}
        />
        <TextInput
          style={[styles.input, styles.textarea, field(theme)]}
          placeholder="Message"
          placeholderTextColor={theme.textSecondary}
          value={body}
          onChangeText={setBody}
          multiline
        />
        <ThemedText style={styles.hint} themeColor="textSecondary">Audience</ThemedText>
        <View style={styles.filters}>
          {AUDIENCES.map((item) => (
            <Pressable
              key={item}
              onPress={() => setAudience(item)}
              style={[
                styles.chip,
                {
                  borderColor: audience === item ? theme.accent : theme.headerBorder,
                  backgroundColor: audience === item ? theme.accentMuted : theme.composerBackground,
                },
              ]}>
              <ThemedText style={styles.chipText}>{item}</ThemedText>
            </Pressable>
          ))}
        </View>
        <ThemedText style={styles.hint} themeColor="textSecondary">Channel</ThemedText>
        <View style={styles.filters}>
          {CHANNELS.map((item) => (
            <Pressable
              key={item}
              onPress={() => setChannel(item)}
              style={[
                styles.chip,
                {
                  borderColor: channel === item ? theme.accent : theme.headerBorder,
                  backgroundColor: channel === item ? theme.accentMuted : theme.composerBackground,
                },
              ]}>
              <ThemedText style={styles.chipText}>{item.replace('_', ' ')}</ThemedText>
            </Pressable>
          ))}
        </View>
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="Starts YYYY-MM-DD (optional)"
          placeholderTextColor={theme.textSecondary}
          value={starts}
          onChangeText={setStarts}
        />
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="Ends YYYY-MM-DD (optional)"
          placeholderTextColor={theme.textSecondary}
          value={ends}
          onChangeText={setEnds}
        />
        <View style={styles.activeRow}>
          <ThemedText>Active</ThemedText>
          <Switch value={active} onValueChange={setActive} trackColor={{ true: theme.accent }} />
        </View>
        <View style={styles.formActions}>
          <Pressable
            onPress={() => void save()}
            disabled={saving}
            style={[styles.primary, { backgroundColor: theme.accent }, saving && { opacity: 0.6 }]}>
            {saving ? <ActivityIndicator color="#fff" /> : (
              <ThemedText style={styles.primaryText}>{editingId ? 'Update' : 'Publish'}</ThemedText>
            )}
          </Pressable>
          {editingId ? (
            <Pressable onPress={resetForm} style={[styles.secondary, { borderColor: theme.headerBorder }]}>
              <ThemedText>Cancel</ThemedText>
            </Pressable>
          ) : null}
        </View>

        <ThemedText style={styles.section} themeColor="textSecondary">
          ALL ALERTS
        </ThemedText>
        {loading ? (
          <ActivityIndicator />
        ) : (
          rows.map((row) => (
            <View
              key={row.id}
              style={[styles.card, { borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}>
              <View style={styles.cardHead}>
                <ThemedText style={styles.cardTitle}>{row.title}</ThemedText>
                <ThemedText style={styles.chipText} themeColor="textSecondary">
                  {row.active ? 'Live' : 'Off'} · {row.audience} · {row.channel ?? 'in_app'}
                </ThemedText>
              </View>
              {row.body ? (
                <ThemedText themeColor="textSecondary" style={styles.cardBody}>
                  {row.body}
                </ThemedText>
              ) : null}
              <ThemedText style={styles.chipText} themeColor="textSecondary">
                {row.starts_at || row.ends_at
                  ? `${formatDate(row.starts_at)} → ${formatDate(row.ends_at)}`
                  : 'No schedule'}
              </ThemedText>
              <View style={styles.cardActions}>
                <Pressable onPress={() => startEdit(row)}>
                  <ThemedText style={{ color: theme.accent, fontWeight: '600' }}>Edit</ThemedText>
                </Pressable>
                <Pressable onPress={() => void remove(row.id)}>
                  <ThemedText style={{ color: theme.danger, fontWeight: '600' }}>Delete</ThemedText>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>
      </AdminListBody>
    </AdminPage>
  );
}

function field(theme: { text: string; headerBorder: string; composerBackground: string }) {
  return { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground };
}

const styles = StyleSheet.create({
  body: {
    paddingTop: 12,
    paddingBottom: 48,
    gap: 10,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  section: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, marginTop: 12 },
  hint: { fontSize: 11, fontWeight: '600' },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textarea: { minHeight: 88, textAlignVertical: 'top' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formActions: { flexDirection: 'row', gap: 8 },
  primary: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  secondary: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  card: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 6,
  },
  cardHead: { gap: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardBody: { fontSize: 13, lineHeight: 18 },
  cardActions: { flexDirection: 'row', gap: 16, marginTop: 4 },
});
