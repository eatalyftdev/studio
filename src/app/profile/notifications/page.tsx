'use client';

/**
 * Notification Preferences — persisted to user doc `preferences.notifications`.
 */

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Tag, Truck, MessageSquare, ShieldCheck, Loader2 } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { ProfileSubHeader } from '@/components/profile-sub-header';

type NotifKey = 'pushOrders' | 'pushRides' | 'pushPromos' | 'pushChat' | 'emailReceipts' | 'emailPromos' | 'smsAlerts';

const ITEMS: { key: NotifKey; label: string; sub: string; icon: React.ElementType; group: 'Push' | 'Email' | 'SMS' }[] = [
  { key: 'pushOrders',   label: 'Order updates',         sub: 'Driver assigned, on the way, delivered.', icon: Truck,         group: 'Push' },
  { key: 'pushRides',    label: 'Ride updates',          sub: 'Driver arrival, trip status, receipts.',  icon: Bell,          group: 'Push' },
  { key: 'pushChat',     label: 'Messages',              sub: 'In-app chat from drivers and support.',   icon: MessageSquare, group: 'Push' },
  { key: 'pushPromos',   label: 'Offers & promos',       sub: 'Exclusive deals and seasonal discounts.', icon: Tag,           group: 'Push' },
  { key: 'emailReceipts',label: 'Receipts',              sub: 'Email me a receipt after every order.',   icon: ShieldCheck,   group: 'Email' },
  { key: 'emailPromos',  label: 'Newsletter & promos',   sub: 'Monthly digest and partner offers.',      icon: Tag,           group: 'Email' },
  { key: 'smsAlerts',    label: 'Critical SMS alerts',   sub: 'Driver arrival, OTP, payment alerts.',    icon: Bell,          group: 'SMS' },
];

const DEFAULTS: Record<NotifKey, boolean> = {
  pushOrders: true, pushRides: true, pushChat: true, pushPromos: true,
  emailReceipts: true, emailPromos: false, smsAlerts: true,
};

export default function NotificationsPrefsPage() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();

  const userRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
  const { data: profile, isLoading } = useDoc<any>(userRef);

  const [state, setState] = useState<Record<NotifKey, boolean>>(DEFAULTS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile?.preferences?.notifications) {
      setState({ ...DEFAULTS, ...profile.preferences.notifications });
    }
  }, [profile]);

  if (!user || isLoading) return <LoadingSpinner />;

  const toggle = async (key: NotifKey) => {
    const next = { ...state, [key]: !state[key] };
    setState(next);
    if (!userRef) return;
    setSaving(true);
    try {
      await updateDoc(userRef, { 'preferences.notifications': next });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Save failed', description: e?.message });
      setState(state);
    } finally { setSaving(false); }
  };

  const groups = ['Push', 'Email', 'SMS'] as const;

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      <ProfileSubHeader title="Notifications" onBack={() => router.back()} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 pb-24 space-y-5">
        {saving && (
          <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground">
            <Loader2 size={11} className="animate-spin" /> Saving...
          </div>
        )}
        {groups.map(group => (
          <section key={group} className="space-y-2">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1">{group}</h3>
            <div className="rounded-3xl bg-card border border-border/50 overflow-hidden divide-y divide-border/40">
              {ITEMS.filter(i => i.group === group).map(item => {
                const I = item.icon;
                const on = state[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggle(item.key)}
                    className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 transition-colors text-left"
                  >
                    <span className="size-9 rounded-xl bg-secondary flex items-center justify-center shrink-0 text-foreground"><I size={15} /></span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black tracking-tight">{item.label}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{item.sub}</p>
                    </div>
                    <span className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-secondary border border-border/40'}`}>
                      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
