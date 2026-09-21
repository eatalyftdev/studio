'use client';

/** /admin/notify/settings — routing matrix + escalation timers (notifications:manage). */
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';

const CHANNELS = ['inapp', 'webpush', 'expo', 'fcm', 'whatsapp', 'email', 'sms'];
const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

interface Rule {
  channels?: string[];
  priority?: string;
  category?: string;
  roles?: string[];
  bypassQuietHours?: boolean;
  sound?: string;
  escalateAfterMin?: number;
}

interface Row {
  event: string;
  defaults: Rule | null;
  override: Rule | null;
}

async function authed(path: string, init?: RequestInit, body?: unknown) {
  const { firebaseAuth: auth } = await import('@/lib/firebase/client');
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) throw new Error('Sign in to continue.');
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}), Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || json.error || `HTTP ${res.status}`);
  return json;
}

export default function NotifySettingsPage() {
  const { toast } = useToast();
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [drafts, setDrafts] = React.useState<Record<string, Rule>>({});
  const [busy, setBusy] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const j = await authed('/api/admin/notify/routing');
      setRows((j.events ?? []) as Row[]);
    } catch (e: unknown) {
      toast({ title: 'Load failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const draftOf = (row: Row): Rule => drafts[row.event] ?? { ...(row.override ?? row.defaults ?? {}) };

  const set = (event: string, patch: Partial<Rule>) =>
    setDrafts((d) => ({ ...d, [event]: { ...(d[event] ?? {}), ...patch } }));

  const save = async (row: Row) => {
    setBusy(row.event);
    try {
      await authed('/api/admin/notify/routing', { method: 'PUT' }, { event: row.event, rule: draftOf(row) });
      toast({ title: 'Routing saved', description: row.event });
      setDrafts((d) => {
        const next = { ...d };
        delete next[row.event];
        return next;
      });
      await load();
    } catch (e: unknown) {
      toast({ title: 'Save failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const reset = async (row: Row) => {
    setBusy(row.event);
    try {
      await authed(`/api/admin/notify/routing?event=${encodeURIComponent(row.event)}`, { method: 'DELETE' });
      setDrafts((d) => {
        const next = { ...d };
        delete next[row.event];
        return next;
      });
      await load();
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-3xl font-black uppercase tracking-tighter">Notification Settings</h2>
        <p className="mt-1 text-sm font-medium uppercase tracking-widest text-muted-foreground">Routing matrix · escalation · sounds</p>
      </div>
      {rows.map((row) => {
        const d = draftOf(row);
        const dirty = JSON.stringify(d) !== JSON.stringify(row.override ?? row.defaults ?? {});
        return (
          <Card key={row.event}>
            <CardHeader>
              <CardTitle className="font-mono text-sm">{row.event}</CardTitle>
              <CardDescription>
                {d.category ?? row.defaults?.category} · roles: {(d.roles ?? []).join(', ') || 'explicit targets only'}
                {row.override ? ' · overridden' : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {CHANNELS.map((c) => {
                  const on = (d.channels ?? []).includes(c);
                  return (
                    <button
                      key={c}
                      onClick={() => set(row.event, { channels: on ? (d.channels ?? []).filter((x) => x !== c) : [...(d.channels ?? []), c] })}
                      className={`h-10 rounded-xl px-3 text-[11px] font-bold uppercase ${on ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-[11px] font-bold uppercase">Priority
                  <select value={d.priority ?? 'normal'} onChange={(e) => set(row.event, { priority: e.target.value })}
                    className="ml-2 h-10 rounded-xl border border-border bg-background px-2">
                    {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="text-[11px] font-bold uppercase">Sound
                  <Input value={d.sound ?? ''} onChange={(e) => set(row.event, { sound: e.target.value || undefined })}
                    placeholder="siren.mp3 (Expo)" className="ml-2 h-10 w-44" />
                </label>
                {row.event === 'order.placed' && (
                  <label className="text-[11px] font-bold uppercase">Escalate after (min)
                    <Input type="number" min={1} max={120} value={d.escalateAfterMin ?? 5}
                      onChange={(e) => set(row.event, { escalateAfterMin: Number(e.target.value) || 5 })}
                      className="ml-2 h-10 w-20" />
                  </label>
                )}
                <label className="flex h-11 items-center gap-2 text-[11px] font-bold uppercase">
                  <input type="checkbox" checked={d.bypassQuietHours ?? false}
                    onChange={(e) => set(row.event, { bypassQuietHours: e.target.checked })} className="size-5" />
                  Quiet bypass
                </label>
                <span className="flex-1" />
                {row.override && (
                  <Button variant="outline" size="sm" disabled={busy === row.event} onClick={() => reset(row)}>Reset</Button>
                )}
                <Button size="sm" disabled={busy === row.event || !dirty} onClick={() => save(row)}>
                  {busy === row.event ? 'Saving…' : 'Save'}
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
