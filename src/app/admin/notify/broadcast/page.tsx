'use client';

/** /admin/notify/broadcast — campaigns with targeting + test send (notifications:broadcast). */
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

const ROLES = ['customer', 'rider', 'driver', 'delivery_agent', 'agent', 'vendor', 'admin', 'dispatch', 'handyman', 'nanny', 'creator', 'realtor'];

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

export default function NotifyBroadcastPage() {
  const { toast } = useToast();
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [deepLink, setDeepLink] = React.useState('');
  const [roles, setRoles] = React.useState<string[]>(['customer']);
  const [country, setCountry] = React.useState('');
  const [city, setCity] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<string | null>(null);
  const [testUid, setTestUid] = React.useState('');

  const toggleRole = (r: string) =>
    setRoles((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const send = async () => {
    if (!title.trim() || !body.trim() || roles.length === 0) {
      toast({ title: 'Missing fields', description: 'Title, body, and ≥1 role required.', variant: 'destructive' });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const j = await authed('/api/admin/notify/broadcast', { method: 'POST' }, {
        title: title.trim(),
        body: body.trim(),
        deepLink: deepLink.trim() || undefined,
        audience: {
          roles,
          ...(country.trim() ? { country: country.trim().toUpperCase() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
        },
      });
      setResult(`Campaign ${String(j.campaign).slice(0, 8)}… — ${j.recipients} recipients, ${j.delivered} delivered.`);
      toast({ title: 'Broadcast sent', description: `${j.delivered}/${j.recipients} delivered.` });
    } catch (e: unknown) {
      toast({ title: 'Send failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const testSend = async () => {
    if (!testUid.trim()) return;
    try {
      await authed('/api/notifications/test', { method: 'POST' }, { userId: testUid.trim(), event: 'system.announcement', entityId: 'test' });
      toast({ title: 'Test sent', description: testUid });
    } catch (e: unknown) {
      toast({ title: 'Test failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    }
  };

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-3xl font-black uppercase tracking-tighter">Broadcast</h2>
        <p className="mt-1 text-sm font-medium uppercase tracking-widest text-muted-foreground">Role · city · country targeting · max 500 · audited</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Audience</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {ROLES.map((r) => (
              <button key={r} onClick={() => toggleRole(r)}
                className={`h-10 rounded-xl px-3 text-[11px] font-bold uppercase ${roles.includes(r) ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                {r}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder="Country (CM)" maxLength={2} className="h-11" />
            <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City (Douala)" maxLength={80} className="h-11" />
            <Input value={deepLink} onChange={(e) => setDeepLink(e.target.value)} placeholder="Deep link (/orders/…)" maxLength={300} className="h-11" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Message</CardTitle>
          <CardDescription>Server-rendered in EN/FR per recipient locale.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" maxLength={120} className="h-11" />
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Body" maxLength={500} className="min-h-[90px]" />
          <Button disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send broadcast'}</Button>
          {result && <p role="status" className="text-sm">{result}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Test send</CardTitle>
          <CardDescription>Real fan-out to one user/device (salted dedupe).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Input value={testUid} onChange={(e) => setTestUid(e.target.value)} placeholder="User UID" maxLength={128} className="h-11 w-72" />
          <Button variant="outline" onClick={testSend}>Send test</Button>
        </CardContent>
      </Card>
    </div>
  );
}
