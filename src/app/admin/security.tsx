import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { ADMIN_PERMISSION_OPTIONS } from '@/lib/admin-permissions';
import { adminNotify } from '@/lib/admin-notify';
import { supabase } from '@/lib/supabase';

type Staff = {
  user_id: string;
  email: string;
  full_name: string | null;
  role: string;
  permissions: string[];
  unrestricted: boolean;
};

export default function AdminSecurityScreen() {
  const theme = useTheme();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_staff');
      if (error) throw error;
      setStaff((data ?? []) as Staff[]);
    } catch (e: unknown) {
      adminNotify('Security', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function selectedFor(row: Staff): string[] {
    if (row.unrestricted) return ['*'];
    return row.permissions ?? [];
  }

  async function toggle(row: Staff, perm: string) {
    const current = selectedFor(row);
    let next: string[];
    if (perm === '*') {
      next = current.includes('*') ? [] : ['*'];
    } else if (current.includes('*')) {
      next = [perm];
    } else if (current.includes(perm)) {
      next = current.filter((p) => p !== perm);
    } else {
      next = [...current, perm];
    }
    setBusyId(row.user_id);
    try {
      const { error } = await supabase.rpc('admin_set_permissions', {
        p_user_id: row.user_id,
        p_permissions: next,
      });
      if (error) throw error;
      await load();
    } catch (e: unknown) {
      adminNotify('Update failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setBusyId(null);
    }
  }

  const kpis = useMemo(() => ({
    total: staff.length,
    unrestricted: staff.filter((s) => s.unrestricted).length,
    restricted: staff.filter((s) => !s.unrestricted).length,
    totalScopes: staff.filter((s) => !s.unrestricted).reduce((n, s) => n + (s.permissions?.length ?? 0), 0),
  }), [staff]);

  return (
    <AdminPage
      title="Security & Permissions"
      subtitle="Admin roles, access permissions and audit logs"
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
        {!loading && (
          <View style={styles.kpiGrid}>
            <StatsCard
              label="Admins"
              value={kpis.total}
              sub="Total staff"
              accent={theme.accent}
              symbol={{ ios: 'person.badge.shield.checkmark.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' }}
              delayMs={0}
            />
            <StatsCard
              label="Unrestricted"
              value={kpis.unrestricted}
              sub="Full access"
              accent={theme.danger}
              positive={kpis.unrestricted > 1 ? false : undefined}
              symbol={{ ios: 'shield.fill', android: 'security', web: 'security' }}
              delayMs={40}
            />
            <StatsCard
              label="Restricted"
              value={kpis.restricted}
              sub="Scoped access"
              accent={theme.success}
              symbol={{ ios: 'lock.shield.fill', android: 'lock', web: 'lock' }}
              delayMs={80}
            />
            <StatsCard
              label="Total scopes"
              value={kpis.totalScopes}
              sub="Granted permissions"
              accent={theme.sidebarAccent}
              symbol={{ ios: 'list.bullet.rectangle.fill', android: 'list_alt', web: 'list_alt' }}
              delayMs={120}
            />
          </View>
        )}

        {loading ? (
          <ActivityIndicator />
        ) : (
          staff.map((row) => {
            const selected = selectedFor(row);
            return (
              <View
                key={row.user_id}
                style={[
                  styles.card,
                  { borderColor: theme.headerBorder, backgroundColor: theme.composerBackground },
                ]}>
                <ThemedText style={styles.cardTitle}>{row.full_name || row.email}</ThemedText>
                <ThemedText style={styles.meta} themeColor="textSecondary">
                  {row.email} · {row.unrestricted ? 'unrestricted' : `${selected.length} scopes`}
                </ThemedText>
                <View style={styles.filters}>
                  {ADMIN_PERMISSION_OPTIONS.map((p) => {
                    const on = selected.includes(p.id) || selected.includes('*');
                    return (
                      <Pressable
                        key={p.id}
                        disabled={busyId === row.user_id}
                        onPress={() => void toggle(row, p.id)}
                        style={[
                          styles.chip,
                          {
                            borderColor: on ? theme.accent : theme.headerBorder,
                            backgroundColor: on ? theme.accentMuted : theme.background,
                          },
                        ]}>
                        <ThemedText style={styles.chipText}>{p.label}</ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
                {busyId === row.user_id ? <ActivityIndicator /> : null}
              </View>
            );
          })
        )}
        {!loading && staff.length === 0 ? (
          <ThemedText themeColor="textSecondary">No admin accounts found.</ThemedText>
        ) : null}
      </ScrollView>
      </AdminListBody>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  body: {
    paddingTop: 12,
    paddingBottom: 48,
    gap: 12,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  chipText: { fontSize: 12, fontWeight: '600' },
});
