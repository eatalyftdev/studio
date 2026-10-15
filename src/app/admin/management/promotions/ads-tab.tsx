'use client';

/**
 * Ads tab for the Growth Center (Item 4). CRUD over `promo_ads` with
 * schedule/priority/audience, validated destinations, pack-or-URL art,
 * live preview, impression/click/CTR analytics and an audit trail.
 * Customers never read this collection directly (rules: admin-only);
 * the feed API is their only read path.
 */
import React, { useState } from 'react';
import { useFirestore, useMemoFirebase, useCollection, useUser } from '@/firebase';
import { collection, query, orderBy, doc, Timestamp, deleteDoc } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { Pencil, Plus, Trash, Megaphone } from 'lucide-react';
import { PACK_ART, ctr, validateAd, type AdAudience } from '@/lib/promo-ads';

export type PromoAd = {
  id: string;
  headline: string;
  body: string;
  cta: string;
  destination: string;
  art: string;
  startsAt?: unknown;
  endsAt?: unknown;
  priority: number;
  audience?: AdAudience;
  isActive: boolean;
  impressions?: number;
  clicks?: number;
  updatedAt?: unknown;
};

function ts(v: unknown): string {
  try {
    const d = (v as { toDate?: () => Date })?.toDate?.() ?? (v ? new Date(v as string) : null);
    return d ? d.toLocaleString() : '—';
  } catch {
    return '—';
  }
}

function toInputDate(v: unknown): string {
  try {
    const d = (v as { toDate?: () => Date })?.toDate?.() ?? (v ? new Date(v as string) : null);
    if (!d || Number.isNaN(d.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return '';
  }
}

async function audit(firestore: NonNullable<ReturnType<typeof useFirestore>>, actorUid: string, action: string, targetId: string, detail: Record<string, unknown>) {
  try {
    await addDocumentNonBlocking(collection(firestore, 'audit_logs'), {
      action: `promo_ads:${action}`,
      actor_id: actorUid,
      target_id: targetId,
      target_type: 'promo_ad',
      details: detail,
      created_at: new Date().toISOString(),
    });
  } catch {
    // audit is best-effort
  }
}

export function AdsTab() {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PromoAd | null>(null);

  const adsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'promo_ads'), orderBy('priority', 'desc'));
  }, [firestore]);
  const { data: ads, isLoading } = useCollection<PromoAd>(adsQuery);

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!firestore || !user) return;
    const fd = new FormData(e.currentTarget);
    const input = {
      headline: String(fd.get('headline') || ''),
      body: String(fd.get('body') || ''),
      cta: String(fd.get('cta') || ''),
      destination: String(fd.get('destination') || ''),
      art: String(fd.get('art') || ''),
      startsAt: (fd.get('startsAt') as string) || null,
      endsAt: (fd.get('endsAt') as string) || null,
      priority: Number(fd.get('priority') || 0),
      audience: {
        roles: String(fd.get('roles') || '').split(',').map((s) => s.trim()).filter(Boolean),
        countries: String(fd.get('countries') || '').split(',').map((s) => s.trim()).filter(Boolean),
        services: String(fd.get('services') || '').split(',').map((s) => s.trim()).filter(Boolean),
      },
      isActive: fd.get('isActive') === 'on',
    };
    const problem = validateAd(input);
    if (problem) {
      toast({ variant: 'destructive', title: 'Invalid ad', description: problem });
      return;
    }
    const payload = {
      ...input,
      startsAt: input.startsAt ? Timestamp.fromDate(new Date(input.startsAt)) : null,
      endsAt: input.endsAt ? Timestamp.fromDate(new Date(input.endsAt)) : null,
      updatedAt: Timestamp.fromDate(new Date()),
    };
    if (editing) {
      await setDocumentNonBlocking(doc(firestore, 'promo_ads', editing.id), payload, { merge: true });
      await audit(firestore, user.uid, 'update', editing.id, { headline: input.headline });
      toast({ title: 'Ad updated' });
    } else {
      const ref = await addDocumentNonBlocking(collection(firestore, 'promo_ads'), {
        ...payload,
        impressions: 0,
        clicks: 0,
        createdBy: user.uid,
        createdAt: Timestamp.fromDate(new Date()),
      });
      if (ref) await audit(firestore, user.uid, 'create', ref.id, { headline: input.headline });
      toast({ title: 'Ad published' });
    }
    setOpen(false);
    setEditing(null);
  };

  const toggle = async (ad: PromoAd) => {
    if (!firestore || !user) return;
    await setDocumentNonBlocking(doc(firestore, 'promo_ads', ad.id), { isActive: !ad.isActive }, { merge: true });
    await audit(firestore, user.uid, ad.isActive ? 'deactivate' : 'activate', ad.id, {});
  };

  const remove = async (ad: PromoAd) => {
    if (!firestore || !user) return;
    if (!window.confirm(`Delete ad "${ad.headline}"?`)) return;
    await deleteDoc(doc(firestore, 'promo_ads', ad.id));
    await audit(firestore, user.uid, 'delete', ad.id, { headline: ad.headline });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">
          {(ads ?? []).filter((a) => a.id !== '_init').length} ads · customers read via the feed API only
        </p>
        <Button size="sm" className="h-10 rounded-xl text-xs font-black uppercase tracking-widest" onClick={() => { setEditing(null); setOpen(true); }}>
          <Plus size={15} className="mr-1.5" aria-hidden /> New Ad
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {(ads ?? []).filter((a) => a.id !== '_init').map((ad) => (
          <Card key={ad.id} className="overflow-hidden">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-black">{ad.headline}</p>
                  <p className="truncate text-xs text-muted-foreground">{ad.body}</p>
                </div>
                <Badge variant={ad.isActive ? 'default' : 'secondary'} className="shrink-0 text-[9px] font-black uppercase">
                  {ad.isActive ? 'Live' : 'Off'}
                </Badge>
              </div>
              <div className="flex items-center gap-4 text-xs tabular-nums text-muted-foreground">
                <span>👁 {Number(ad.impressions ?? 0).toLocaleString()}</span>
                <span>🖱 {Number(ad.clicks ?? 0).toLocaleString()}</span>
                <span className="font-black text-foreground">CTR {ctr(Number(ad.impressions ?? 0), Number(ad.clicks ?? 0))}</span>
                <span className="ml-auto">P{ad.priority}</span>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="h-9 flex-1 rounded-xl text-xs" onClick={() => { setEditing(ad); setOpen(true); }}>
                  <Pencil size={13} className="mr-1" aria-hidden /> Edit
                </Button>
                <Button size="sm" variant="outline" className="h-9 rounded-xl text-xs" onClick={() => toggle(ad)}>
                  {ad.isActive ? 'Pause' : 'Activate'}
                </Button>
                <Button size="sm" variant="ghost" className="h-9 rounded-xl text-xs text-destructive" onClick={() => remove(ad)}>
                  <Trash size={13} aria-hidden />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {(ads ?? []).filter((a) => a.id !== '_init').length === 0 && !isLoading && (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border/70 px-6 py-12 text-center">
          <Megaphone size={24} className="text-muted-foreground" aria-hidden />
          <p className="text-sm font-bold">No ads yet</p>
          <p className="text-xs text-muted-foreground">Publish one to fill the dashboard promo slot.</p>
        </div>
      )}

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
        <DialogContent className="max-w-2xl rounded-2xl max-h-[90dvh] overflow-y-auto">
          <form onSubmit={save} className="space-y-4 p-1">
            <p className="text-lg font-black uppercase tracking-tight">{editing ? 'Edit Ad' : 'New Ad'}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-bold">Headline<Input name="headline" required defaultValue={editing?.headline} maxLength={60} className="h-11" /></label>
              <label className="space-y-1 text-xs font-bold">CTA label<Input name="cta" required defaultValue={editing?.cta || 'Learn more'} maxLength={24} className="h-11" /></label>
            </div>
            <label className="block space-y-1 text-xs font-bold">Body<Input name="body" required defaultValue={editing?.body} maxLength={140} className="h-11" /></label>
            <label className="block space-y-1 text-xs font-bold">Destination (internal path or https URL)<Input name="destination" required defaultValue={editing?.destination} placeholder="/bus or https://…" className="h-11" /></label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-bold">Artwork
                <select name="art" defaultValue={editing?.art || PACK_ART[2]} className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm">
                  {PACK_ART.map((a) => (
                    <option key={a} value={a}>{a.split('/').pop()}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-xs font-bold">Priority (0–100)<Input name="priority" type="number" min={0} max={100} defaultValue={editing?.priority ?? 0} className="h-11" /></label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-bold">Starts at<Input name="startsAt" type="datetime-local" defaultValue={toInputDate(editing?.startsAt)} className="h-11" /></label>
              <label className="space-y-1 text-xs font-bold">Ends at<Input name="endsAt" type="datetime-local" defaultValue={toInputDate(editing?.endsAt)} className="h-11" /></label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-xs font-bold">Roles (comma)<Input name="roles" defaultValue={(editing?.audience?.roles ?? []).join(', ')} placeholder="customer, vendor" className="h-11" /></label>
              <label className="space-y-1 text-xs font-bold">Countries (comma)<Input name="countries" defaultValue={(editing?.audience?.countries ?? []).join(', ')} placeholder="CM" className="h-11" /></label>
              <label className="space-y-1 text-xs font-bold">Services (comma)<Input name="services" defaultValue={(editing?.audience?.services ?? []).join(', ')} placeholder="bus, hotel" className="h-11" /></label>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold"><input name="isActive" type="checkbox" defaultChecked={editing?.isActive ?? true} className="size-4" /> Active</label>
            <Button type="submit" className="h-12 w-full rounded-2xl text-xs font-black uppercase tracking-widest">
              {editing ? 'Save Ad' : 'Publish Ad'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
