'use client';

/**
 * Admin Job Queues — combined Handyman (FixHub) + Nanny (LyftCare) queue
 * backed by /api/admin/jobs.
 */

import React, { useState, useCallback, useEffect } from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Wrench, Baby, RefreshCw, Clock, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type Vertical = 'handyman' | 'nanny';
type JobStatus = 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';

interface Job {
  id: string;
  vertical: Vertical;
  userId: string;
  providerId: string | null;
  category: string | null;
  status: JobStatus;
  scheduledAt: any;
  cost: number | null;
  address: string | null;
  provider: Record<string, unknown> | null;
}

const VERTICALS: { key: Vertical; label: string; icon: any }[] = [
  { key: 'handyman', label: 'FixHub (Handyman)', icon: Wrench },
  { key: 'nanny', label: 'LyftCare (Nanny)', icon: Baby },
];

const STATUS_COLORS: Record<JobStatus, string> = {
  requested: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
  accepted: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  in_progress: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  completed: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  cancelled: 'bg-destructive/10 text-destructive border-destructive/20',
};

async function fetchJobs(params: URLSearchParams): Promise<{ items: Job[]; vertical: Vertical }> {
  const res = await fetch(`/api/admin/jobs?${params.toString()}`, { cache: 'no-store', credentials: 'include' });
  if (!res.ok) return { items: [], vertical: 'handyman' };
  return res.json().catch(() => ({ items: [], vertical: 'handyman' }));
}

async function patchJob(id: string, vertical: Vertical, status: JobStatus): Promise<void> {
  const res = await fetch('/api/admin/jobs', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ id, vertical, status }),
  });
  if (!res.ok) throw new Error('Failed to update job');
}

export default function JobQueuesPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const { toast } = useToast();
  const [vertical, setVertical] = useState<Vertical>('handyman');
  const [status, setStatus] = useState<JobStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<{ id: string; vertical: Vertical } | null>(null);
  const [newStatus, setNewStatus] = useState<JobStatus>('accepted');
  const [processing, setProcessing] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      p.set('vertical', vertical);
      if (status !== 'all') p.set('status', status);
      if (search.trim()) p.set('userId', search.trim());
      p.set('limit', '100');
      const data = await fetchJobs(p);
      setJobs(data.items);
    } finally { setLoading(false); }
  }, [vertical, status, search]);

  useEffect(() => { void load(); }, [load]);

  const filtered = jobs.filter(j =>
    search.trim() === '' ||
    j.userId.toLowerCase().includes(search.toLowerCase()) ||
    (j.provider?.fullName && String(j.provider.fullName).toLowerCase().includes(search.toLowerCase())) ||
    (j.provider?.email && String(j.provider.email).toLowerCase().includes(search.toLowerCase())),
  );

  const handleStatusChange = async (job: Job, nextStatus: JobStatus) => {
    setProcessing((prev) => new Set([...prev, job.id]));
    try {
      await patchJob(job.id, job.vertical, nextStatus);
      toast({ title: 'Updated', description: `Job ${job.id.slice(0, 8)} → ${nextStatus}.` });
      void load();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally {
      setProcessing((prev) => { const n = new Set(prev); n.delete(job.id); return n; });
    }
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
          <div className="p-2.5 rounded-xl bg-amber-500/10"><Clock size={22} className="text-amber-500" /></div>
          <div>
            <h1 className="text-2xl font-black">Job Queues</h1>
            <p className="text-sm text-muted-foreground">Handyman & Nanny service job management</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex gap-1.5 p-1 rounded-xl bg-secondary/50 w-fit">
            {VERTICALS.map(v => (
              <button key={v.key} onClick={() => { setVertical(v.key); setStatus('all'); }} className={cn('px-3 py-1.5 rounded-lg text-xs font-bold transition-colors', vertical === v.key ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {v.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1 p-1 rounded-xl bg-secondary/50 w-fit">
            {([ 'all', 'requested', 'accepted', 'in_progress', 'completed', 'cancelled' ] as const).map(s => (
              <button key={s} onClick={() => setStatus(s === 'all' ? 'all' : s)} className={cn('px-3 py-1.5 rounded-lg text-xs font-bold transition-colors', status === s ? 'bg-background shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {s === 'all' ? 'All' : s.replace('_', ' ')}
              </button>
            ))}
          </div>
          <div className="relative flex-1 max-w-xs">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by customer or provider…" className="pl-8 h-9 text-sm" />
          </div>
          <Button onClick={() => void load()} size="sm" className="h-9"><RefreshCw size={16} className="mr-2" /> Refresh</Button>
        </div>

        <div className="rounded-2xl border border-border/50 overflow-hidden bg-card">
          {loading ? (
            <div className="flex justify-center py-12"><RefreshCw className="size-8 animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground text-sm">No jobs found.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-secondary/30">
                <tr>
                  {['Job ID', 'Customer', 'Provider', 'Segment', 'Status', 'Scheduled', 'Value', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-bold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((j) => (
                  <tr key={j.id} className="border-t border-border/30 hover:bg-secondary/20 transition-colors">
                    <td className="px-4 py-3 font-mono text-[10px] font-bold text-muted-foreground">#{j.id.slice(0, 8)}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-muted-foreground font-mono">{j.userId.slice(0, 12)}…</div>
                    </td>
                    <td className="px-4 py-3">
                      {j.provider ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-foreground truncate max-w-[120px]">{String(j.provider.fullName || j.providerId?.slice(0, 8))}</span>
                        </div>
                      ) : (
                        <div className="text-xs text-muted-foreground font-mono">{j.providerId?.slice(0, 8) || '—'}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 capitalize text-muted-foreground text-xs">{j.category || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold capitalize', STATUS_COLORS[j.status])}>
                        {j.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{j.scheduledAt ? format(new Date(j.scheduledAt), 'MMM d, HH:mm') : '—'}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">{j.cost != null ? `₣${j.cost.toLocaleString()}` : '—'}</td>
                    <td className="px-4 py-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full" disabled={processing.has(j.id)}>
                            <MoreHorizontal className={cn('h-4 w-4', processing.has(j.id) ? 'animate-spin' : '')} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-xl p-2 shadow-2xl">
                          <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Change Status</DropdownMenuLabel>
                          {([ 'requested', 'accepted', 'in_progress', 'completed', 'cancelled' ] as const).map(s => (
                            <DropdownMenuItem
                              key={s}
                              onSelect={() => void handleStatusChange(j, s)}
                              disabled={j.status === s || processing.has(j.id)}
                              className={cn(j.status === s ? 'text-muted-foreground' : '', s === 'completed' ? 'text-green-500 font-bold' : '', s === 'cancelled' ? 'text-destructive font-bold' : '')}
                            >
                              {s.replace('_', ' ')}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem className="text-xs text-destructive" onSelect={() => { setEditing({ id: j.id, vertical: j.vertical }); setNewStatus(j.status); }}>
                            Custom…
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => setEditing(null)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={e => e.stopPropagation()} />
          <div className="relative bg-card p-6 rounded-2xl border border-border/50 shadow-xl w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold mb-4">Set Job Status</h2>
            <div className="space-y-3">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">New status</label>
              <select value={newStatus} onChange={e => setNewStatus(e.target.value as JobStatus)} className="w-full h-9 rounded-lg border border-border/50 bg-background text-sm p-2">
                {([ 'requested', 'accepted', 'in_progress', 'completed', 'cancelled' ] as const).map(s => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
            </div>
            <div className="mt-6 flex gap-2">
              <Button variant="outline" onClick={() => setEditing(null)} className="flex-1">Cancel</Button>
              <Button onClick={() => { void handleStatusChange({ id: editing.id, vertical: editing.vertical, status: newStatus } as Job, newStatus); setEditing(null); }} className="flex-1">Save</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
