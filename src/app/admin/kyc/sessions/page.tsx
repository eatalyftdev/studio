'use client';

/**
 * Admin Didit KYC Sessions — review sessions backed by /api/admin/kyc.
 */

import React, { useState, useCallback } from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useRouter } from 'next/navigation';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import {
  CheckCircle2, XCircle, Clock, Search, ShieldCheck, AlertTriangle, RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type SessionStatus = 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';

interface KycSession {
  id: string;
  userId: string;
  providerSessionId?: string | null;
  workflowId?: string | null;
  environment?: string | null;
  providerStatus?: string | null;
  internalStatus: SessionStatus;
  tierTarget?: number | null;
  createdAt?: string | null;
  completedAt?: string | null;
  user: Record<string, unknown> | null;
}

const STATUS_COLORS: Record<SessionStatus, string> = {
  NOT_STARTED: 'bg-slate-500/10 text-slate-500 border-slate-500/20',
  PENDING: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  IN_REVIEW: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  VERIFIED: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  REJECTED: 'bg-red-500/10 text-red-600 border-red-500/20',
  EXPIRED: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
};

const STATUS_LABELS: Record<SessionStatus, string> = {
  NOT_STARTED: 'Not Started',
  PENDING: 'Pending',
  IN_REVIEW: 'In Review',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
  EXPIRED: 'Expired',
};

const TABS: { key: SessionStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'IN_REVIEW', label: 'In Review' },
  { key: 'VERIFIED', label: 'Verified' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'EXPIRED', label: 'Expired' },
];

async function fetchSessions(params: URLSearchParams): Promise<KycSession[]> {
  const res = await fetch(`/api/admin/kyc?${params.toString()}`, { cache: 'no-store', credentials: 'include' });
  if (!res.ok) return [];
  const json = await res.json().catch(() => ({ items: [] }));
  return (json.items ?? []) as KycSession[];
}

export default function AdminKycSessionsPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const { toast } = useToast();
  const router = useRouter();
  const [tab, setTab] = useState<SessionStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sessions, setSessions] = useState<KycSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<KycSession | null>(null);
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [reason, setReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (tab !== 'all') p.set('status', tab);
      if (search.trim()) p.set('userId', search.trim());
      p.set('limit', '100');
      const data = await fetchSessions(p);
      setSessions(data);
    } finally { setLoading(false); }
  }, [tab, search]);

  React.useEffect(() => { void load(); }, [load]);

  const filtered = sessions.filter(s =>
    search.trim() === '' ||
    (s.userId && s.userId.toLowerCase().includes(search.toLowerCase())) ||
    (s.user?.fullName && String(s.user.fullName).toLowerCase().includes(search.toLowerCase())) ||
    (s.user?.email && String(s.user.email).toLowerCase().includes(search.toLowerCase())),
  );

  const handleDecision = async (s: KycSession, dec: 'APPROVED' | 'REJECTED', rejReason: string) => {
    setProcessing(true);
    try {
      const res = await fetch('/api/admin/kyc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId: s.id, decision: dec, reason: rejReason }),
      });
      if (!res.ok) throw new Error('Review failed');
      await res.json();
      toast({ title: dec === 'APPROVED' ? 'Approved' : 'Rejected', description: `Session ${s.id.slice(0, 8)} updated.` });
      setSelected(null);
      setReason('');
      void load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally { setProcessing(false); }
  };

  if (isChecking) return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-4"><RefreshCw className="size-8 animate-spin text-primary" /><p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Verifying Access</p></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-500/10"><ShieldCheck size={22} className="text-blue-500" /></div>
          <div>
            <h1 className="text-2xl font-black">KYC Sessions</h1>
            <p className="text-sm text-muted-foreground">Didit identity verification sessions</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex gap-1.5 p-1 rounded-xl bg-secondary/50 w-fit">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)} className={cn('px-3 py-1.5 rounded-lg text-xs font-bold transition-colors', tab === t.key ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground')}>{t.label}</button>
            ))}
          </div>
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by UID, name or email…" className="pl-8 h-9 text-sm" />
          </div>
          <Button onClick={() => void load()} size="sm" className="h-9"><RefreshCw size={16} className="mr-2" /> Refresh</Button>
        </div>

        <div className="rounded-2xl border border-border/50 overflow-hidden bg-card">
          {loading ? (
            <div className="flex justify-center py-12"><RefreshCw className="size-8 animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground text-sm">No sessions found.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-secondary/30">
                <tr>
                  {['Session ID', 'User', 'Provider Status', 'Internal Status', 'Tier', 'Created', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="border-t border-border/30 hover:bg-secondary/20 transition-colors">
                    <td className="px-4 py-3 font-mono text-[10px] font-bold text-muted-foreground">#{s.id.slice(0, 8)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{String((s.user?.fullName as string) ?? s.userId.slice(0, 12))}…</div>
                      <div className="text-xs text-muted-foreground font-mono">{s.userId}</div>
                      {(s.user?.email as string) && <div className="text-xs text-muted-foreground capitalize">{String(s.user?.email)}</div>}
                    </td>
                    <td className="px-4 py-3 capitalize text-muted-foreground text-xs">{s.providerStatus || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold capitalize', STATUS_COLORS[s.internalStatus])}>
                        {STATUS_LABELS[s.internalStatus]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{s.tierTarget ?? '—'}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{s.createdAt ? format(new Date(s.createdAt), 'MMM d, HH:mm') : '—'}</td>
                    <td className="px-4 py-3">
                      <Button size="sm" variant="outline" onClick={() => { setSelected(s); setDecision('APPROVED'); setReason(''); }} disabled={s.internalStatus !== 'PENDING' && s.internalStatus !== 'IN_REVIEW'} className="h-7 text-xs w-full">
                        Review
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Dialog open={!!selected} onOpenChange={v => { if (!v) setSelected(null); setDecision('APPROVED'); setReason(''); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Review Session — {selected?.id.slice(0, 8)}…</DialogTitle>
            <DialogDescription>User: {selected?.userId}</DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Provider Status</p><p className="text-sm capitalize">{selected.providerStatus || '—'}</p></div>
                <div><p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Internal Status</p><p className="text-sm capitalize">{STATUS_LABELS[selected.internalStatus]}</p></div>
                <div><p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Tier Target</p><p className="text-sm">{selected.tierTarget ?? '—'}</p></div>
                <div><p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-0.5">Environment</p><p className="text-sm">{selected.environment || '—'}</p></div>
              </div>
              <div className="space-y-2">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Decision</p>
                <div className="flex gap-2">
                  <button onClick={() => setDecision('APPROVED')} className={cn('flex-1 py-2 rounded-lg text-sm font-bold transition-colors', decision === 'APPROVED' ? 'bg-emerald-600 text-white' : 'bg-secondary text-foreground hover:bg-secondary/80')}>Approve</button>
                  <button onClick={() => setDecision('REJECTED')} className={cn('flex-1 py-2 rounded-lg text-sm font-bold transition-colors', decision === 'REJECTED' ? 'bg-destructive text-white' : 'bg-secondary text-foreground hover:bg-secondary/80')}>Reject</button>
                </div>
              </div>
              {decision === 'REJECTED' && (
                <div className="space-y-2">
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Reason (required)</p>
                  <Input value={reason} onChange={e => setReason(e.target.value)} placeholder="Explain why…" className="h-9 text-sm" />
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setSelected(null)} className="flex-1">Cancel</Button>
                <Button onClick={() => void handleDecision(selected, decision, reason)} disabled={processing || (decision === 'REJECTED' && !reason.trim())} className="flex-1">
                  {decision === 'APPROVED' ? <CheckCircle2 size={15} className="mr-1.5" /> : <XCircle size={15} className="mr-1.5" />} Confirm
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
