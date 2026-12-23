import { useEffect, useMemo, useState } from 'react';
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

import { PlanBadge, RoleBadge, StatusBadge } from '@/components/admin/admin-badges';
import { AdminFilterChip } from '@/components/admin/admin-filter-chip';
import { AdminPager } from '@/components/admin/admin-pager';
import { AdminSearchBar } from '@/components/admin/admin-search-bar';
import { StatsCard } from '@/components/admin/stats-card';
import { ThemedText } from '@/components/themed-text';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { supabase } from '@/lib/supabase';
import type { AppPlan, AppRole, CreditEntryKind, SubscriptionSource } from '@/types/database';

export interface AdminUser {
  id: string;
  email: string;
  full_name?: string;
  role: AppRole;
  is_disabled: boolean;
  plan?: AppPlan;
  plan_source?: SubscriptionSource | null;
  plan_status?: string;
  credit_balance?: number;
  created_at: string;
  last_sign_in_at?: string;
}

const ROLES: AppRole[] = ['admin', 'teacher', 'student'];
const PLANS: AppPlan[] = ['free', 'pro', 'premium'];
const CREDIT_KINDS: { id: CreditEntryKind; label: string }[] = [
  { id: 'grant', label: 'Give' },
  { id: 'deduct', label: 'Deduct' },
  { id: 'refund', label: 'Refund' },
  { id: 'adjust', label: 'Adjust' },
];

export type RoleFilter = 'all' | AppRole;
export type PlanFilter = 'all' | AppPlan;
export type StatusFilter = 'all' | 'active' | 'disabled';
type SortKey = 'name' | 'joined' | 'last_sign_in' | 'role';

type LedgerRow = {
  id: string;
  amount: number;
  kind: CreditEntryKind;
  reason: string;
  actor_email: string | null;
  balance_after: number;
  created_at: string;
};

function formatDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatRelative(iso?: string): string {
  if (!iso) return 'Never';
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 0) return formatDate(iso);
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

/** Ignore last-active timestamps that predate account creation (bad auth metadata). */
function lastActiveAt(user: Pick<AdminUser, 'last_sign_in_at' | 'created_at'>): string | undefined {
  if (!user.last_sign_in_at) return undefined;
  if (new Date(user.last_sign_in_at).getTime() < new Date(user.created_at).getTime()) {
    return undefined;
  }
  return user.last_sign_in_at;
}

const COL = {
  member: 2.4,
  role: 0.9,
  plan: 0.9,
  status: 0.85,
  joined: 0.95,
  lastActive: 0.95,
  actions: 72,
} as const;

function avatarColor(seed: string, palette: string[]): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  return palette[Math.abs(hash) % palette.length]!;
}

function useAvatarPalette(): string[] {
  const theme = useTheme();
  return useMemo(
    () => [theme.accent, theme.success, theme.warning, theme.danger, theme.sidebarAccent, '#475569'],
    [theme.accent, theme.success, theme.warning, theme.danger, theme.sidebarAccent],
  );
}

// ---------------------------------------------------------------------------
// Summary strip (StatsCard KPIs)
// ---------------------------------------------------------------------------

function SummaryStrip({ users, totalCount }: { users: AdminUser[]; totalCount: number }) {
  const theme = useTheme();
  const counts = useMemo(() => {
    const admins = users.filter((u) => u.role === 'admin').length;
    const teachers = users.filter((u) => u.role === 'teacher').length;
    const students = users.filter((u) => u.role === 'student').length;
    const disabled = users.filter((u) => u.is_disabled).length;
    const active = users.filter((u) => !u.is_disabled).length;
    return { total: totalCount, admins, teachers, students, disabled, active };
  }, [users, totalCount]);

  return (
    <View style={summaryStyles.grid}>
      <StatsCard
        label="Total"
        value={counts.total}
        sub="Matching filters"
        accent={theme.accent}
        symbol={{ ios: 'person.3.fill', android: 'group', web: 'group' }}
        delayMs={0}
      />
      <StatsCard
        label="Active"
        value={counts.active}
        sub="On this page"
        accent={theme.success}
        positive
        symbol={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
        delayMs={40}
      />
      <StatsCard
        label="Admins"
        value={counts.admins}
        sub="On this page"
        accent={theme.danger}
        symbol={{ ios: 'shield.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' }}
        delayMs={80}
      />
      <StatsCard
        label="Teachers"
        value={counts.teachers}
        sub="On this page"
        accent={theme.warning}
        symbol={{ ios: 'graduationcap.fill', android: 'school', web: 'school' }}
        delayMs={120}
      />
      <StatsCard
        label="Students"
        value={counts.students}
        sub="On this page"
        accent={theme.accent}
        symbol={{ ios: 'book.fill', android: 'menu_book', web: 'menu_book' }}
        delayMs={160}
      />
      <StatsCard
        label="Disabled"
        value={counts.disabled}
        sub="On this page"
        accent={theme.textSecondary}
        positive={counts.disabled > 0 ? false : undefined}
        symbol={{ ios: 'nosign', android: 'block', web: 'block' }}
        delayMs={200}
      />
    </View>
  );
}

const summaryStyles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
});

// ---------------------------------------------------------------------------
// User detail drawer / sheet
// ---------------------------------------------------------------------------

type AuditRow = {
  id: string;
  action: string;
  actor_email: string | null;
  created_at: string;
  metadata: Record<string, unknown> | null;
};

function UserDetailModal({
  user,
  onClose,
  onRoleChange,
  onToggleDisabled,
  onPlanChange,
  onAdjustCredits,
  onDeleteUser,
}: {
  user: AdminUser;
  onClose: () => void;
  onRoleChange: (userId: string, role: AppRole) => Promise<void>;
  onToggleDisabled: (userId: string, disabled: boolean) => Promise<void>;
  onPlanChange?: (userId: string, plan: AppPlan) => Promise<void>;
  onAdjustCredits?: (
    userId: string,
    amount: number,
    kind: CreditEntryKind,
    reason: string,
  ) => Promise<number>;
  onDeleteUser?: (userId: string, email: string) => Promise<void>;
}) {
  const theme = useTheme();
  const palette = useAvatarPalette();
  const isWeb = Platform.OS === 'web';
  const [busy, setBusy] = useState(false);
  const [creditKind, setCreditKind] = useState<CreditEntryKind>('grant');
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('');
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState('');
  const [extrasKey, setExtrasKey] = useState(0);
  const initials = (user.full_name ?? user.email).slice(0, 2).toUpperCase();
  const color = avatarColor(user.email, palette);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await supabase.rpc('admin_list_credit_ledger', {
          p_user_id: user.id,
          p_limit: 5,
        });
        if (!cancelled) setLedger((data ?? []) as LedgerRow[]);
      } catch {
        if (!cancelled) setLedger([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user.id, user.credit_balance, extrasKey]);

  useEffect(() => {
    let cancelled = false;
    setAuditLoading(true);
    void (async () => {
      try {
        const { data } = await supabase.rpc('admin_list_audit', {
          p_limit: 20,
          p_offset: 0,
          p_target_type: 'user',
          p_target_id: user.id,
        });
        if (!cancelled) {
          setAudit(
            ((data ?? []) as {
              id: string;
              action: string;
              actor_email: string | null;
              created_at: string;
              metadata: Record<string, unknown> | null;
            }[]).map((r) => ({
              id: r.id,
              action: r.action,
              actor_email: r.actor_email,
              created_at: r.created_at,
              metadata: r.metadata,
            })),
          );
        }
      } catch {
        if (!cancelled) setAudit([]);
      } finally {
        if (!cancelled) setAuditLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user.id, extrasKey]);

  async function confirmDelete() {
    if (!onDeleteUser) return;
    const typed = deleteEmail.trim().toLowerCase();
    if (typed !== user.email.trim().toLowerCase()) return;
    setBusy(true);
    try {
      await onDeleteUser(user.id, typed);
      onClose();
    } catch (e: unknown) {
      // Parent notifies; keep drawer open on failure
      console.error(e);
    } finally {
      setBusy(false);
      setDeleteOpen(false);
      setDeleteEmail('');
    }
  }

  async function changeRole(role: AppRole) {
    if (role === user.role) return;
    setBusy(true);
    try {
      await onRoleChange(user.id, role);
    } finally {
      setBusy(false);
    }
  }

  async function toggle() {
    setBusy(true);
    try {
      await onToggleDisabled(user.id, !user.is_disabled);
    } finally {
      setBusy(false);
    }
  }

  async function changePlan(plan: AppPlan) {
    if (!onPlanChange || plan === (user.plan ?? 'free')) return;
    setBusy(true);
    try {
      await onPlanChange(user.id, plan);
      setExtrasKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  async function applyCredits() {
    if (!onAdjustCredits) return;
    const n = Number(creditAmount);
    if (!Number.isFinite(n) || n === 0) return;
    setBusy(true);
    try {
      await onAdjustCredits(user.id, Math.trunc(n), creditKind, creditReason.trim());
      setCreditAmount('');
      setCreditReason('');
      setExtrasKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  }

  async function copyEmail() {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(user.email);
    }
  }

  const panel = (
    <View
      style={[
        detailStyles.root,
        isWeb && detailStyles.drawerPanel,
        { backgroundColor: theme.background },
        isWeb && {
          borderLeftColor: theme.headerBorder,
          ...Platform.select({
            web: {
              boxShadow:
                theme.scheme === 'dark'
                  ? '0 0 40px rgba(0,0,0,0.45)'
                  : '0 0 32px rgba(15,23,42,0.12)',
            },
          }),
        },
      ]}>
      <View style={[detailStyles.header, { borderBottomColor: theme.headerBorder }]}>
        <ThemedText style={detailStyles.headerTitle}>Member details</ThemedText>
        <Pressable onPress={onClose} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <SymbolView
            name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
            size={22}
            tintColor={theme.textSecondary}
          />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={detailStyles.body}>
        <View style={detailStyles.profile}>
          <View style={[detailStyles.avatarLg, { backgroundColor: color }]}>
            <ThemedText style={detailStyles.avatarLgText}>{initials}</ThemedText>
          </View>
          <ThemedText style={detailStyles.name}>
            {user.full_name ?? user.email.split('@')[0]}
          </ThemedText>
          <Pressable onPress={copyEmail} style={detailStyles.emailRow}>
            <ThemedText style={detailStyles.email} themeColor="textSecondary">
              {user.email}
            </ThemedText>
            <SymbolView
              name={{ ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' }}
              size={12}
              tintColor={theme.textSecondary}
            />
          </Pressable>
          <View style={detailStyles.badgeRow}>
            <RoleBadge role={user.role} />
            <StatusBadge disabled={user.is_disabled} />
            <PlanBadge plan={user.plan} />
          </View>
        </View>

        <UserProfileExtras
          key={extrasKey}
          userId={user.id}
          creditBalance={user.credit_balance}
        />

        <View
          style={[
            detailStyles.card,
            { backgroundColor: theme.composerBackground, borderColor: theme.headerBorder },
          ]}>
          <MetaRow label="User ID" value={user.id.slice(0, 8) + '…'} mono />
          <MetaRow label="Joined" value={formatDate(user.created_at)} />
          <MetaRow label="Last sign-in" value={formatRelative(lastActiveAt(user))} />
          <MetaRow
            label="Last sign-in (exact)"
            value={
              lastActiveAt(user)
                ? new Date(lastActiveAt(user)!).toLocaleString()
                : '—'
            }
          />
        </View>

        {onPlanChange && (
          <>
            <ThemedText style={detailStyles.section} themeColor="textSecondary">
              SUBSCRIPTION PLAN
            </ThemedText>
            <View style={detailStyles.roleGrid}>
              {PLANS.map((plan) => {
                const active = (user.plan ?? 'free') === plan;
                return (
                  <Pressable
                    key={plan}
                    disabled={busy}
                    onPress={() => changePlan(plan)}
                    style={({ pressed }) => [
                      detailStyles.roleBtn,
                      {
                        borderColor: active ? theme.accent : theme.headerBorder,
                        backgroundColor: active
                          ? theme.accentMuted ?? theme.backgroundElement
                          : theme.composerBackground,
                      },
                      pressed && { opacity: 0.7 },
                    ]}>
                    <PlanBadge plan={plan} />
                    {active && (
                      <SymbolView
                        name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                        size={14}
                        tintColor={theme.accent}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        {onAdjustCredits && (
          <>
            <ThemedText style={detailStyles.section} themeColor="textSecondary">
              CREDITS · {user.credit_balance ?? 0} balance
            </ThemedText>
            <View
              style={[
                detailStyles.card,
                { backgroundColor: theme.composerBackground, borderColor: theme.headerBorder },
              ]}>
              <View style={detailStyles.kindRow}>
                {CREDIT_KINDS.map((k) => {
                  const active = creditKind === k.id;
                  return (
                    <Pressable
                      key={k.id}
                      onPress={() => setCreditKind(k.id)}
                      style={({ pressed }) => [
                        detailStyles.kindChip,
                        {
                          borderColor: active ? theme.accent : theme.headerBorder,
                          backgroundColor: active ? theme.accentMuted : theme.backgroundElement,
                        },
                        pressed && { opacity: 0.75 },
                      ]}>
                      <ThemedText
                        style={[
                          detailStyles.kindChipText,
                          { color: active ? theme.accent : theme.textSecondary },
                        ]}>
                        {k.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                style={[
                  detailStyles.input,
                  { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.background },
                ]}
                placeholder="Amount"
                placeholderTextColor={theme.textSecondary}
                keyboardType="numeric"
                value={creditAmount}
                onChangeText={setCreditAmount}
              />
              <TextInput
                style={[
                  detailStyles.input,
                  { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.background },
                ]}
                placeholder="Reason (optional)"
                placeholderTextColor={theme.textSecondary}
                value={creditReason}
                onChangeText={setCreditReason}
              />
              <Pressable
                disabled={busy}
                onPress={() => void applyCredits()}
                style={({ pressed }) => [
                  detailStyles.applyBtn,
                  { backgroundColor: theme.accent },
                  (pressed || busy) && { opacity: 0.7 },
                ]}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={detailStyles.applyBtnText}>Apply credits</ThemedText>
                )}
              </Pressable>
              {ledger.length > 0 && (
                <View style={detailStyles.ledger}>
                  <ThemedText style={detailStyles.ledgerTitle} themeColor="textSecondary">
                    Recent ledger
                  </ThemedText>
                  {ledger.map((entry) => (
                    <View key={entry.id} style={detailStyles.ledgerRow}>
                      <ThemedText style={detailStyles.ledgerKind}>
                        {entry.kind} {entry.amount > 0 ? `+${entry.amount}` : entry.amount}
                      </ThemedText>
                      <ThemedText style={detailStyles.ledgerMeta} themeColor="textSecondary">
                        → {entry.balance_after} · {formatRelative(entry.created_at)}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}

        <ThemedText style={detailStyles.section} themeColor="textSecondary">
          CHANGE ROLE
        </ThemedText>
        <View style={detailStyles.roleGrid}>
          {ROLES.map((r) => (
            <Pressable
              key={r}
              disabled={busy}
              onPress={() => changeRole(r)}
              style={({ pressed }) => [
                detailStyles.roleBtn,
                {
                  borderColor: user.role === r ? theme.accent : theme.headerBorder,
                  backgroundColor:
                    user.role === r
                      ? theme.accentMuted ?? theme.backgroundElement
                      : theme.composerBackground,
                },
                pressed && { opacity: 0.7 },
              ]}>
              <RoleBadge role={r} />
              {user.role === r && (
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                  size={14}
                  tintColor={theme.accent}
                />
              )}
            </Pressable>
          ))}
        </View>

        <ThemedText style={detailStyles.section} themeColor="textSecondary">
          ACCOUNT STATUS
        </ThemedText>
        <Pressable
          disabled={busy}
          onPress={toggle}
          style={({ pressed }) => [
            detailStyles.statusBtn,
            {
              backgroundColor: user.is_disabled
                ? theme.badges.success.bg
                : theme.badges.danger.bg,
              borderColor: user.is_disabled
                ? theme.badges.success.border
                : theme.badges.danger.border,
            },
            (pressed || busy) && { opacity: 0.7 },
          ]}>
          {busy ? (
            <ActivityIndicator />
          ) : (
            <>
              <SymbolView
                name={
                  user.is_disabled
                    ? { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' }
                    : { ios: 'nosign', android: 'block', web: 'block' }
                }
                size={16}
                tintColor={user.is_disabled ? theme.success : theme.danger}
              />
              <ThemedText
                style={[
                  detailStyles.statusBtnText,
                  { color: user.is_disabled ? theme.success : theme.danger },
                ]}>
                {user.is_disabled ? 'Enable account' : 'Disable account'}
              </ThemedText>
            </>
          )}
        </Pressable>
        <ThemedText style={detailStyles.hint} themeColor="textSecondary">
          {user.is_disabled
            ? 'Enabling restores sign-in access immediately.'
            : 'Disabled users are signed out and cannot use the app until re-enabled.'}
        </ThemedText>

        <ThemedText style={detailStyles.section} themeColor="textSecondary">
          AUDIT TRAIL
        </ThemedText>
        <View
          style={[
            detailStyles.card,
            { backgroundColor: theme.composerBackground, borderColor: theme.headerBorder },
          ]}>
          {auditLoading ? (
            <ActivityIndicator />
          ) : audit.length === 0 ? (
            <ThemedText style={detailStyles.hint} themeColor="textSecondary">
              No admin actions recorded for this member.
            </ThemedText>
          ) : (
            audit.map((entry) => (
              <View key={entry.id} style={detailStyles.ledgerRow}>
                <ThemedText style={detailStyles.ledgerKind}>{entry.action}</ThemedText>
                <ThemedText style={detailStyles.ledgerMeta} themeColor="textSecondary">
                  {entry.actor_email ?? 'system'} · {formatRelative(entry.created_at)}
                </ThemedText>
              </View>
            ))
          )}
        </View>

        {onDeleteUser && (
          <>
            <ThemedText style={detailStyles.section} themeColor="textSecondary">
              DANGER ZONE
            </ThemedText>
            <Pressable
              disabled={busy}
              onPress={() => {
                setDeleteEmail('');
                setDeleteOpen(true);
              }}
              style={({ pressed }) => [
                detailStyles.statusBtn,
                {
                  backgroundColor: theme.badges.danger.bg,
                  borderColor: theme.badges.danger.border,
                },
                (pressed || busy) && { opacity: 0.7 },
              ]}>
              <SymbolView
                name={{ ios: 'trash.fill', android: 'delete', web: 'delete' }}
                size={16}
                tintColor={theme.danger}
              />
              <ThemedText style={[detailStyles.statusBtnText, { color: theme.danger }]}>
                Delete permanently
              </ThemedText>
            </Pressable>
            <ThemedText style={detailStyles.hint} themeColor="textSecondary">
              Removes the account and related data. This cannot be undone.
            </ThemedText>
          </>
        )}
      </ScrollView>

      <Modal
        visible={deleteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteOpen(false)}>
        <Pressable style={detailStyles.deleteBackdrop} onPress={() => setDeleteOpen(false)}>
          <Pressable
            style={[
              detailStyles.deleteCard,
              { backgroundColor: theme.background, borderColor: theme.headerBorder },
            ]}
            onPress={(e) => e.stopPropagation()}>
            <ThemedText style={detailStyles.deleteTitle}>Delete {user.email}?</ThemedText>
            <ThemedText style={detailStyles.hint} themeColor="textSecondary">
              Type the member email to confirm permanent deletion.
            </ThemedText>
            <TextInput
              style={[
                detailStyles.input,
                { color: theme.text, borderColor: theme.headerBorder, backgroundColor: theme.composerBackground },
              ]}
              placeholder={user.email}
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              value={deleteEmail}
              onChangeText={setDeleteEmail}
            />
            <View style={detailStyles.deleteActions}>
              <Pressable onPress={() => setDeleteOpen(false)}>
                <ThemedText themeColor="textSecondary">Cancel</ThemedText>
              </Pressable>
              <Pressable
                disabled={
                  busy || deleteEmail.trim().toLowerCase() !== user.email.trim().toLowerCase()
                }
                onPress={() => void confirmDelete()}
                style={[
                  detailStyles.applyBtn,
                  {
                    backgroundColor: theme.danger,
                    opacity:
                      busy || deleteEmail.trim().toLowerCase() !== user.email.trim().toLowerCase()
                        ? 0.5
                        : 1,
                  },
                ]}>
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText style={detailStyles.applyBtnText}>Delete forever</ThemedText>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );

  if (isWeb) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <View style={detailStyles.drawerRoot}>
          <Pressable style={detailStyles.drawerBackdrop} onPress={onClose} />
          {panel}
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {panel}
    </Modal>
  );
}

function UserProfileExtras({ userId, creditBalance }: { userId: string; creditBalance?: number }) {
  const theme = useTheme();
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data } = await supabase.rpc('admin_user_profile', { p_user_id: userId });
        if (!cancelled) setProfile((data as Record<string, unknown>) ?? null);
      } catch {
        if (!cancelled) setProfile(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!profile) return null;
  const usage = (profile.usage ?? {}) as Record<string, number>;
  const convs = Array.isArray(profile.recent_conversations)
    ? (profile.recent_conversations as { id: string; title: string; message_count: number }[])
    : [];

  return (
    <View
      style={[
        detailStyles.card,
        { backgroundColor: theme.composerBackground, borderColor: theme.headerBorder },
      ]}>
      <MetaRow label="Plan" value={String(profile.plan ?? 'free')} />
      <MetaRow label="Plan source" value={String(profile.plan_source ?? '—')} />
      <MetaRow label="Credits" value={String(creditBalance ?? 0)} />
      <MetaRow label="Messages" value={String(usage.message_count ?? 0)} />
      <MetaRow
        label="Tokens"
        value={`${usage.prompt_tokens ?? 0} in / ${usage.completion_tokens ?? 0} out`}
      />
      {convs.length > 0 ? (
        <ThemedText style={detailStyles.hint} themeColor="textSecondary">
          Recent: {convs.map((c) => c.title || 'Untitled').slice(0, 3).join(' · ')}
        </ThemedText>
      ) : null}
    </View>
  );
}

function MetaRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <View style={detailStyles.metaRow}>
      <ThemedText style={detailStyles.metaLabel} themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText
        style={[
          detailStyles.metaValue,
          mono && { fontFamily: Platform.OS === 'web' ? 'monospace' : undefined },
        ]}
        numberOfLines={1}>
        {value}
      </ThemedText>
    </View>
  );
}

const detailStyles = StyleSheet.create({
  drawerRoot: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  drawerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  drawerPanel: {
    width: '100%',
    maxWidth: 420,
    borderLeftWidth: StyleSheet.hairlineWidth,
    height: '100%',
  },
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 15, fontWeight: '700' },
  body: { padding: 20, paddingBottom: 48, gap: 4 },
  profile: { alignItems: 'center', gap: 8, marginBottom: 20 },
  avatarLg: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  avatarLgText: { color: '#fff', fontSize: 22, fontWeight: '700' },
  name: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  email: { fontSize: 13 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, justifyContent: 'center' },
  card: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  metaLabel: { fontSize: 12, fontWeight: '500' },
  metaValue: { fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  section: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 16,
    marginBottom: 8,
  },
  roleGrid: { gap: 8 },
  roleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  kindRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  kindChip: {
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  kindChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 14,
  },
  applyBtn: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  applyBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  ledger: {
    gap: 6,
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.35)',
  },
  ledgerTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  ledgerRow: {
    gap: 2,
  },
  ledgerKind: {
    fontSize: 12,
    fontWeight: '600',
  },
  ledgerMeta: {
    fontSize: 11,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 13,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  statusBtnText: { fontSize: 14, fontWeight: '700' },
  hint: { fontSize: 12, lineHeight: 17, marginTop: 8 },
  deleteBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  deleteCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 12,
  },
  deleteTitle: { fontSize: 16, fontWeight: '700' },
  deleteActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
  },
});

// ---------------------------------------------------------------------------
// Table row
// ---------------------------------------------------------------------------

function UserRow({
  user,
  selected,
  onSelect,
  onOpen,
  onRoleChange,
  onToggleDisabled,
  isWide,
}: {
  user: AdminUser;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onRoleChange: (userId: string, role: AppRole) => Promise<void>;
  onToggleDisabled: (userId: string, disabled: boolean) => Promise<void>;
  isWide: boolean;
}) {
  const theme = useTheme();
  const palette = useAvatarPalette();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hovered, setHovered] = useState(false);
  const initials = (user.full_name ?? user.email).slice(0, 2).toUpperCase();
  const color = avatarColor(user.email, palette);

  async function handleRole(role: AppRole) {
    setMenuOpen(false);
    if (role === user.role) return;
    setBusy(true);
    try {
      await onRoleChange(user.id, role);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle() {
    setBusy(true);
    try {
      await onToggleDisabled(user.id, !user.is_disabled);
    } finally {
      setBusy(false);
    }
  }

  const rowBg = selected
    ? theme.backgroundSelected
    : hovered
      ? theme.backgroundElement
      : 'transparent';

  return (
    <Pressable
      onPress={onOpen}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.row,
        {
          borderBottomColor: theme.headerBorder,
          backgroundColor: pressed ? theme.backgroundElement : rowBg,
        },
        user.is_disabled && { opacity: 0.65 },
      ]}>
      <Pressable
        onPress={(e) => {
          e?.stopPropagation?.();
          onSelect();
        }}
        hitSlop={6}
        style={[
          styles.checkbox,
          {
            borderColor: selected ? theme.accent : theme.headerBorder,
            backgroundColor: selected ? theme.accent : 'transparent',
          },
        ]}>
        {selected && (
          <SymbolView
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={10}
            tintColor="#fff"
          />
        )}
      </Pressable>

      <View style={[styles.identity, isWide && { flex: COL.member, minWidth: 0 }]}>
        <View style={[styles.avatar, { backgroundColor: color }]}>
          <ThemedText style={styles.avatarText}>{initials}</ThemedText>
        </View>
        <View style={styles.identityText}>
          <ThemedText style={styles.name} numberOfLines={1}>
            {user.full_name ?? user.email.split('@')[0]}
          </ThemedText>
          <ThemedText style={styles.emailText} themeColor="textSecondary" numberOfLines={1}>
            {user.email}
          </ThemedText>
        </View>
      </View>

      {isWide && (
        <View style={[styles.col, { flex: COL.role, minWidth: 0 }]}>
          <RoleBadge role={user.role} />
        </View>
      )}

      {isWide && (
        <View style={[styles.col, { flex: COL.plan, minWidth: 0, gap: 4 }]}>
          <PlanBadge plan={user.plan} />
          <ThemedText style={styles.colText} themeColor="textSecondary">
            {user.credit_balance ?? 0} cr
          </ThemedText>
        </View>
      )}

      {isWide && (
        <View style={[styles.col, { flex: COL.status, minWidth: 0 }]}>
          <StatusBadge disabled={user.is_disabled} />
        </View>
      )}

      {isWide && (
        <View style={[styles.col, { flex: COL.joined, minWidth: 0 }]}>
          <ThemedText style={styles.colText} themeColor="textSecondary">
            {formatDate(user.created_at)}
          </ThemedText>
        </View>
      )}

      {isWide && (
        <View style={[styles.col, { flex: COL.lastActive, minWidth: 0 }]}>
          <ThemedText style={styles.colText} themeColor="textSecondary">
            {formatRelative(lastActiveAt(user))}
          </ThemedText>
        </View>
      )}

      {!isWide && (
        <View style={styles.mobileBadges}>
          <RoleBadge role={user.role} />
          <PlanBadge plan={user.plan} />
          <StatusBadge disabled={user.is_disabled} />
        </View>
      )}

      <View
        style={[styles.actions, { width: COL.actions }]}
        onStartShouldSetResponder={() => true}>
        {busy ? (
          <ActivityIndicator size="small" />
        ) : (
          <>
            <Pressable
              onPress={() => setMenuOpen((v) => !v)}
              style={({ pressed }) => [
                styles.iconBtn,
                { borderColor: theme.headerBorder, backgroundColor: theme.composerBackground },
                pressed && { opacity: 0.7 },
              ]}>
              <SymbolView
                name={{ ios: 'person.badge.key', android: 'manage_accounts', web: 'manage_accounts' }}
                size={13}
                tintColor={theme.textSecondary}
              />
            </Pressable>
            <Pressable
              onPress={handleToggle}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  borderColor: user.is_disabled
                    ? theme.badges.success.border
                    : theme.badges.danger.border,
                  backgroundColor: user.is_disabled
                    ? theme.badges.success.bg
                    : theme.badges.danger.bg,
                },
                pressed && { opacity: 0.7 },
              ]}>
              <SymbolView
                name={
                  user.is_disabled
                    ? { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }
                    : { ios: 'nosign', android: 'block', web: 'block' }
                }
                size={13}
                tintColor={user.is_disabled ? theme.success : theme.danger}
              />
            </Pressable>
          </>
        )}

        {menuOpen && (
          <View
            style={[
              styles.menu,
              {
                backgroundColor: theme.composerBackground,
                borderColor: theme.composerBorder,
                ...Platform.select({
                  web: {
                    boxShadow:
                      theme.scheme === 'dark'
                        ? '0 12px 32px rgba(0,0,0,0.5)'
                        : '0 8px 24px rgba(15,23,42,0.12)',
                  },
                }),
              },
            ]}>
            <ThemedText style={styles.menuLabel} themeColor="textSecondary">
              Set role
            </ThemedText>
            {ROLES.map((r) => (
              <Pressable
                key={r}
                onPress={() => handleRole(r)}
                style={({ pressed }) => [
                  styles.menuItem,
                  r === user.role && { backgroundColor: theme.backgroundElement },
                  pressed && { opacity: 0.7 },
                ]}>
                <RoleBadge role={r} />
                {r === user.role && (
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                    size={12}
                    tintColor={theme.textSecondary}
                  />
                )}
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Main table
// ---------------------------------------------------------------------------

interface UserTableProps {
  users: AdminUser[];
  loading: boolean;
  totalCount: number;
  pageSize: number;
  offset: number;
  search: string;
  roleFilter: RoleFilter;
  planFilter: PlanFilter;
  statusFilter: StatusFilter;
  onSearchChange: (value: string) => void;
  onRoleFilterChange: (value: RoleFilter) => void;
  onPlanFilterChange: (value: PlanFilter) => void;
  onStatusFilterChange: (value: StatusFilter) => void;
  onPageChange: (offset: number) => void;
  onRoleChange: (userId: string, role: AppRole) => Promise<void>;
  onToggleDisabled: (userId: string, disabled: boolean) => Promise<void>;
  onPlanChange?: (userId: string, plan: AppPlan) => Promise<void>;
  onAdjustCredits?: (
    userId: string,
    amount: number,
    kind: CreditEntryKind,
    reason: string,
  ) => Promise<number>;
  onDeleteUser?: (userId: string, email: string) => Promise<void>;
  onRefresh?: () => void;
  onBulkDisable?: (userIds: string[], disabled: boolean) => Promise<void>;
  onBulkRole?: (userIds: string[], role: AppRole) => Promise<void>;
}

export function UserTable({
  users,
  loading,
  totalCount,
  pageSize,
  offset,
  search,
  roleFilter,
  planFilter,
  statusFilter,
  onSearchChange,
  onRoleFilterChange,
  onPlanFilterChange,
  onStatusFilterChange,
  onPageChange,
  onRoleChange,
  onToggleDisabled,
  onPlanChange,
  onAdjustCredits,
  onDeleteUser,
  onRefresh,
  onBulkDisable,
  onBulkRole,
}: UserTableProps) {
  const theme = useTheme();
  const isWide = Platform.OS === 'web';
  const [sortKey, setSortKey] = useState<SortKey>('joined');
  const [sortAsc, setSortAsc] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailUser, setDetailUser] = useState<AdminUser | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const roleCounts = useMemo(
    () => ({
      all: totalCount,
      admin: users.filter((u) => u.role === 'admin').length,
      teacher: users.filter((u) => u.role === 'teacher').length,
      student: users.filter((u) => u.role === 'student').length,
    }),
    [users, totalCount],
  );

  const planCounts = useMemo(
    () => ({
      free: users.filter((u) => (u.plan ?? 'free') === 'free').length,
      pro: users.filter((u) => u.plan === 'pro').length,
      premium: users.filter((u) => u.plan === 'premium').length,
    }),
    [users],
  );

  const filtered = useMemo(() => {
    const sorted = [...users].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') {
        const an = (a.full_name ?? a.email).toLowerCase();
        const bn = (b.full_name ?? b.email).toLowerCase();
        cmp = an.localeCompare(bn);
      } else if (sortKey === 'joined') {
        cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      } else if (sortKey === 'last_sign_in') {
        const aLast = lastActiveAt(a);
        const bLast = lastActiveAt(b);
        const at = aLast ? new Date(aLast).getTime() : 0;
        const bt = bLast ? new Date(bLast).getTime() : 0;
        cmp = at - bt;
      } else if (sortKey === 'role') {
        cmp = a.role.localeCompare(b.role);
      }
      return sortAsc ? cmp : -cmp;
    });
    return sorted;
  }, [users, sortKey, sortAsc]);

  const detailLive = detailUser
    ? users.find((u) => u.id === detailUser.id) ?? detailUser
    : null;

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((u) => u.id)));
    }
  }

  function cycleSort(key: SortKey) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'name' || key === 'role');
    }
  }

  async function runBulkDisable(disabled: boolean) {
    if (!onBulkDisable || selected.size === 0) return;
    setBulkBusy(true);
    try {
      await onBulkDisable([...selected], disabled);
      setSelected(new Set());
    } finally {
      setBulkBusy(false);
    }
  }

  async function runBulkRole(role: AppRole) {
    if (!onBulkRole || selected.size === 0) return;
    setBulkBusy(true);
    try {
      await onBulkRole([...selected], role);
      setSelected(new Set());
    } finally {
      setBulkBusy(false);
    }
  }

  const SortHeader = ({ label, keyName, flex }: { label: string; keyName: SortKey; flex: number }) => (
    <Pressable
      onPress={() => cycleSort(keyName)}
      style={[
        styles.th,
        { flex, minWidth: 0 },
        Platform.select({ web: { cursor: 'pointer' } }),
      ]}>
      <ThemedText style={styles.thText} themeColor="textSecondary" numberOfLines={1}>
        {label}
      </ThemedText>
      {sortKey === keyName && (
        <SymbolView
          name={
            sortAsc
              ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }
              : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }
          }
          size={10}
          tintColor={theme.textSecondary}
        />
      )}
    </Pressable>
  );

  const listHeader = (
    <View style={styles.listHeader}>
      <SummaryStrip users={users} totalCount={totalCount} />

      <View style={styles.toolbar}>
        <AdminSearchBar
          value={search}
          onChangeText={onSearchChange}
          placeholder="Search name or email…"
        />
      </View>

      <View style={styles.filterStack}>
        <View style={styles.filters}>
          <AdminFilterChip
            label="All"
            active={roleFilter === 'all'}
            count={roleCounts.all}
            onPress={() => onRoleFilterChange('all')}
          />
          <AdminFilterChip
            label="Admins"
            active={roleFilter === 'admin'}
            count={roleCounts.admin}
            onPress={() => onRoleFilterChange('admin')}
          />
          <AdminFilterChip
            label="Teachers"
            active={roleFilter === 'teacher'}
            count={roleCounts.teacher}
            onPress={() => onRoleFilterChange('teacher')}
          />
          <AdminFilterChip
            label="Students"
            active={roleFilter === 'student'}
            count={roleCounts.student}
            onPress={() => onRoleFilterChange('student')}
          />
        </View>
        <View style={styles.filters}>
          <AdminFilterChip
            label="Free"
            active={planFilter === 'free'}
            count={planCounts.free}
            onPress={() => onPlanFilterChange(planFilter === 'free' ? 'all' : 'free')}
          />
          <AdminFilterChip
            label="Pro"
            active={planFilter === 'pro'}
            count={planCounts.pro}
            onPress={() => onPlanFilterChange(planFilter === 'pro' ? 'all' : 'pro')}
          />
          <AdminFilterChip
            label="Premium"
            active={planFilter === 'premium'}
            count={planCounts.premium}
            onPress={() => onPlanFilterChange(planFilter === 'premium' ? 'all' : 'premium')}
          />
          <View style={[styles.filterDivider, { backgroundColor: theme.headerBorder }]} />
          <AdminFilterChip
            label="Active"
            active={statusFilter === 'active'}
            onPress={() => onStatusFilterChange(statusFilter === 'active' ? 'all' : 'active')}
          />
          <AdminFilterChip
            label="Disabled"
            active={statusFilter === 'disabled'}
            onPress={() => onStatusFilterChange(statusFilter === 'disabled' ? 'all' : 'disabled')}
          />
        </View>
      </View>

      {selected.size > 0 && (
        <View
          style={[
            styles.bulkBar,
            { backgroundColor: theme.accent, borderColor: theme.accent },
          ]}>
          <ThemedText style={styles.bulkText}>{selected.size} selected</ThemedText>
          <View style={styles.bulkActions}>
            {bulkBusy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                {onBulkRole &&
                  ROLES.map((r) => (
                    <Pressable
                      key={r}
                      onPress={() => runBulkRole(r)}
                      style={({ pressed }) => [styles.bulkBtn, pressed && { opacity: 0.7 }]}>
                      <ThemedText style={styles.bulkBtnText}>
                        → {r.charAt(0).toUpperCase() + r.slice(1)}
                      </ThemedText>
                    </Pressable>
                  ))}
                {onBulkDisable && (
                  <>
                    <Pressable
                      onPress={() => runBulkDisable(true)}
                      style={({ pressed }) => [styles.bulkBtn, pressed && { opacity: 0.7 }]}>
                      <ThemedText style={styles.bulkBtnText}>Disable</ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={() => runBulkDisable(false)}
                      style={({ pressed }) => [styles.bulkBtn, pressed && { opacity: 0.7 }]}>
                      <ThemedText style={styles.bulkBtnText}>Enable</ThemedText>
                    </Pressable>
                  </>
                )}
                <Pressable
                  onPress={() => setSelected(new Set())}
                  style={({ pressed }) => [styles.bulkBtn, pressed && { opacity: 0.7 }]}>
                  <ThemedText style={styles.bulkBtnText}>Clear</ThemedText>
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}

      {isWide && !loading && (
        <View style={[styles.headerRow, { borderBottomColor: theme.headerBorder }]}>
          <Pressable
            onPress={toggleSelectAll}
            style={[
              styles.checkbox,
              {
                borderColor:
                  selected.size === filtered.length && filtered.length > 0
                    ? theme.accent
                    : theme.headerBorder,
                backgroundColor:
                  selected.size === filtered.length && filtered.length > 0
                    ? theme.accent
                    : 'transparent',
              },
            ]}>
            {selected.size === filtered.length && filtered.length > 0 && (
              <SymbolView
                name={{ ios: 'checkmark', android: 'check', web: 'check' }}
                size={10}
                tintColor="#fff"
              />
            )}
          </Pressable>
          <SortHeader label="Member" keyName="name" flex={COL.member} />
          <SortHeader label="Role" keyName="role" flex={COL.role} />
          <View style={[styles.th, { flex: COL.plan, minWidth: 0 }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary" numberOfLines={1}>
              Plan
            </ThemedText>
          </View>
          <View style={[styles.th, { flex: COL.status, minWidth: 0 }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary" numberOfLines={1}>
              Status
            </ThemedText>
          </View>
          <SortHeader label="Joined" keyName="joined" flex={COL.joined} />
          <SortHeader label="Last active" keyName="last_sign_in" flex={COL.lastActive} />
          <View style={[styles.th, { width: COL.actions, flexGrow: 0, flexShrink: 0 }]}>
            <ThemedText style={styles.thText} themeColor="textSecondary" numberOfLines={1}>
              Actions
            </ThemedText>
          </View>
        </View>
      )}

      {!loading && (
        <AdminPager
          offset={offset}
          pageSize={pageSize}
          totalCount={totalCount}
          itemCount={users.length}
          onPageChange={onPageChange}
        />
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <FlatList
        style={styles.list}
        data={loading ? [] : filtered}
        keyExtractor={(u) => u.id}
        ListHeaderComponent={listHeader}
        renderItem={({ item }) => (
          <UserRow
            user={item}
            selected={selected.has(item.id)}
            onSelect={() => toggleSelect(item.id)}
            onOpen={() => setDetailUser(item)}
            onRoleChange={onRoleChange}
            onToggleDisabled={onToggleDisabled}
            isWide={isWide}
          />
        )}
        onRefresh={onRefresh}
        refreshing={loading}
        ListEmptyComponent={
          loading ? (
            <View style={styles.center}>
              <ActivityIndicator />
              <ThemedText style={styles.loadingText} themeColor="textSecondary">
                Loading users…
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
                No users match your filters
              </ThemedText>
            </View>
          )
        }
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
      />

      {detailLive && (
        <UserDetailModal
          user={detailLive}
          onClose={() => setDetailUser(null)}
          onRoleChange={onRoleChange}
          onToggleDisabled={onToggleDisabled}
          onPlanChange={onPlanChange}
          onAdjustCredits={onAdjustCredits}
          onDeleteUser={onDeleteUser}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  listHeader: {
    gap: 14,
    paddingBottom: 4,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  filterStack: {
    gap: 8,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  filterDivider: {
    width: 1,
    height: 20,
    marginHorizontal: 4,
    flexShrink: 0,
  },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bulkText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  bulkActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    alignItems: 'center',
  },
  bulkBtn: {
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  bulkBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  th: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  thText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  identity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  identityText: {
    flex: 1,
    gap: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 13,
    fontWeight: '600',
  },
  emailText: {
    fontSize: 11,
  },
  col: {
    justifyContent: 'center',
  },
  colText: {
    fontSize: 12,
  },
  mobileBadges: {
    gap: 4,
    alignItems: 'flex-end',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    position: 'relative',
    flexGrow: 0,
    flexShrink: 0,
    justifyContent: 'flex-end',
  },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  menu: {
    position: 'absolute',
    top: 34,
    right: 0,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
    padding: 6,
    zIndex: 100,
    minWidth: 130,
  },
  menuLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 5,
    padding: 6,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    marginTop: 8,
  },
});
