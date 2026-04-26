'use client';

/**
 * Saved Addresses — CRUD on `users/{uid}/addresses`.
 * Uses Google Places autocomplete to capture coordinates.
 */

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, MapPin, Plus, Trash2, Home, Briefcase, Heart, Star, Loader2 } from 'lucide-react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, addDoc, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Autocomplete, useLoadScript } from '@react-google-maps/api';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

type Address = {
  id: string;
  label?: string;
  address?: string;
  category?: 'home' | 'work' | 'favorite' | 'other';
  isDefault?: boolean;
  location?: { latitude: number; longitude: number };
};

const libraries: ('places')[] = ['places'];

const CATS: { id: Address['category']; label: string; icon: React.ElementType }[] = [
  { id: 'home',     label: 'Home',     icon: Home },
  { id: 'work',     label: 'Work',     icon: Briefcase },
  { id: 'favorite', label: 'Favorite', icon: Heart },
  { id: 'other',    label: 'Other',    icon: Star },
];

export default function AddressesPage() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { isLoaded } = useLoadScript({ googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '', libraries });

  const [showForm, setShowForm]     = useState(false);
  const [label, setLabel]           = useState('');
  const [addressText, setAddressText] = useState('');
  const [category, setCategory]     = useState<Address['category']>('home');
  const [coords, setCoords]         = useState<{ latitude: number; longitude: number } | null>(null);
  const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [saving, setSaving] = useState(false);

  const addressesQ = useMemoFirebase(
    () => (firestore && user) ? query(collection(firestore, 'users', user.uid, 'addresses')) : null,
    [firestore, user],
  );
  const { data: addresses, isLoading } = useCollection<Address>(addressesQ);

  if (!user) return <LoadingSpinner />;

  const onPlaceChanged = () => {
    if (!autocomplete) return;
    const place = autocomplete.getPlace();
    if (place.formatted_address) setAddressText(place.formatted_address);
    if (place.geometry?.location) {
      setCoords({ latitude: place.geometry.location.lat(), longitude: place.geometry.location.lng() });
    }
  };

  const handleSave = async () => {
    if (!firestore || !user || !addressText.trim()) {
      toast({ variant: 'destructive', title: 'Address required' });
      return;
    }
    setSaving(true);
    try {
      await addDoc(collection(firestore, 'users', user.uid, 'addresses'), {
        label: label.trim() || (CATS.find(c => c.id === category)?.label || 'Address'),
        address: addressText.trim(),
        category,
        location: coords,
        isDefault: !(addresses && addresses.length > 0),
        createdAt: serverTimestamp(),
      });
      toast({ title: 'Address saved' });
      setLabel(''); setAddressText(''); setCoords(null); setShowForm(false);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Save failed', description: e?.message });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!firestore || !user) return;
    try {
      await deleteDoc(doc(firestore, 'users', user.uid, 'addresses', id));
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Delete failed', description: e?.message });
    }
  };

  const handleSetDefault = async (id: string) => {
    if (!firestore || !user || !addresses) return;
    try {
      await Promise.all(addresses.map(a => updateDoc(
        doc(firestore, 'users', user.uid, 'addresses', a.id),
        { isDefault: a.id === id },
      )));
    } catch {}
  };

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      <ProfileSubHeader title="Saved Addresses" onBack={() => router.back()} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 pb-24 space-y-4">
        {isLoading ? (
          <div className="space-y-2">{[1, 2].map(i => <div key={i} className="h-16 rounded-2xl bg-secondary animate-pulse" />)}</div>
        ) : (addresses?.filter(a => a.id !== '_init').length || 0) === 0 ? (
          <div className="py-12 text-center border-2 border-dashed border-border/50 rounded-3xl">
            <MapPin size={32} className="mx-auto text-muted-foreground/40" />
            <p className="mt-3 text-sm font-black tracking-tight text-muted-foreground">No saved addresses yet</p>
            <p className="text-xs text-muted-foreground/70 mt-1">Add a home or work address for one-tap booking.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {addresses!.filter(a => a.id !== '_init').map(a => {
              const Icon = CATS.find(c => c.id === a.category)?.icon || MapPin;
              return (
                <li key={a.id} className="rounded-2xl bg-card border border-border/50 p-3 flex items-center gap-3">
                  <span className="size-10 rounded-xl bg-secondary flex items-center justify-center shrink-0 text-foreground">
                    <Icon size={16} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-black tracking-tight truncate">{a.label || 'Address'}</p>
                      {a.isDefault && <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-primary/10 text-primary uppercase tracking-widest">Default</span>}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">{a.address}</p>
                  </div>
                  {!a.isDefault && (
                    <button type="button" onClick={() => handleSetDefault(a.id)} aria-label="Set default" className="text-[10px] font-black text-primary px-2 py-1 rounded-md hover:bg-primary/10">
                      Set default
                    </button>
                  )}
                  <button type="button" onClick={() => handleDelete(a.id)} aria-label="Delete address" className="size-9 rounded-xl hover:bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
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
            <Plus size={16} /> Add Address
          </button>
        ) : (
          <div className="rounded-2xl bg-card border border-border/50 p-4 space-y-3">
            <div className="grid grid-cols-4 gap-2">
              {CATS.map(c => {
                const I = c.icon;
                const active = category === c.id;
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => setCategory(c.id)}
                    className={cn(
                      'flex flex-col items-center gap-1 py-2 rounded-xl border transition-all active:scale-95',
                      active ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-secondary/40 border-border/40 text-foreground',
                    )}
                  >
                    <I size={15} />
                    <span className="text-[10px] font-black">{c.label}</span>
                  </button>
                );
              })}
            </div>

            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (optional, e.g. Mom's house)"
              className="w-full h-11 px-3 rounded-xl bg-secondary/40 border border-border/40 outline-none focus:border-primary/40 text-sm font-medium"
            />

            {isLoaded ? (
              <Autocomplete onLoad={setAutocomplete} onPlaceChanged={onPlaceChanged} options={{ componentRestrictions: { country: 'cm' } }}>
                <input
                  value={addressText}
                  onChange={(e) => setAddressText(e.target.value)}
                  placeholder="Search address"
                  className="w-full h-11 px-3 rounded-xl bg-secondary/40 border border-border/40 outline-none focus:border-primary/40 text-sm font-medium"
                />
              </Autocomplete>
            ) : (
              <input
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                placeholder="Address"
                className="w-full h-11 px-3 rounded-xl bg-secondary/40 border border-border/40 outline-none focus:border-primary/40 text-sm font-medium"
              />
            )}

            <div className="flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="flex-1 h-11 rounded-xl bg-secondary text-foreground font-black text-sm tracking-tight">Cancel</button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex-1 h-11 rounded-xl bg-primary text-white font-black text-sm tracking-tight flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {saving && <Loader2 size={14} className="animate-spin" />} Save
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export function ProfileSubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-xl border-b border-border/30" style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}>
      <div className="max-w-xl mx-auto w-full px-5 pt-3 pb-3 flex items-center justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className="size-10 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-black tracking-tight">{title}</h1>
        <span className="size-10" aria-hidden />
      </div>
    </header>
  );
}
