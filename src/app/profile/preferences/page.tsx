'use client';

/**
 * Preferences — Default Ride Type, Food Preferences, Accessibility.
 * Persisted to `preferences.{defaultRideType, foodPreferences, accessibility}`
 * on the user document.
 */

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Car, Utensils, Loader2, Accessibility, Check } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ProfileSubHeader } from '@/components/profile-sub-header';

const RIDE_TYPES = [
  { id: 'lyftgo',  label: 'LyftGo',         hint: 'Affordable everyday rides' },
  { id: 'premium', label: 'LyftGo Premium', hint: 'Top-rated comfort' },
  { id: 'campus',  label: 'LyftGo Campus',  hint: 'Spacious group rides' },
];

const FOOD_TAGS = [
  'Local', 'Pizza', 'Burger', 'African', 'Vegan', 'Halal', 'Vegetarian',
  'Seafood', 'Asian', 'Healthy', 'Desserts', 'Drinks',
];

type AccessKey = 'largeText' | 'reduceMotion' | 'screenReader';
const ACCESS_ITEMS: { key: AccessKey; label: string; sub: string }[] = [
  { key: 'largeText',    label: 'Larger text',     sub: 'Increase the base font size across the app.' },
  { key: 'reduceMotion', label: 'Reduce motion',   sub: 'Minimize animations and transitions.' },
  { key: 'screenReader', label: 'Screen reader',   sub: 'Optimize labels and focus order for VoiceOver.' },
];

export default function PreferencesPage() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();

  const userRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
  const { data: profile, isLoading } = useDoc<any>(userRef);

  const [rideType, setRideType] = useState('lyftgo');
  const [foodTags, setFoodTags] = useState<string[]>([]);
  const [access, setAccess] = useState<Record<AccessKey, boolean>>({ largeText: false, reduceMotion: false, screenReader: false });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile?.preferences) {
      setRideType(profile.preferences.defaultRideType || 'lyftgo');
      setFoodTags(profile.preferences.foodPreferences || []);
      setAccess({ ...{ largeText: false, reduceMotion: false, screenReader: false }, ...(profile.preferences.accessibility || {}) });
    }
  }, [profile]);

  if (!user || isLoading) return <LoadingSpinner />;

  const persist = async (patch: any) => {
    if (!userRef) return;
    setSaving(true);
    try { await updateDoc(userRef, patch); }
    catch (e: any) { toast({ variant: 'destructive', title: 'Save failed', description: e?.message }); }
    finally { setSaving(false); }
  };

  const pickRide = (id: string) => { setRideType(id); persist({ 'preferences.defaultRideType': id }); };
  const toggleTag = (tag: string) => {
    const next = foodTags.includes(tag) ? foodTags.filter(t => t !== tag) : [...foodTags, tag];
    setFoodTags(next); persist({ 'preferences.foodPreferences': next });
  };
  const toggleAccess = (key: AccessKey) => {
    const next = { ...access, [key]: !access[key] };
    setAccess(next); persist({ 'preferences.accessibility': next });
  };

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      <ProfileSubHeader title="Preferences" onBack={() => router.back()} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 pb-24 space-y-6">
        {saving && <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground"><Loader2 size={11} className="animate-spin" /> Saving...</div>}

        {/* Default Ride Type */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1 flex items-center gap-2"><Car size={12} /> Default Ride Type</h3>
          <div className="rounded-3xl bg-card border border-border/50 overflow-hidden divide-y divide-border/40">
            {RIDE_TYPES.map(t => (
              <button key={t.id} type="button" onClick={() => pickRide(t.id)} className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 text-left">
                <div className="flex-1">
                  <p className="text-sm font-black tracking-tight">{t.label}</p>
                  <p className="text-[11px] text-muted-foreground">{t.hint}</p>
                </div>
                {rideType === t.id && <span className="size-6 rounded-full bg-primary text-white flex items-center justify-center"><Check size={13} strokeWidth={3} /></span>}
              </button>
            ))}
          </div>
        </section>

        {/* Food preferences */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1 flex items-center gap-2"><Utensils size={12} /> Food Preferences</h3>
          <p className="text-[11px] text-muted-foreground/80 px-1">We'll feature dishes matching your tastes.</p>
          <div className="flex flex-wrap gap-2 pt-1">
            {FOOD_TAGS.map(tag => {
              const on = foodTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={cn(
                    'h-9 px-3 rounded-full text-xs font-black tracking-tight border transition-all active:scale-95',
                    on ? 'bg-primary text-white border-primary shadow-md shadow-primary/20' : 'bg-card text-foreground border-border/50 hover:border-primary/40',
                  )}
                >
                  {on && <Check size={11} className="inline mr-1" strokeWidth={3} />} {tag}
                </button>
              );
            })}
          </div>
        </section>

        {/* Accessibility */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1 flex items-center gap-2"><Accessibility size={12} /> Accessibility</h3>
          <div className="rounded-3xl bg-card border border-border/50 overflow-hidden divide-y divide-border/40">
            {ACCESS_ITEMS.map(item => {
              const on = access[item.key];
              return (
                <button key={item.key} type="button" onClick={() => toggleAccess(item.key)} className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 text-left">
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
      </main>
    </div>
  );
}
