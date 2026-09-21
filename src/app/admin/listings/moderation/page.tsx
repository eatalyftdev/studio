'use client';

/** /admin/listings/moderation — approve/reject/flag queue (reason-gated). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface Row {
  id: string;
  title: string;
  kind: string;
  status: string;
  price_minor: number;
  currency: string;
  city_name: string;
  country_code: string;
  owner_uid: string;
  rejection_reason: string | null;
  created_at: string;
  photos: Array<{ url: string }>;
}

export default function ModerationPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState('pending_review');
  const [reason, setReason] = React.useState<Record<string, string>>({});
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ items: Row[] }>(`/api/admin/listings/queue?status=${status}&limit=100`);
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, status]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const decide = async (id: string, decision: 'approve' | 'reject' | 'flag') => {
    const r = reason[id]?.trim() ?? '';
    if (decision === 'reject' && r.length < 3) {
      setNotice('Rejecting requires a reason (visible to the realtor).');
      return;
    }
    setNotice(null);
    try {
      await call('/api/admin/listings/queue', { method: 'POST', body: JSON.stringify({ id, decision, reason: r || undefined }) });
      setNotice(`Listing ${decision}d.`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div>
      <AdminPageHeader
        title="Listing Moderation"
        sub="Approve to go live, reject with a realtor-visible reason, or flag duplicates and suspicious posts."
        actions={
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Queue" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
            <option value="pending_review">Pending review</option>
            <option value="flagged">Flagged (incl. auto-duplicates)</option>
            <option value="rejected">Rejected</option>
            <option value="live">Live (audit)</option>
          </select>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <AdminTable<Row>
        columns={[
          { key: 'title', header: 'Listing', render: (r) => (
            <span><span className="block font-semibold">{r.title}</span>
            <span className="block text-xs text-muted-foreground">{r.kind} · {r.city_name} · {r.country_code} · {Number(r.price_minor).toLocaleString()} {r.currency}</span>
            {r.rejection_reason && <span className="block text-xs text-error">{r.rejection_reason}</span>}</span>
          ) },
          { key: 'owner_uid', header: 'Owner', render: (r) => <span className="font-mono text-xs">{r.owner_uid.slice(0, 8)}…</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'created_at', header: 'Submitted', render: (r) => <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span> },
          {
            key: '__review', header: 'Review', render: (r) => (
              <span className="flex flex-col gap-1">
                <Input
                  value={reason[r.id] ?? ''}
                  onChange={(e) => setReason({ ...reason, [r.id]: e.target.value })}
                  placeholder="Reason (for reject)"
                  aria-label={`Reason for ${r.title}`}
                  className="h-9 w-44 rounded-lg text-xs"
                />
                <span className="flex gap-1">
                  <MotionButton variant="success" size="sm" onClick={() => decide(r.id, 'approve')}>✓</MotionButton>
                  <MotionButton variant="destructive" size="sm" onClick={() => decide(r.id, 'reject')}>✗</MotionButton>
                  <MotionButton variant="outline" size="sm" onClick={() => decide(r.id, 'flag')}>Flag</MotionButton>
                </span>
              </span>
            ),
          },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['title', 'city_name', 'owner_uid']}
        emptyHint="Queue is clear."
      />
    </div>
  );
}
