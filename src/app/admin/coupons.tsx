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
import type { CouponType } from '@/types/database';

type Coupon = {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  max_redemptions: number | null;
  redeemed_count: number;
  expires_at: string | null;
  active: boolean;
  is_referral: boolean;
  description: string | null;
  created_at: string;
};

const TYPES: CouponType[] = ['percent', 'fixed', 'credits'];

export default function AdminCouponsScreen() {
  const theme = useTheme();
  const [rows, setRows] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [type, setType] = useState<CouponType>('percent');
  const [value, setValue] = useState('');
  const [maxRedemptions, setMaxRedemptions] = useState('');
  const [expires, setExpires] = useState('');
  const [active, setActive] = useState(true);
  const [isReferral, setIsReferral] = useState(false);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_coupons');
      if (error) throw error;
      setRows((data ?? []) as Coupon[]);
    } catch (e: unknown) {
      adminNotify('Coupons', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function reset() {
    setEditingId(null);
    setCode('');
    setType('percent');
    setValue('');
    setMaxRedemptions('');
    setExpires('');
    setActive(true);
    setIsReferral(false);
    setDescription('');
  }

  function startEdit(row: Coupon) {
    setEditingId(row.id);
    setCode(row.code);
    setType(row.type);
    setValue(String(row.value));
    setMaxRedemptions(row.max_redemptions != null ? String(row.max_redemptions) : '');
    setExpires(isoDateInput(row.expires_at));
    setActive(row.active);
    setIsReferral(row.is_referral);
    setDescription(row.description ?? '');
  }

  async function save() {
    const n = Number(value);
    if (!code.trim() || !Number.isFinite(n) || n <= 0) {
      adminNotify('Coupons', 'Code and a positive value are required');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc('admin_upsert_coupon', {
        p_id: editingId,
        p_code: code,
        p_type: type,
        p_value: n,
        p_max_redemptions: maxRedemptions.trim() ? Number(maxRedemptions) : null,
        p_expires_at: toIsoOrNull(expires),
        p_active: active,
        p_is_referral: isReferral,
        p_description: description.trim() || null,
      });
      if (error) throw error;
      reset();
      await load();
    } catch (e: unknown) {
      adminNotify('Save failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setSaving(false);
    }
  }

  const kpis = useMemo(() => ({
    total: rows.length,
    active: rows.filter((r) => r.active).length,
    referral: rows.filter((r) => r.is_referral).length,
    totalRedeemed: rows.reduce((s, r) => s + r.redeemed_count, 0),
  }), [rows]);

  return (
    <AdminPage
      title="Coupons & Promotions"
      subtitle="Discounts, referral codes and promotional credits"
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
            sub="All coupons"
            accent={theme.accent}
            symbol={{ ios: 'ticket.fill', android: 'confirmation_number', web: 'confirmation_number' }}
            delayMs={0}
          />
          <StatsCard
            label="Active"
            value={kpis.active}
            sub="Currently live"
            accent={theme.success}
            symbol={{ ios: 'checkmark.seal.fill', android: 'verified', web: 'verified' }}
            delayMs={40}
          />
          <StatsCard
            label="Referral"
            value={kpis.referral}
            sub="Referral codes"
            accent={theme.sidebarAccent}
            symbol={{ ios: 'person.2.fill', android: 'group', web: 'group' }}
            delayMs={80}
          />
          <StatsCard
            label="Redeemed"
            value={kpis.totalRedeemed}
            sub="Total uses"
            accent={theme.warning}
            symbol={{ ios: 'cart.fill', android: 'shopping_cart', web: 'shopping_cart' }}
            delayMs={120}
          />
        </View>

        <ThemedText style={styles.section} themeColor="textSecondary">
          {editingId ? 'EDIT COUPON' : 'NEW COUPON'}
        </ThemedText>
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="CODE"
          autoCapitalize="characters"
          value={code}
          onChangeText={setCode}
          placeholderTextColor={theme.textSecondary}
        />
        <View style={styles.filters}>
          {TYPES.map((item) => (
            <Pressable
              key={item}
              onPress={() => setType(item)}
              style={[
                styles.chip,
                {
                  borderColor: type === item ? theme.accent : theme.headerBorder,
                  backgroundColor: type === item ? theme.accentMuted : theme.composerBackground,
                },
              ]}>
              <ThemedText style={styles.chipText}>{item}</ThemedText>
            </Pressable>
          ))}
        </View>
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder={type === 'percent' ? 'Percent off' : type === 'fixed' ? 'Amount (USD)' : 'Credits granted'}
          keyboardType="decimal-pad"
          value={value}
          onChangeText={setValue}
          placeholderTextColor={theme.textSecondary}
        />
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="Max redemptions (optional)"
          keyboardType="number-pad"
          value={maxRedemptions}
          onChangeText={setMaxRedemptions}
          placeholderTextColor={theme.textSecondary}
        />
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="Expiry YYYY-MM-DD"
          value={expires}
          onChangeText={setExpires}
          placeholderTextColor={theme.textSecondary}
        />
        <TextInput
          style={[styles.input, field(theme)]}
          placeholder="Description"
          value={description}
          onChangeText={setDescription}
          placeholderTextColor={theme.textSecondary}
        />
        <View style={styles.switchRow}>
          <ThemedText>Active</ThemedText>
          <Switch value={active} onValueChange={setActive} trackColor={{ true: theme.accent }} />
        </View>
        <View style={styles.switchRow}>
          <ThemedText>Referral code</ThemedText>
          <Switch value={isReferral} onValueChange={setIsReferral} trackColor={{ true: theme.accent }} />
        </View>
        <View style={styles.formActions}>
          <Pressable
            onPress={() => void save()}
            disabled={saving}
            style={[styles.primary, { backgroundColor: theme.accent }, saving && { opacity: 0.6 }]}>
            {saving ? <ActivityIndicator color="#fff" /> : (
              <ThemedText style={styles.primaryText}>{editingId ? 'Update' : 'Create'}</ThemedText>
            )}
          </Pressable>
          {editingId ? (
            <Pressable onPress={reset} style={[styles.secondary, { borderColor: theme.headerBorder }]}>
              <ThemedText>Cancel</ThemedText>
            </Pressable>
          ) : null}
        </View>

        <ThemedText style={styles.section} themeColor="textSecondary">
          ALL COUPONS
        </ThemedText>
        {loading ? <ActivityIndicator /> : rows.map((row) => (
          <View
            key={row.id}
            style={[styles.card, { borderColor: theme.headerBorder, backgroundColor: theme.composerBackground }]}>
            <ThemedText style={styles.cardTitle}>{row.code}</ThemedText>
            <ThemedText style={styles.meta} themeColor="textSecondary">
              {row.type} · {row.value}
              {row.type === 'percent' ? '%' : ''} · {row.redeemed_count}
              {row.max_redemptions != null ? `/${row.max_redemptions}` : ''} redeemed
              {row.is_referral ? ' · referral' : ''} · {row.active ? 'live' : 'off'}
              {row.expires_at ? ` · expires ${formatDate(row.expires_at)}` : ''}
            </ThemedText>
            <View style={styles.cardActions}>
              <Pressable onPress={() => startEdit(row)}>
                <ThemedText style={{ color: theme.accent, fontWeight: '600' }}>Edit</ThemedText>
              </Pressable>
              <Pressable
                onPress={async () => {
                  await supabase.rpc('admin_delete_coupon', { p_id: row.id });
                  await load();
                }}>
                <ThemedText style={{ color: theme.danger, fontWeight: '600' }}>Delete</ThemedText>
              </Pressable>
            </View>
          </View>
        ))}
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
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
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
  },
  card: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12 },
  cardActions: { flexDirection: 'row', gap: 16, marginTop: 4 },
});
