'use client';

/** /admin/fintech/fees — Fees & Limits (FX margins + pair limits). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface Margin {
  id: string;
  base: string | null;
  quote: string | null;
  spreadPercent: number;
  fixedFeeMinor: number;
  minQuoteMinor: number | null;
  maxQuoteMinor: number | null;
}

export default function FeesPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Margin[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ base: '', quote: '', spreadPercent: '1.5', fixedFeeMinor: '0' });
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ margins: Margin[] }>('/api/admin/fx/overview');
      setRows(j.margins.map((m, i) => ({ ...m, id: `${m.base ?? 'GLOBAL'}-${m.quote ?? ''}#${i}` })));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const save = async () => {
    setNotice(null);
    try {
      const pair = form.base.trim() && form.quote.trim();
      await call('/api/admin/fx/margins', {
        method: 'POST',
        body: JSON.stringify({
          base: pair ? form.base.toUpperCase() : null,
          quote: pair ? form.quote.toUpperCase() : null,
          spreadPercent: Number(form.spreadPercent),
          fixedFeeMinor: Number(form.fixedFeeMinor),
        }),
      });
      setNotice('Margin saved — quotes price off it immediately.');
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div>
      <AdminPageHeader title={T('adm_fees_t', 'Fees & Limits')} sub={T('adm_fees_s', 'Customer pricing: spread % + fixed fee per pair, global fallback row.')} />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-border p-4 md:grid-cols-5">
        <Input aria-label={T('adm_f_base', 'Base')} value={form.base} onChange={(e) => setForm({ ...form, base: e.target.value })} placeholder={T('adm_f_base', 'Base')} maxLength={3} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_quote', 'Quote')} value={form.quote} onChange={(e) => setForm({ ...form, quote: e.target.value })} placeholder={T('adm_f_quote', 'Quote')} maxLength={3} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_spread', 'Spread percent')} type="number" step="any" min="0" max="100" value={form.spreadPercent} onChange={(e) => setForm({ ...form, spreadPercent: e.target.value })} className="h-11 rounded-xl" />
        <Input aria-label={T('adm_f_fee', 'Fixed fee (minor)')} type="number" step="1" min="0" value={form.fixedFeeMinor} onChange={(e) => setForm({ ...form, fixedFeeMinor: e.target.value })} className="h-11 rounded-xl" />
        <MotionButton variant="primary" onClick={save}>{T('admin_save_margin', 'Save margin')}</MotionButton>
      </div>
      <AdminTable<Margin>
        columns={[
          { key: 'base', header: 'Pair', render: (r) => <span className="font-semibold">{r.base && r.quote ? `${r.base}→${r.quote}` : 'GLOBAL'}</span> },
          { key: 'spreadPercent', header: 'Spread %', render: (r) => <span>{r.spreadPercent}</span> },
          { key: 'fixedFeeMinor', header: 'Fixed (minor)', render: (r) => <span>{r.fixedFeeMinor}</span> },
          { key: 'minQuoteMinor', header: 'Min / Max', render: (r) => <span className="text-muted-foreground">{r.minQuoteMinor ?? '—'} / {r.maxQuoteMinor ?? '—'}</span> },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        emptyHint={T('adm_fees_empty', 'No margins configured — quotes fall back to zero margin.')}
      />
    </div>
  );
}
