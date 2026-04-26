'use client';

/**
 * Payment Methods — CRUD on `users/{uid}/payment_methods`.
 * Supports MTN MoMo, Orange Money, and credit/debit cards (last 4 + brand only).
 */

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Smartphone, CreditCard, Plus, Trash2, Star, Loader2, ShieldCheck } from 'lucide-react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, addDoc, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ProfileSubHeader } from '@/components/profile-sub-header';

type PaymentMethod = {
  id: string;
  type: 'momo_mtn' | 'momo_orange' | 'card';
  label?: string;
  msisdn?: string;
  last4?: string;
  brand?: string;
  isDefault?: boolean;
};

const PROVIDERS: { id: PaymentMethod['type']; label: string; icon: React.ElementType; placeholder: string }[] = [
  { id: 'momo_mtn',    label: 'MTN MoMo',     icon: Smartphone, placeholder: '67 X XX XX XX' },
  { id: 'momo_orange', label: 'Orange Money', icon: Smartphone, placeholder: '69 X XX XX XX' },
  { id: 'card',        label: 'Card',         icon: CreditCard, placeholder: '•••• •••• •••• 1234' },
];

export default function PaymentMethodsPage() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [showForm, setShowForm] = useState(false);
  const [type, setType]         = useState<PaymentMethod['type']>('momo_mtn');
  const [value, setValue]       = useState('');
  const [saving, setSaving]     = useState(false);

  const methodsQ = useMemoFirebase(
    () => (firestore && user) ? query(collection(firestore, 'users', user.uid, 'payment_methods')) : null,
    [firestore, user],
  );
  const { data: methods, isLoading } = useCollection<PaymentMethod>(methodsQ);

  if (!user) return <LoadingSpinner />;

  const handleSave = async () => {
    if (!firestore || !user || !value.trim()) {
      toast({ variant: 'destructive', title: 'Number required' });
      return;
    }
    const cleaned = value.replace(/\s/g, '');
    setSaving(true);
    try {
      const payload: any = {
        type,
        isDefault: !(methods && methods.length > 0),
        createdAt: serverTimestamp(),
      };
      if (type === 'card') {
        payload.last4 = cleaned.slice(-4);
        payload.brand = /^4/.test(cleaned) ? 'Visa' : /^5/.test(cleaned) ? 'Mastercard' : 'Card';
        payload.label = `${payload.brand} •••• ${payload.last4}`;
      } else {
        payload.msisdn = cleaned;
        payload.label  = `${PROVIDERS.find(p => p.id === type)?.label} ${cleaned.replace(/(\d{2})(?=\d)/g, '$1 ')}`;
      }
      await addDoc(collection(firestore, 'users', user.uid, 'payment_methods'), payload);
      toast({ title: 'Method saved' });
      setValue(''); setShowForm(false);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Save failed', description: e?.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!firestore || !user) return;
    try { await deleteDoc(doc(firestore, 'users', user.uid, 'payment_methods', id)); }
    catch (e: any) { toast({ variant: 'destructive', title: 'Delete failed', description: e?.message }); }
  };

  const handleSetDefault = async (id: string) => {
    if (!firestore || !user || !methods) return;
    try {
      await Promise.all(methods.map(m => updateDoc(
        doc(firestore, 'users', user.uid, 'payment_methods', m.id),
        { isDefault: m.id === id },
      )));
    } catch {}
  };

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      <ProfileSubHeader title="Payment Methods" onBack={() => router.back()} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 pb-24 space-y-4">
        <div className="rounded-2xl bg-emerald-500/5 border border-emerald-500/20 px-3 py-2.5 flex items-start gap-2">
          <ShieldCheck size={14} className="text-emerald-600 mt-0.5 shrink-0" />
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Card numbers are never stored — only the last 4 digits are kept for display.</p>
        </div>

        {isLoading ? (
          <div className="space-y-2">{[1, 2].map(i => <div key={i} className="h-16 rounded-2xl bg-secondary animate-pulse" />)}</div>
        ) : (methods?.filter(m => m.id !== '_init').length || 0) === 0 ? (
          <div className="py-12 text-center border-2 border-dashed border-border/50 rounded-3xl">
            <CreditCard size={32} className="mx-auto text-muted-foreground/40" />
            <p className="mt-3 text-sm font-black tracking-tight text-muted-foreground">No payment methods yet</p>
            <p className="text-xs text-muted-foreground/70 mt-1">Add MoMo, Orange Money, or a card.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {methods!.filter(m => m.id !== '_init').map(m => {
              const Icon = PROVIDERS.find(p => p.id === m.type)?.icon || CreditCard;
              return (
                <li key={m.id} className="rounded-2xl bg-card border border-border/50 p-3 flex items-center gap-3">
                  <span className="size-10 rounded-xl bg-secondary flex items-center justify-center shrink-0 text-foreground">
                    <Icon size={16} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-black tracking-tight truncate">{m.label || 'Method'}</p>
                      {m.isDefault && <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-primary/10 text-primary uppercase tracking-widest">Default</span>}
                    </div>
                  </div>
                  {!m.isDefault && (
                    <button type="button" onClick={() => handleSetDefault(m.id)} aria-label="Set default" className="text-[10px] font-black text-primary px-2 py-1 rounded-md hover:bg-primary/10">
                      Default
                    </button>
                  )}
                  <button type="button" onClick={() => handleDelete(m.id)} aria-label="Delete" className="size-9 rounded-xl hover:bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {!showForm ? (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="w-full h-12 rounded-2xl bg-primary text-white font-black text-sm tracking-tight flex items-center justify-center gap-2 active:scale-[0.99] transition-transform shadow-md shadow-primary/20"
          >
            <Plus size={16} /> Add Payment Method
          </button>
        ) : (
          <div className="rounded-2xl bg-card border border-border/50 p-4 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {PROVIDERS.map(p => {
                const I = p.icon;
                const active = type === p.id;
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => setType(p.id)}
                    className={cn(
                      'flex flex-col items-center gap-1 py-2 rounded-xl border transition-all active:scale-95',
                      active ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-secondary/40 border-border/40 text-foreground',
                    )}
                  >
                    <I size={15} />
                    <span className="text-[10px] font-black">{p.label}</span>
                  </button>
                );
              })}
            </div>

            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={PROVIDERS.find(p => p.id === type)?.placeholder}
              inputMode={type === 'card' ? 'numeric' : 'tel'}
              className="w-full h-11 px-3 rounded-xl bg-secondary/40 border border-border/40 outline-none focus:border-primary/40 text-sm font-medium"
            />

            <div className="flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 h-11 rounded-xl bg-secondary text-foreground font-black text-sm tracking-tight">Cancel</button>
              <button type="button" onClick={handleSave} disabled={saving} className="flex-1 h-11 rounded-xl bg-primary text-white font-black text-sm tracking-tight flex items-center justify-center gap-2 disabled:opacity-50">
                {saving && <Loader2 size={14} className="animate-spin" />} Save
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
