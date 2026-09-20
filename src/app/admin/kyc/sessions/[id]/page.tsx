'use client';

/**
 * /admin/kyc/sessions/[id] — session detail (Phase 5).
 * Timeline, provider status, check flags, attempts, console lookup hint,
 * manual approve/decline with required reason. View + decision audited.
 */
import * as React from 'react';
import { useParams } from 'next/navigation';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

interface Detail {
  profile: { user_id: string; status: string; tier: number; attempts: number; verified_at: string | null; rejected_reason_code: string | null } | null;
  session: { id: string; user_id: string; provider: string; provider_session_id: string; workflow_id: string; environment: string; provider_status: string | null; internal_status: string; tier_target: number; created_at: string; completed_at: string | null };
  results: Array<{ document_type: string | null; issuing_country: string | null; liveness_pass: boolean | null; face_match_pass: boolean | null; ip_check_pass: boolean | null; aml_pass: boolean | null; address_pass: boolean | null; is_current: boolean; retained_until: string | null; created_at: string }>;
  webhookEvents: Array<{ event_id: string; signature_valid: boolean; processed_at: string | null; received_at: string }>;
  reviews: Array<{ decision: string; reason: string; actor_id: string; created_at: string }>;
  timeline: Array<{ at: string | null; kind: string; label: string }>;
  consoleHint: string;
}

const card = 'rounded-2xl border border-border bg-card p-5';
const h2 = 'mb-3 text-base font-bold text-foreground';

function Check({ label, value }: { label: string; value: boolean | null }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-bold">{value === true ? '✓ Pass' : value === false ? '✗ Fail' : '· n/a'}</span>
    </div>
  );
}

export default function KycSessionPage() {
  const params = useParams<{ id: string }>();
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const [data, setData] = React.useState<Detail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState('');
  const [working, setWorking] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await call<Detail>(`/api/admin/kyc/sessions/${params.id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, params.id]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const decide = async (decision: 'APPROVED' | 'DECLINED') => {
    if (reason.trim().length < 5) {
      setNotice('A reason (min 5 characters) is required for every manual decision.');
      return;
    }
    setWorking(true);
    setNotice(null);
    try {
      const j = await call<{ status: string; tier: number }>('/api/admin/kyc/review', {
        method: 'POST',
        body: JSON.stringify({ userId: data?.profile?.user_id, sessionId: params.id, decision, reason: reason.trim() }),
      });
      setNotice(`Decision recorded: ${decision} → ${j.status} (tier ${j.tier}).`);
      setReason('');
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="h-56 animate-pulse rounded-2xl bg-muted" />
          <div className="h-56 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div>
        <AdminPageHeader title="Session" sub={error ?? 'Not found'} />
        <MotionButton variant="outline" size="sm" onClick={load}>Retry</MotionButton>
      </div>
    );
  }

  const current = data.results.find((r) => r.is_current);

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title={`Session ${data.session.provider_session_id.slice(0, 12)}…`}
        sub={`User ${data.session.user_id.slice(0, 12)}… · ${data.session.environment} · target tier ${data.session.tier_target}`}
      />
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={card}>
          <h2 className={h2}>Status</h2>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Internal</span><StatusBadge status={data.session.internal_status} /></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Provider</span><span className="font-mono text-xs">{data.session.provider_status ?? '—'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Profile</span><StatusBadge status={data.profile?.status ?? '?'} /></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Tier</span><span className="font-bold">T{data.profile?.tier ?? 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Attempts</span><span>{data.profile?.attempts ?? 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Console lookup</span><span className="max-w-[220px] truncate font-mono text-xs" title={data.consoleHint}>{data.consoleHint}</span></div>
          </div>

          <h2 className={`${h2} mt-5`}>Manual decision</h2>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (required, audited)"
            aria-label="Decision reason"
            maxLength={500}
            className="h-11 rounded-xl"
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <MotionButton variant="success" loading={working} onClick={() => decide('APPROVED')}>
              Approve
            </MotionButton>
            <MotionButton variant="destructive" loading={working} onClick={() => decide('DECLINED')}>
              Decline
            </MotionButton>
          </div>
        </div>

        <div className={card}>
          <h2 className={h2}>Check results {current ? '' : '(none yet)'}</h2>
          {current ? (
            <>
              <p className="mb-2 text-sm text-muted-foreground">
                {current.document_type ?? 'Unknown document'} · {current.issuing_country ?? '??'}
                {current.retained_until && <span> · retained until {new Date(current.retained_until).toLocaleDateString()}</span>}
              </p>
              <Check label="Liveness" value={current.liveness_pass} />
              <Check label="Face match" value={current.face_match_pass} />
              <Check label="IP analysis" value={current.ip_check_pass} />
              <Check label="AML / sanctions" value={current.aml_pass} />
              <Check label="Proof of address" value={current.address_pass} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No decision payload stored for this session yet.</p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Names, DOBs, images and selfies never leave the provider.</p>
        </div>
      </div>

      <div className={card}>
        <h2 className={h2}>Timeline</h2>
        <ol className="space-y-2">
          {data.timeline.map((t, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="w-40 shrink-0 text-xs text-muted-foreground">{t.at ? new Date(t.at).toLocaleString() : '—'}</span>
              <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase">{t.kind}</span>
              <span>{t.label}</span>
            </li>
          ))}
          {data.timeline.length === 0 && <li className="text-sm text-muted-foreground">Empty.</li>}
        </ol>
      </div>

      <div className={card}>
        <h2 className={h2}>Review history ({data.reviews.length})</h2>
        {data.reviews.length === 0 ? (
          <p className="text-sm text-muted-foreground">No manual decisions yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.reviews.map((r, i) => (
              <li key={i} className="flex flex-wrap gap-2">
                <StatusBadge status={r.decision} />
                <span className="text-muted-foreground">{r.reason}</span>
                <span className="ml-auto font-mono text-xs text-muted-foreground">{r.actor_id.slice(0, 8)} · {new Date(r.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
