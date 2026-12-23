import { useCallback, useEffect, useState } from 'react';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import {
  SubscriptionTable,
  type PlanFilter,
  type SubRow,
} from '@/components/admin/subscription-table';
import { adminNotify } from '@/lib/admin-notify';
import { supabase } from '@/lib/supabase';
import type { AppPlan } from '@/types/database';

export const SUBS_PAGE_SIZE = 50;

export default function AdminSubscriptionsScreen() {
  const [rows, setRows] = useState<SubRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');
  const [offset, setOffset] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('admin_list_subscriptions', {
        p_limit: SUBS_PAGE_SIZE,
        p_offset: offset,
        p_plan: planFilter === 'all' ? null : planFilter,
        p_search: search.trim() || null,
      });
      if (error) throw error;
      const list = (data ?? []) as SubRow[];
      setRows(list);
      setTotalCount(Number(list[0]?.total_count ?? list.length));
    } catch (e: unknown) {
      adminNotify('Subscriptions', e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [planFilter, search, offset]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  function setPlanAndReset(next: PlanFilter) {
    setPlanFilter(next);
    setOffset(0);
  }

  function setSearchAndReset(value: string) {
    setSearch(value);
    setOffset(0);
  }

  async function grantPlan(userId: string, plan: AppPlan) {
    setBusyId(userId);
    try {
      const { error } = await supabase.rpc('admin_set_user_plan', {
        p_user_id: userId,
        p_plan: plan,
      });
      if (error) throw error;
      await load();
    } catch (e: unknown) {
      adminNotify('Plan change failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setBusyId(null);
    }
  }

  const pageStart = totalCount === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + rows.length, totalCount);

  return (
    <AdminPage
      title="Subscription Management"
      subtitle={
        loading
          ? 'Free, Premium, Pro plans, renewals and expiry dates'
          : `${totalCount} subscription${totalCount !== 1 ? 's' : ''} · showing ${pageStart}–${pageEnd}`
      }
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
        <SubscriptionTable
          rows={rows}
          loading={loading}
          totalCount={totalCount}
          pageSize={SUBS_PAGE_SIZE}
          offset={offset}
          search={search}
          planFilter={planFilter}
          busyId={busyId}
          onSearchChange={setSearchAndReset}
          onPlanFilterChange={setPlanAndReset}
          onPageChange={setOffset}
          onGrantPlan={(userId, plan) => void grantPlan(userId, plan)}
          onRefresh={() => void load()}
        />
      </AdminListBody>
    </AdminPage>
  );
}
