'use client';

/** /admin/currencies/providers — rate provider health + manual refresh trigger. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface Provider {
  id: string;
  label: string;
  ready: boolean;
}

export default function RateProvidersPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Provider[]>([]);
  const [last, setLast] = React.useState<{ at: string; pairs: number } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ providers: Provider[]; lastRefresh: { at: string; pairs: number } | null }>('/api/fx/refresh', { method: 'GET' });
      setRows(j.providers);
      setLast(j.lastRefresh);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title={T('adm_providers_fx_t', 'Rate Providers')}
        sub={last ? `Last cycle: ${new Date(last.at).toLocaleString()} (${last.pairs} pairs)` : T('adm_providers_fx_s', 'Market data chain. Disable ECB with FX_ECB_DISABLED=true for peg-only mode.')}
        actions={
          <MotionButton
            variant="primary"
            loading={refreshing}
            onClick={async () => {
              setRefreshing(true);
              setNotice(null);
              try {
                const r = await call<{ provider: string; pairsWritten: number; pairsRejectedDeviation: string[] }>('/api/fx/refresh', {
                  method: 'POST',
                  body: JSON.stringify({ force: true }),
                });
                setNotice(`Cycle via ${r.provider}: ${r.pairsWritten} written, ${r.pairsRejectedDeviation.length} rejected by guard.`);
                await load();
              } catch (e) {
                setNotice(e instanceof Error ? e.message : String(e));
              } finally {
                setRefreshing(false);
              }
            }}
          >
            {refreshing ? T('admin_working', 'Working…') : T('admin_run_refresh', 'Run refresh now')}
          </MotionButton>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Provider>
        columns={[
          { key: 'id', header: 'ID', render: (r) => <span className="font-mono font-semibold">{r.id}</span> },
          { key: 'label', header: 'Provider', render: (r) => <span>{r.label}</span> },
          { key: 'ready', header: 'Ready', render: (r) => <StatusBadge status={r.ready ? 'ready' : 'off'} /> },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        emptyHint="No providers registered — check the FX library wiring."
      />
      <p className="mt-3 text-xs text-muted-foreground">
        Chain order: ecb (market) → beac_peg (fixed CFA pegs, always ready). Disable ECB with FX_ECB_DISABLED=true for peg-only mode.
      </p>
    </div>
  );
}
