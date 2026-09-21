'use client';

/** /admin/notify/sounds — Sound Library (notifications:manage). ≤500KB mp3/wav/ogg. */
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';

interface Sound {
  id: string;
  name: string;
  url: string;
  contentType: string;
  sizeBytes: number;
  durationSec?: number | null;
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

export default function NotifySoundsPage() {
  const { toast } = useToast();
  const [sounds, setSounds] = React.useState<Sound[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [name, setName] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const j = await authed('/api/admin/notify/sounds');
      setSounds((j.sounds ?? []) as Sound[]);
    } catch (e: unknown) {
      toast({ title: 'Load failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const upload = async (file: File) => {
    if (!name.trim()) {
      toast({ title: 'Name required', description: 'Give the sound a name first.', variant: 'destructive' });
      return;
    }
    if (file.size > 500 * 1024) {
      toast({ title: 'Too large', description: 'Max 500KB.', variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const b64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result ?? '').split(',')[1] ?? '');
        r.onerror = () => reject(new Error('Read failed.'));
        r.readAsDataURL(file);
      });
      await authed('/api/admin/notify/sounds', { method: 'POST' }, {
        name: name.trim(),
        dataBase64: b64,
        contentType: file.type,
      });
      setName('');
      toast({ title: 'Sound uploaded', description: file.name });
      await load();
    } catch (e: unknown) {
      toast({ title: 'Upload failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this sound? Routing rules referencing it fall back to default.')) return;
    try {
      await authed(`/api/admin/notify/sounds?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      await load();
    } catch (e: unknown) {
      toast({ title: 'Delete failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-3xl font-black uppercase tracking-tighter">Sound Library</h2>
        <p className="mt-1 text-sm font-medium uppercase tracking-widest text-muted-foreground">mp3 / wav / ogg · ≤500KB · assigned per event in Settings</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Upload</CardTitle>
          <CardDescription>Dispatch urgent loops stream these; Expo plays the assigned filename.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="siren.mp3" maxLength={60} className="h-11 w-52" />
          <label htmlFor="sound-file" className="inline-flex h-11 cursor-pointer items-center rounded-xl bg-primary px-5 text-sm font-bold text-white">
            {busy ? 'Uploading…' : 'Choose file'}
          </label>
          <input id="sound-file" type="file" accept="audio/mpeg,audio/wav,audio/ogg" className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
        </CardContent>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        {sounds.map((s) => (
          <Card key={s.id}>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.contentType} · {Math.round(s.sizeBytes / 1024)}KB</p>
              </div>
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <audio controls preload="none" src={s.url} className="h-10 w-44" />
              <Button variant="outline" size="sm" onClick={() => remove(s.id)}>Delete</Button>
            </CardContent>
          </Card>
        ))}
      </div>
      {sounds.length === 0 && <p className="text-sm text-muted-foreground">Library empty — upload the dispatch siren first.</p>}
    </div>
  );
}
