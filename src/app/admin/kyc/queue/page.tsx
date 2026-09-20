'use client';

/**
 * /admin/kyc/queue — verification queue (Phase 5).
 * Filters: status, tier, issuing country, updated range. IN_REVIEW rows
 * highlighted. Row click → session detail. Reads are audit-logged server-side.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, StatusBadge } from '@/components/admin/admin-ui';

interface QueueItem {
  userId: string;
  status: string;
  tier: number;
  attempts: number;
  verifiedAt: string | null;
  rejectedReasonCode: string | null;
  updatedAt: string;
  session: {
    id: string;
    provider_session_id: string;
    workflow_id: string;
    environment: string;
    provider_status: string | null;
    tier_target: number;
    created_at: string;
  } | null;
  result: {
    document_type: string | null;
    issuing_country: string | null;
    liveness_pass: boolean | null;
    face_match_pass: boolean | null;
    ip_check_pass: boolean | null;
    aml_pass: boolean | null;
    address_pass: boolean | null;
  } | null;
}

const STATUSES = ['', 'PENDING', 'IN_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED', 'NOT_STARTED'];

function flag(v: boolean | null): string {
  if (v === true) return '✓';
  if (v === false) return '✗';
  return '·';
}

export default function KycQueuePage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [rows, setRows] = React.useState<QueueItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState('IN_REVIEW');
  const [tier, setTier] = React.useState('');
  const [country, setCountry] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams({ limit: '200' });
      if (status) q.set('status', status);
      if (tier) q.set('tier', tier);
      if (country.trim()) q.set('country', country.trim().toUpperCase());
      const j = await call<{ items: QueueItem[] }>(`/api/admin/kyc/queue?${q}`);
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, status, tier, country]);

  React.useEffect(() => {
    const t = window.setTimeout(() => load().catch(() => {}), 300);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title="KYC Queue"
        sub="Filter by status, tier, issuing country. IN_REVIEW needs a human first."
        actions={
          <>
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s === '' ? 'All statuses' : s}</option>
              ))}
            </select>
            <select value={tier} onChange={(e) => setTier(e.target.value)} aria-label="Tier" className="h-11 rounded-xl border border-border bg-background px-3 text-sm">
              <option value="">All tiers</option>
              <option value="0">Tier 0</option>
              <option value="1">Tier 1</option>
              <option value="2">Tier 2</option>
            </select>
            <input
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="Country (CM)"
              aria-label="Issuing country"
              maxLength={2}
              className="h-11 w-28 rounded-xl border border-border bg-background px-3 text-sm uppercase"
            />
          </>
        }
      />
      <AdminTable<QueueItem & { id: string }>
        columns={[
          { key: 'userId', header: 'User', render: (r) => <span className="font-mono text-xs">{r.userId.slice(0, 12)}…</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'tier', header: 'Tier', render: (r) => <span className="font-bold">T{r.tier}</span> },
          {
            key: 'checks', header: 'L·F·IP·AML·Ad', render: (r) => (
              <span className="font-mono text-xs text-muted-foreground" title="liveness, face, ip, aml, address">
                {r.result ? [r.result.liveness_pass, r.result.face_match_pass, r.result.ip_check_pass, r.result.aml_pass, r.result.address_pass].map(flag).join(' ') : '—'}
              </span>
            ),
          },
          { key: 'country', header: 'Doc', render: (r) => <span className="text-xs">{r.result ? `${r.result.document_type ?? '?'} · ${r.result.issuing_country ?? '?'}` : '—'}</span> },
          { key: 'env', header: 'Env', render: (r) => <span className="text-xs text-muted-foreground">{r.session?.environment ?? '—'}</span> },
          {
            key: '__open', header: '', render: (r) => (
              r.session ? (
                <Link
                  href={`/admin/kyc/sessions/${r.session.id}`}
                  className="rounded-lg px-2 py-1 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  Open →
                </Link>
              ) : <span className="text-xs text-muted-foreground">no session</span>
            ),
          },
        ]}
        rows={rows.map((r) => ({ ...r, id: r.userId }))}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['userId', 'status']}
        emptyHint="Empty for these filters. New verifications land here in PENDING."
      />
    </div>
  );
}
