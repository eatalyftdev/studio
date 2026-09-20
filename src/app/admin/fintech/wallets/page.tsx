'use client';

/** /admin/fintech/wallets — per-currency balances explorer (Supabase mirror). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { Input } from '@/components/ui/input';
import { MotionButton } from '@/components/ui/motion-button';

interface Bal {
  id: string;
  wallet_ref: string;
  user_id: string;
  currency_code: string;
  balance_minor: number;
  total_credited_minor: number;
  total_debited_minor: number;
  is_frozen: boolean;
  updated_at: string;
}

export default function FintechWalletsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Bal[]>([]);
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Bal[] }>(
        `/api/admin/fintech/wallets?limit=200${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`,
      );
      setRows(j.items.map((b, i) => ({ ...b, id: `${b.wallet_ref}:${b.currency_code}#${i}` })));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, search]);

  React.useEffect(() => {
    const t = window.setTimeout(() => load().catch(() => {}), 350);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title={T('adm_wallets_t', 'Wallets')}
        sub={T('adm_wallets_s', 'Per-currency balances (minor units) from the wallet_balances mirror.')}
        actions={
          <>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={T('admin_search_user', 'Search user id…')}
              aria-label={T('admin_search_user', 'Search user id…')}
              className="h-11 w-56 rounded-xl"
            />
            <MotionButton variant="outline" size="sm" onClick={load}>{T('admin_search_btn', 'Search')}</MotionButton>
          </>
        }
      />
      <AdminTable<Bal>
        columns={[
          { key: 'user_id', header: 'User', render: (r) => <span className="font-mono text-xs">{r.user_id?.slice(0, 12) ?? '—'}</span> },
          { key: 'currency_code', header: 'CCY', render: (r) => <span className="font-bold">{r.currency_code}</span> },
          { key: 'balance_minor', header: 'Balance (minor)', render: (r) => <span className="font-semibold">{Number(r.balance_minor).toLocaleString()}</span> },
          { key: 'total_credited_minor', header: 'Credited', render: (r) => <span className="text-muted-foreground">{Number(r.total_credited_minor).toLocaleString()}</span> },
          { key: 'total_debited_minor', header: 'Debited', render: (r) => <span className="text-muted-foreground">{Number(r.total_debited_minor).toLocaleString()}</span> },
          { key: 'is_frozen', header: 'State', render: (r) => <StatusBadge status={r.is_frozen ? 'frozen' : 'active'} /> },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        emptyHint={T('adm_wallets_empty', 'No balances yet. Balances appear after the multi-currency migration + first conversions.')}
      />
    </div>
  );
}
