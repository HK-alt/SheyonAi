import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import {
  UserTable,
  type AdminUser,
  type PlanFilter,
  type RoleFilter,
  type StatusFilter,
} from '@/components/admin/user-table';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { downloadCsv } from '@/lib/admin-csv';
import { adminNotify } from '@/lib/admin-notify';
import { edgeFunctionHeaders } from '@/lib/edge-fetch';
import { functionsUrl, supabase } from '@/lib/supabase';
import type { AppPlan, AppRole, CreditEntryKind, SubscriptionSource } from '@/types/database';

export const USERS_PAGE_SIZE = 50;

type ListQuery = {
  search: string;
  role: RoleFilter;
  plan: PlanFilter;
  status: StatusFilter;
  offset: number;
};

function mapRows(
  data: {
    user_id: string;
    email: string | null;
    full_name: string | null;
    role: AppRole;
    is_disabled: boolean;
    plan: AppPlan;
    plan_source: SubscriptionSource | null;
    plan_status: string;
    credit_balance: number;
    created_at: string;
    last_sign_in_at: string | null;
    total_count: number;
  }[],
): { users: AdminUser[]; totalCount: number } {
  const users = data.map((r) => ({
    id: r.user_id,
    email: r.email ?? `user-${r.user_id.slice(0, 8)}@sheyonai.app`,
    full_name: r.full_name ?? undefined,
    role: r.role,
    is_disabled: r.is_disabled ?? false,
    plan: r.plan ?? 'free',
    plan_source: r.plan_source ?? null,
    plan_status: r.plan_status ?? 'none',
    created_at: r.created_at,
    last_sign_in_at: r.last_sign_in_at ?? undefined,
    credit_balance: Number(r.credit_balance ?? 0),
  }));
  const totalCount = data[0]?.total_count ?? users.length;
  return { users, totalCount: Number(totalCount) };
}

async function fetchUsers(query: ListQuery, limit: number) {
  const { data, error } = await supabase.rpc('admin_list_users', {
    p_limit: limit,
    p_offset: query.offset,
    p_search: query.search.trim() || null,
    p_role: query.role === 'all' ? null : query.role,
    p_plan: query.plan === 'all' ? null : query.plan,
    p_disabled:
      query.status === 'active' ? false : query.status === 'disabled' ? true : null,
  });
  if (error) throw error;
  return mapRows(data ?? []);
}

async function changeRole(userId: string, role: AppRole) {
  const { error } = await supabase.rpc('update_user_role', {
    p_user_id: userId,
    p_role: role,
  });
  if (error) throw error;
}

async function setDisabled(userId: string, disabled: boolean) {
  const { error } = await supabase.rpc('admin_set_user_disabled', {
    p_user_id: userId,
    p_disabled: disabled,
  });
  if (error) throw error;
}

async function setPlan(userId: string, plan: AppPlan) {
  const { error } = await supabase.rpc('admin_set_user_plan', {
    p_user_id: userId,
    p_plan: plan,
  });
  if (error) throw error;
}

async function adjustCredits(
  userId: string,
  amount: number,
  kind: CreditEntryKind,
  reason: string,
): Promise<number> {
  const { data, error } = await supabase.rpc('admin_adjust_credits', {
    p_user_id: userId,
    p_amount: amount,
    p_kind: kind,
    p_reason: reason,
  });
  if (error) throw error;
  return Number(data ?? 0);
}

export default function AdminUsersScreen() {
  const theme = useTheme();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [offset, setOffset] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setOffset(0);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { users: rows, totalCount: total } = await fetchUsers(
        {
          search: debouncedSearch,
          role: roleFilter,
          plan: planFilter,
          status: statusFilter,
          offset,
        },
        USERS_PAGE_SIZE,
      );
      setUsers(rows);
      setTotalCount(total);
    } catch (e: unknown) {
      console.error('Users load error:', e);
      adminNotify('Failed to load users', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, planFilter, statusFilter, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  function setRoleAndReset(value: RoleFilter) {
    setRoleFilter(value);
    setOffset(0);
  }
  function setPlanAndReset(value: PlanFilter) {
    setPlanFilter(value);
    setOffset(0);
  }
  function setStatusAndReset(value: StatusFilter) {
    setStatusFilter(value);
    setOffset(0);
  }

  async function handleRoleChange(userId: string, role: AppRole) {
    try {
      await changeRole(userId, role);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
    } catch (e: unknown) {
      adminNotify('Role change failed', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  async function handleToggleDisabled(userId: string, disabled: boolean) {
    try {
      await setDisabled(userId, disabled);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, is_disabled: disabled } : u)));
    } catch (e: unknown) {
      adminNotify('Status update failed', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  async function handlePlanChange(userId: string, plan: AppPlan) {
    try {
      await setPlan(userId, plan);
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, plan, plan_source: 'admin' as SubscriptionSource } : u,
        ),
      );
      adminNotify('Plan updated', `Set to ${plan}`);
    } catch (e: unknown) {
      adminNotify('Plan change failed', e instanceof Error ? e.message : 'Unknown error');
      throw e;
    }
  }

  async function handleAdjustCredits(
    userId: string,
    amount: number,
    kind: CreditEntryKind,
    reason: string,
  ): Promise<number> {
    try {
      const balance = await adjustCredits(userId, amount, kind, reason);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, credit_balance: balance } : u)),
      );
      adminNotify('Credits updated', `New balance: ${balance}`);
      return balance;
    } catch (e: unknown) {
      adminNotify('Credit adjust failed', e instanceof Error ? e.message : 'Unknown error');
      throw e;
    }
  }

  async function handleBulkDisable(userIds: string[], disabled: boolean) {
    const results = await Promise.allSettled(userIds.map((id) => setDisabled(id, disabled)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    const okIds = userIds.filter((_, i) => results[i]?.status === 'fulfilled');
    setUsers((prev) =>
      prev.map((u) => (okIds.includes(u.id) ? { ...u, is_disabled: disabled } : u)),
    );
    if (failed > 0) {
      adminNotify('Bulk update', `${failed} of ${userIds.length} failed`);
    }
  }

  async function handleBulkRole(userIds: string[], role: AppRole) {
    const results = await Promise.allSettled(userIds.map((id) => changeRole(id, role)));
    const failed = results.filter((r) => r.status === 'rejected').length;
    const okIds = userIds.filter((_, i) => results[i]?.status === 'fulfilled');
    setUsers((prev) => prev.map((u) => (okIds.includes(u.id) ? { ...u, role } : u)));
    if (failed > 0) {
      adminNotify('Bulk role change', `${failed} of ${userIds.length} failed`);
    }
  }

  async function handleDeleteUser(userId: string, email: string) {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token || !functionsUrl) {
        throw new Error('Not signed in');
      }
      const response = await fetch(`${functionsUrl}/admin-delete-user`, {
        method: 'POST',
        headers: edgeFunctionHeaders(session.access_token),
        body: JSON.stringify({ user_id: userId, email }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? `Delete failed (${response.status})`);
      }
      adminNotify('User deleted', email);
      await load();
    } catch (e: unknown) {
      adminNotify('Delete failed', e instanceof Error ? e.message : 'Unknown error');
      throw e;
    }
  }

  async function handleInvite() {
    const email = inviteEmail.trim().toLowerCase();
    if (!email.includes('@')) {
      adminNotify('Invite', 'Enter a valid email address.');
      return;
    }
    setInviteBusy(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token || !functionsUrl) {
        throw new Error('Not signed in');
      }
      const response = await fetch(`${functionsUrl}/admin-invite`, {
        method: 'POST',
        headers: edgeFunctionHeaders(session.access_token),
        body: JSON.stringify({ email }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? `Invite failed (${response.status})`);
      }
      setInviteOpen(false);
      setInviteEmail('');
      adminNotify('Invite sent', email);
      await load();
    } catch (e: unknown) {
      adminNotify('Invite failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setInviteBusy(false);
    }
  }

  async function handleExport() {
    try {
      const { users: rows } = await fetchUsers(
        {
          search: debouncedSearch,
          role: roleFilter,
          plan: planFilter,
          status: statusFilter,
          offset: 0,
        },
        500,
      );
      await downloadCsv(
        'sheyon-users',
        rows.map((u) => ({
          email: u.email,
          full_name: u.full_name ?? '',
          role: u.role,
          plan: u.plan ?? 'free',
          plan_status: u.plan_status ?? '',
          credit_balance: u.credit_balance ?? 0,
          status: u.is_disabled ? 'disabled' : 'active',
          joined: u.created_at,
          last_sign_in: u.last_sign_in_at ?? '',
        })),
      );
    } catch (e: unknown) {
      adminNotify('Export failed', e instanceof Error ? e.message : 'Unknown error');
    }
  }

  const pageStart = totalCount === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + users.length, totalCount);

  return (
    <AdminPage
      title="User Management"
      subtitle={
        loading
          ? 'Search, invite, and manage member roles, plans, and credits'
          : `${totalCount} member${totalCount !== 1 ? 's' : ''} · showing ${pageStart}–${pageEnd}`
      }
      actions={
        <AdminHeaderActions>
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load()}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
          <AdminHeaderAction
            label="Invite"
            onPress={() => setInviteOpen(true)}
            symbol={{ ios: 'person.badge.plus', android: 'person_add', web: 'person_add' }}
            primary
          />
          <AdminHeaderAction
            label="Export CSV"
            onPress={() => void handleExport()}
            symbol={{ ios: 'arrow.down.circle', android: 'download', web: 'download' }}
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
        <UserTable
          users={users}
          loading={loading}
          totalCount={totalCount}
          pageSize={USERS_PAGE_SIZE}
          offset={offset}
          search={search}
          roleFilter={roleFilter}
          planFilter={planFilter}
          statusFilter={statusFilter}
          onSearchChange={setSearch}
          onRoleFilterChange={setRoleAndReset}
          onPlanFilterChange={setPlanAndReset}
          onStatusFilterChange={setStatusAndReset}
          onPageChange={setOffset}
          onRoleChange={handleRoleChange}
          onToggleDisabled={handleToggleDisabled}
          onPlanChange={handlePlanChange}
          onAdjustCredits={handleAdjustCredits}
          onBulkDisable={handleBulkDisable}
          onBulkRole={handleBulkRole}
          onDeleteUser={handleDeleteUser}
          onRefresh={() => void load()}
        />
      </AdminListBody>
      <Modal
        visible={inviteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteOpen(false)}>
        <Pressable style={inviteStyles.backdrop} onPress={() => setInviteOpen(false)}>
          <Pressable
            style={[
              inviteStyles.card,
              { backgroundColor: theme.background, borderColor: theme.headerBorder },
            ]}
            onPress={(e) => e.stopPropagation()}>
            <ThemedText style={inviteStyles.title}>Invite a member</ThemedText>
            <TextInput
              style={[inviteStyles.input, { color: theme.text, borderColor: theme.headerBorder }]}
              placeholder="email@school.edu"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              keyboardType="email-address"
              value={inviteEmail}
              onChangeText={setInviteEmail}
            />
            <View style={inviteStyles.actions}>
              <Pressable onPress={() => setInviteOpen(false)}>
                <ThemedText themeColor="textSecondary">Cancel</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => void handleInvite()}
                disabled={inviteBusy}
                style={[
                  inviteStyles.send,
                  { backgroundColor: theme.accent },
                  inviteBusy && { opacity: 0.6 },
                ]}>
                {inviteBusy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={inviteStyles.sendText}>Send invite</ThemedText>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </AdminPage>
  );
}

const inviteStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 16, fontWeight: '700' },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16 },
  send: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  sendText: { color: '#fff', fontWeight: '700' },
});
