'use client';

/** /admin/currencies/rates — Exchange Rates detail (board + override form). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface Rate {
  id: string;
  base: string;
  quote: string;
  rate: number;
  source: string;
  fetchedAt: string;
  isManualOverride: boolean;
}

export default function RatesPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Rate[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ base: '', quote: '', rate: '', reason: '' });
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ rates: Rate[] }>('/api/admin/fx/overview');
      setRows(j.rates.map((r) => ({ ...r, id: `${r.base}-${r.quote}` })));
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
      <AdminPageHeader title={T('adm_rates_t', 'Exchange Rates')} sub={T('adm_rates_s', 'One row per pair. Locked rows are manual overrides — the engine never touches them.')} />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-border p-4 md:grid-cols-5">
        <Input aria-label={T('adm_f_base', 'Base')} value={form.base} onChange={(e) => setForm({ ...form, base: e.target.value })} placeholder={T('adm_f_base', 'Base')} maxLength={3} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_quote', 'Quote')} value={form.quote} onChange={(e) => setForm({ ...form, quote: e.target.value })} placeholder={T('adm_f_quote', 'Quote')} maxLength={3} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_rate', 'Rate')} type="number" step="any" min="0" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} placeholder={T('adm_f_rate', 'Rate')} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_reason', 'Reason')} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder={T('adm_f_reason', 'Reason')} className="h-11 rounded-xl" />
        <MotionButton
          variant="primary"
          onClick={async () => {
            setNotice(null);
            try {
              await call('/api/admin/fx/override', {
                method: 'POST',
                body: JSON.stringify({ base: form.base.toUpperCase(), quote: form.quote.toUpperCase(), rate: Number(form.rate), reason: form.reason || undefined }),
              });
              setNotice(T('admin_publish_override', 'Publish override'));
              setForm({ base: '', quote: '', rate: '', reason: '' });
              await load();
            } catch (e) {
              setNotice(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          {T('admin_publish_override', 'Publish override')}
        </MotionButton>
      </div>
      <AdminTable<Rate>
        columns={[
          { key: 'base', header: 'Pair', render: (r) => <span className="font-semibold">{r.base}→{r.quote}</span> },
          { key: 'rate', header: 'Rate', render: (r) => <span>{r.rate}</span> },
          { key: 'source', header: 'Source', render: (r) => <span className="text-xs text-muted-foreground">{r.source}</span> },
          { key: 'fetchedAt', header: 'Fetched', render: (r) => <span className="text-muted-foreground">{new Date(r.fetchedAt).toLocaleString()}</span> },
          { key: 'isManualOverride', header: 'Lock', render: (r) => (r.isManualOverride ? <StatusBadge status="override" /> : <span className="text-muted-foreground">auto</span>) },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['base', 'quote', 'source']}
        emptyHint={T('adm_rates_empty', 'No rates yet. Run POST /api/fx/refresh once to seed the board.')}
      />
    </div>
  );
}
