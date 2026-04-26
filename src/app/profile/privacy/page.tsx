'use client';

/**
 * Privacy Controls — persisted to user doc `preferences.privacy`.
 */

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, MapPin, ShieldCheck, BarChart3, Trash2, Download, Loader2 } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { ProfileSubHeader } from '@/components/profile-sub-header';

type Key = 'shareLocation' | 'profileVisibility' | 'analytics' | 'personalizedAds';

const ITEMS: { key: Key; label: string; sub: string; icon: React.ElementType }[] = [
  { key: 'shareLocation',     label: 'Share precise location', sub: 'Used to surface nearby restaurants and drivers.', icon: MapPin },
  { key: 'profileVisibility', label: 'Profile visibility',     sub: 'Show name & rating to drivers/vendors.',          icon: Eye },
  { key: 'analytics',         label: 'Anonymous analytics',    sub: 'Help us improve the app with usage stats.',       icon: BarChart3 },
  { key: 'personalizedAds',   label: 'Personalized offers',    sub: 'Recommend deals based on your activity.',         icon: ShieldCheck },
];

const DEFAULTS: Record<Key, boolean> = { shareLocation: true, profileVisibility: true, analytics: true, personalizedAds: true };

export default function PrivacyPage() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();

  const userRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
  const { data: profile, isLoading } = useDoc<any>(userRef);
  const [state, setState] = useState<Record<Key, boolean>>(DEFAULTS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile?.preferences?.privacy) setState({ ...DEFAULTS, ...profile.preferences.privacy });
  }, [profile]);

  if (!user || isLoading) return <LoadingSpinner />;

  const toggle = async (key: Key) => {
    const next = { ...state, [key]: !state[key] };
    setState(next);
    if (!userRef) return;
    setSaving(true);
    try { await updateDoc(userRef, { 'preferences.privacy': next }); }
    catch (e: any) { toast({ variant: 'destructive', title: 'Save failed', description: e?.message }); setState(state); }
    finally { setSaving(false); }
  };

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      <ProfileSubHeader title="Privacy" onBack={() => router.back()} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 pb-24 space-y-5">
        {saving && <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground"><Loader2 size={11} className="animate-spin" /> Saving...</div>}
        <div className="rounded-3xl bg-card border border-border/50 overflow-hidden divide-y divide-border/40">
          {ITEMS.map(item => {
            const I = item.icon;
            const on = state[item.key];
            return (
              <button key={item.key} type="button" onClick={() => toggle(item.key)} className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 transition-colors text-left">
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

        <div className="space-y-2">
          <h3 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1">Your data</h3>
          <div className="rounded-3xl bg-card border border-border/50 overflow-hidden divide-y divide-border/40">
            <Link href="/profile/support/new?subject=Data%20export" className="flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40">
              <span className="size-9 rounded-xl bg-secondary flex items-center justify-center text-foreground"><Download size={15} /></span>
              <div className="flex-1"><p className="text-sm font-black">Request data export</p><p className="text-[11px] text-muted-foreground">Get a copy of your account data via email.</p></div>
            </Link>
            <Link href="/profile/support/new?subject=Account%20deletion" className="flex items-center gap-3 px-4 py-3.5 hover:bg-destructive/10 text-destructive">
              <span className="size-9 rounded-xl bg-destructive/10 flex items-center justify-center"><Trash2 size={15} /></span>
              <div className="flex-1"><p className="text-sm font-black">Delete my account</p><p className="text-[11px] opacity-80">Permanently remove all your data after review.</p></div>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
