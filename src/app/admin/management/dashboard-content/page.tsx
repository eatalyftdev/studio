'use client';

import { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Megaphone, Plus, Tag, Trash2, ToggleLeft, ToggleRight, Image as ImageIcon } from 'lucide-react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useRequireRole } from '@/hooks/use-require-role';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type ContentRecord = {
  id: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  href?: string;
  service?: string;
  badge?: string;
  priority?: number;
  isActive?: boolean;
  code?: string;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
};

const SERVICE_OPTIONS = ['All Services', 'Hotels', 'Bus', 'Handyman', 'Nanny', 'Agent Delivery', 'Agent Shopping', 'EataPay'];

export default function DashboardContentAdminPage() {
  const { isChecking } = useRequireRole(['admin', 'super_admin', 'superAdmin']);
  const firestore = useFirestore();
  const [activeTab, setActiveTab] = useState<'ads' | 'promos'>('ads');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [href, setHref] = useState('/services');
  const [service, setService] = useState('All Services');
  const [code, setCode] = useState('');
  const [discountValue, setDiscountValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const adsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'dashboard_ads'), orderBy('priority', 'desc')) : null, [firestore]);
  const promosQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'promo_codes'), where('isActive', '==', true), orderBy('createdAt', 'desc')) : null, [firestore]);
  const { data: ads } = useCollection<ContentRecord>(adsQuery);
  const { data: promos } = useCollection<ContentRecord>(promosQuery);

  const records = useMemo(() => (activeTab === 'ads' ? ads : promos)?.filter(item => item.id !== '_init') || [], [activeTab, ads, promos]);

  if (isChecking) return <LoadingSpinner />;

  const resetForm = () => {
    setTitle(''); setDescription(''); setImageUrl(''); setHref('/services'); setService('All Services'); setCode(''); setDiscountValue(''); setError('');
  };

  const createRecord = async () => {
    if (!firestore || !title.trim()) return;
    setSaving(true); setError('');
    try {
      if (activeTab === 'ads') {
        await addDoc(collection(firestore, 'dashboard_ads'), {
          title: title.trim(), description: description.trim(), imageUrl: imageUrl.trim() || null,
          href: href.trim() || '/services', service, badge: 'Featured', priority: 0, isActive: true,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      } else {
        await addDoc(collection(firestore, 'promo_codes'), {
          code: code.trim().toUpperCase() || null, title: title.trim(), description: description.trim(),
          discountType: 'percentage', discountValue: Number(discountValue) || 0,
          applicableServices: service === 'All Services' ? [] : [service], isActive: true,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save dashboard content.');
    } finally {
      setSaving(false);
    }
  };

  const toggleRecord = async (record: ContentRecord) => {
    if (!firestore) return;
    const collectionName = activeTab === 'ads' ? 'dashboard_ads' : 'promo_codes';
    await updateDoc(doc(firestore, collectionName, record.id), { isActive: record.isActive === false, updatedAt: serverTimestamp() });
  };

  const removeRecord = async (record: ContentRecord) => {
    if (!firestore) return;
    const collectionName = activeTab === 'ads' ? 'dashboard_ads' : 'promo_codes';
    await deleteDoc(doc(firestore, collectionName, record.id));
  };

  return (
    <main className="min-h-screen bg-muted/20 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-background p-5 shadow-sm md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.24em] text-primary">Dashboard content studio</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight">Ads & promotions</h1>
            <p className="mt-1 text-sm text-muted-foreground">Publish carousel cards that appear in the user dashboard in realtime.</p>
          </div>
          <div className="flex rounded-full border border-border bg-muted/40 p-1">
            <Button variant={activeTab === 'ads' ? 'default' : 'ghost'} className="rounded-full" onClick={() => setActiveTab('ads')}><Megaphone className="mr-2 size-4" /> Ads</Button>
            <Button variant={activeTab === 'promos' ? 'default' : 'ghost'} className="rounded-full" onClick={() => setActiveTab('promos')}><Tag className="mr-2 size-4" /> Promos</Button>
          </div>
        </header>

        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardHeader><CardTitle className="text-base">Create {activeTab === 'ads' ? 'advertisement' : 'promotion'}</CardTitle><CardDescription>Use a public Supabase media URL for artwork.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Title" />
              <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Short description" />
              {activeTab === 'ads' && <Input value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="Image URL from Supabase Storage" />}
              {activeTab === 'ads' && <Input value={href} onChange={e => setHref(e.target.value)} placeholder="Destination path" />}
              {activeTab === 'promos' && <Input value={code} onChange={e => setCode(e.target.value)} placeholder="Promo code" />}
              {activeTab === 'promos' && <Input value={discountValue} onChange={e => setDiscountValue(e.target.value)} type="number" min="0" placeholder="Discount percentage" />}
              <select value={service} onChange={e => setService(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="All Services">All Services</option>{SERVICE_OPTIONS.filter(item => item !== 'All Services').map(item => <option key={item} value={item}>{item}</option>)}</select>
              {error && <p className="text-xs font-semibold text-destructive">{error}</p>}
              <Button className="w-full rounded-xl" disabled={saving || !title.trim()} onClick={createRecord}><Plus className="mr-2 size-4" />{saving ? 'Saving…' : 'Publish to dashboard'}</Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardHeader><CardTitle className="text-base">Live inventory</CardTitle><CardDescription>{records.length} records currently available to the admin panel.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {records.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center text-muted-foreground"><ImageIcon className="size-8 opacity-40" /><p className="text-sm">No {activeTab} records yet.</p></div> : records.map(record => (
                <div key={record.id} className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-muted/20 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    {record.imageUrl ? <img src={record.imageUrl} alt="" className="size-14 rounded-xl object-cover" /> : <div className="flex size-14 items-center justify-center rounded-xl bg-primary/10 text-primary">{activeTab === 'ads' ? <Megaphone size={20} /> : <Tag size={20} />}</div>}
                    <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate font-black">{record.title || record.code || 'Untitled'}</p><Badge variant={record.isActive === false ? 'secondary' : 'default'}>{record.isActive === false ? 'Paused' : 'Live'}</Badge></div><p className="truncate text-xs text-muted-foreground">{record.description || record.code || 'No description'}</p></div>
                  </div>
                  <div className="flex items-center gap-2"><Button variant="outline" size="sm" className="rounded-full" onClick={() => toggleRecord(record)}>{record.isActive === false ? <ToggleLeft className="mr-1 size-4" /> : <ToggleRight className="mr-1 size-4" />} {record.isActive === false ? 'Enable' : 'Pause'}</Button><Button variant="ghost" size="icon" className={cn('rounded-full text-destructive hover:text-destructive')} onClick={() => removeRecord(record)} aria-label="Delete"><Trash2 className="size-4" /></Button></div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}
