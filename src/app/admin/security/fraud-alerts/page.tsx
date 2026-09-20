'use client';

/** /admin/security/fraud-alerts — engine + manual alerts with triage actions. */
import * as React from 'react';
import { Plus } from 'lucide-react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Alert {
  id: string;
  title: string;
  detail?: string | null;
  severity?: string;
  status?: string;
  source?: string;
  createdAt?: string;
}

const NEXT: Record<string, string> = { open: 'investigating', investigating: 'resolved', resolved: 'open', dismissed: 'open' };

export default function FraudAlertsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Alert[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [raising, setRaising] = React.useState(false);
  const [form, setForm] = React.useState({ title: '', detail: '', severity: 'medium' });

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Alert[] }>('/api/admin/security/fraud-alerts?limit=100');
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const advance = async (row: Alert) => {
    const next = NEXT[row.status ?? 'open'] ?? 'investigating';
    await call('/api/admin/security/fraud-alerts', { method: 'PATCH', body: JSON.stringify({ id: row.id, status: next }) });
    await load();
  };

  return (
    <div>
      <AdminPageHeader
        title={T('adm_fraud_t', 'Fraud & AML Alerts')}
        sub={T('adm_fraud_s', 'Deviation-guard rejections land here automatically; analysts triage open → investigating → resolved.')}
        actions={
          <MotionButton variant="primary" size="sm" onClick={() => setRaising(true)}>
            <Plus className="size-4" aria-hidden="true" /> {T('admin_raise_alert', 'Raise alert')}
          </MotionButton>
        }
      />
      <AdminTable<Alert>
        columns={[
          { key: 'title', header: 'Alert', render: (r) => (
            <span><span className="block font-semibold">{r.title}</span>
            {r.detail && <span className="block max-w-md truncate text-xs text-muted-foreground">{r.detail}</span>}</span>
          ) },
          { key: 'severity', header: 'Severity', render: (r) => <StatusBadge status={r.severity ?? 'medium'} /> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status ?? 'open'} /> },
          { key: 'source', header: 'Source', render: (r) => <span className="text-xs text-muted-foreground">{r.source ?? '—'}</span> },
          { key: '__actions', header: '', render: (r) => (
            <button
              type="button"
              onClick={() => advance(r).catch(() => {})}
              className="rounded-lg px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {T('admin_advance', 'Advance →')}
            </button>
          ) },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['title', 'detail', 'source']}
        emptyHint={T('adm_fraud_empty', 'No alerts. The FX engine files one on every deviation-guard rejection.')}
      />

      <Dialog open={raising} onOpenChange={setRaising}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>{T('admin_raise_alert', 'Raise alert')}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={T('adm_f_title', 'Title')} aria-label={T('adm_f_title', 'Title')} className="h-11 rounded-xl" />
            <Input value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} placeholder={T('adm_f_detail', 'Detail')} aria-label={T('adm_f_detail', 'Detail')} className="h-11 rounded-xl" />
            <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="h-11 rounded-xl border border-border bg-background px-3" aria-label={T('adm_f_severity', 'Severity')}>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
            </select>
            <MotionButton
              variant="primary"
              onClick={async () => {
                await call('/api/admin/security/fraud-alerts', { method: 'POST', body: JSON.stringify(form) });
                setRaising(false);
                setForm({ title: '', detail: '', severity: 'medium' });
                await load();
              }}
            >
              {T('admin_file_alert', 'File alert')}
            </MotionButton>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
