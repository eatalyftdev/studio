'use client';

/** /admin/notify/templates — EN/FR template overrides (notifications:manage). */
import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';

interface Tpl {
  en: { title: string; body: string };
  fr: { title: string; body: string };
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

const BLANK: Tpl = { en: { title: '', body: '' }, fr: { title: '', body: '' } };

export default function NotifyTemplatesPage() {
  const { toast } = useToast();
  const [events, setEvents] = React.useState<string[]>([]);
  const [stored, setStored] = React.useState<Record<string, Tpl>>({});
  const [drafts, setDrafts] = React.useState<Record<string, Tpl>>({});
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [routing, tpl] = await Promise.all([
        authed('/api/admin/notify/routing'),
        authed('/api/admin/notify/templates'),
      ]);
      setEvents(((routing.events ?? []) as Array<{ event: string }>).map((e) => e.event));
      setStored((tpl.templates ?? {}) as Record<string, Tpl>);
    } catch (e: unknown) {
      toast({ title: 'Load failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const draftOf = (event: string): Tpl => drafts[event] ?? stored[event] ?? BLANK;
  const set = (event: string, locale: 'en' | 'fr', field: 'title' | 'body', value: string) =>
    setDrafts((d) => ({ ...d, [event]: { ...draftOf(event), [locale]: { ...draftOf(event)[locale], [field]: value } } }));

  const save = async (event: string) => {
    setBusy(event);
    try {
      const d = draftOf(event);
      await authed('/api/admin/notify/templates', { method: 'PUT' }, { event, en: d.en, fr: d.fr });
      toast({ title: 'Template saved', description: event });
      setDrafts((x) => {
        const next = { ...x };
        delete next[event];
        return next;
      });
      await load();
    } catch (e: unknown) {
      toast({ title: 'Save failed', description: e instanceof Error ? e.message : '', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="w-full space-y-6">
      <div>
        <h2 className="text-3xl font-black uppercase tracking-tighter">Templates</h2>
        <p className="mt-1 text-sm font-medium uppercase tracking-widest text-muted-foreground">
          EN/FR overrides · {'{{var}}'} interpolation · empty clears to built-in
        </p>
      </div>
      {events.map((event) => {
        const d = draftOf(event);
        const dirty = JSON.stringify(d) !== JSON.stringify(stored[event] ?? BLANK);
        return (
          <Card key={event}>
            <CardHeader>
              <CardTitle className="font-mono text-sm">{event}</CardTitle>
              <CardDescription>{stored[event] ? 'overridden' : 'using built-in'}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {(['en', 'fr'] as const).map((locale) => (
                <div key={locale} className="space-y-2">
                  <p className="text-[11px] font-black uppercase">{locale}</p>
                  <Input value={d[locale].title} onChange={(e) => set(event, locale, 'title', e.target.value)}
                    placeholder="Title" maxLength={160} className="h-11" />
                  <Textarea value={d[locale].body} onChange={(e) => set(event, locale, 'body', e.target.value)}
                    placeholder="Body" maxLength={500} className="min-h-[72px]" />
                </div>
              ))}
              <div className="md:col-span-2">
                <Button size="sm" disabled={busy === event || !dirty} onClick={() => save(event)}>
                  {busy === event ? 'Saving…' : 'Save'}
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
