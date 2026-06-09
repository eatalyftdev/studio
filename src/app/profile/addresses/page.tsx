'use client';

/**
 * Saved Addresses — CRUD on `users/{uid}/addresses`.
 * Includes GoogleMap drag-to-refine after autocomplete selection.
 */

import React, { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, Plus, Trash2, Home, Briefcase, Heart, Star, Loader2, Navigation2, Move, Pencil, X } from 'lucide-react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, addDoc, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { InAppPlaceAutocomplete } from '@/components/in-app-place-autocomplete';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { ProfileSubHeader } from '@/components/profile-sub-header';
import { GoogleMap } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';

type Address = {
  id: string;
  label?: string;
  address?: string;
  category?: 'home' | 'work' | 'favorite' | 'other';
  isDefault?: boolean;
  location?: { latitude: number; longitude: number };
};

const CATS: { id: Address['category']; label: string; icon: React.ElementType }[] = [
  { id: 'home',     label: 'Home',     icon: Home },
  { id: 'work',     label: 'Work',     icon: Briefcase },
  { id: 'favorite', label: 'Favorite', icon: Heart },
  { id: 'other',    label: 'Other',    icon: Star },
];

const MAP_LIBRARIES: never[] = [];
const mapContainerStyle = { width: '100%', height: '100%' };
const mapOptions: google.maps.MapOptions = {
  disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
  zoomControl: true,
  clickableIcons: false,
  gestureHandling: 'cooperative',
};

export default function AddressesPage() {
  const { user }    = useUser();
  const router      = useRouter();
  const firestore   = useFirestore();
  const { toast }   = useToast();
  const mapRef      = useRef<google.maps.Map | null>(null);

  const [showForm,     setShowForm]     = useState(false);
  const [editingId,    setEditingId]    = useState<string | null>(null);
  const [label,        setLabel]        = useState('');
  const [addressText,  setAddressText]  = useState('');
  const [category,     setCategory]     = useState<Address['category']>('home');
  const [coords,       setCoords]       = useState<{ latitude: number; longitude: number } | null>(null);
  const [isDragging,   setIsDragging]   = useState(false);
  const [saving,       setSaving]       = useState(false);

  const isEditing = editingId !== null;

  const { isLoaded, loadError } = useGoogleMaps();

  const addressesQ = useMemoFirebase(
    () => (firestore && user) ? query(collection(firestore, 'users', user.uid, 'addresses')) : null,
    [firestore, user],
  );
  const { data: addresses, isLoading } = useCollection<Address>(addressesQ);

  if (!user) return <LoadingSpinner />;

  const resetForm = () => {
    setLabel(''); setAddressText(''); setCoords(null); setShowForm(false);
    setCategory('home'); setEditingId(null);
  };

  const handleStartEdit = (a: Address) => {
    setEditingId(a.id);
    setLabel(a.label || '');
    setAddressText(a.address || '');
    setCategory(a.category || 'home');
    setCoords(a.location ? { latitude: a.location.latitude, longitude: a.location.longitude } : null);
    setShowForm(true);
    // Smooth-scroll the form into view so the user sees the map + pin.
    setTimeout(() => {
      const el = document.getElementById('address-form');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleSave = async () => {
    if (!firestore || !user || !addressText.trim()) {
      toast({ variant: 'destructive', title: 'Address required' });
      return;
    }
    setSaving(true);
    try {
      if (isEditing && editingId) {
        // ── Update existing address (preserves isDefault + createdAt) ──
        await updateDoc(doc(firestore, 'users', user.uid, 'addresses', editingId), {
          label: label.trim() || (CATS.find(c => c.id === category)?.label || 'Address'),
          address: addressText.trim(),
          category,
          location: coords,
          updatedAt: serverTimestamp(),
        });
        toast({ title: 'Address updated' });
      } else {
        await addDoc(collection(firestore, 'users', user.uid, 'addresses'), {
          label: label.trim() || (CATS.find(c => c.id === category)?.label || 'Address'),
          address: addressText.trim(),
          category,
          location: coords,
          isDefault: !(addresses && addresses.length > 0),
          createdAt: serverTimestamp(),
        });
        toast({ title: 'Address saved' });
      }
      resetForm();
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

  const handleMarkerDragEnd = (e: google.maps.MapMouseEvent) => {
    if (!e.latLng) return;
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    setCoords({ latitude: lat, longitude: lng });
    setIsDragging(false);
    // Reverse geocode to update address text
    if (isLoaded && window.google) {
      new window.google.maps.Geocoder().geocode({ location: { lat, lng } }, (res, status) => {
        if (status === 'OK' && res?.[0]) {
          setAddressText(res[0].formatted_address);
        }
      });
    }
  };

  const mapCenter = coords
    ? { lat: coords.latitude, lng: coords.longitude }
    : { lat: 4.04827, lng: 9.70428 };

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      <ProfileSubHeader title="Saved Addresses" onBack={() => router.back()} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 pb-24 space-y-4">

        {/* ── Address List ── */}
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map(i => <div key={i} className="h-16 rounded-2xl bg-secondary animate-pulse" />)}
          </div>
        ) : (addresses?.filter(a => a.id !== '_init').length || 0) === 0 ? (
          <div className="py-12 text-center border-2 border-dashed border-border/50 rounded-3xl">
            <MapPin size={32} className="mx-auto text-muted-foreground/40" />
            <p className="mt-3 text-sm font-black tracking-tight text-muted-foreground">No saved addresses yet</p>
            <p className="text-xs text-muted-foreground/70 mt-1">Add a home or work address for one-tap booking.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {addresses!.filter(a => a.id !== '_init').map(a => {
              const Icon    = CATS.find(c => c.id === a.category)?.icon || MapPin;
              const editing = editingId === a.id;
              return (
                <li
                  key={a.id}
                  className={cn(
                    'rounded-2xl bg-card border p-3 flex items-center gap-3 transition-colors',
                    editing
                      ? 'border-primary/50 ring-2 ring-primary/20 bg-primary/5'
                      : 'border-border/50',
                  )}
                >
                  {/* ── Tap the icon + text region to enter edit mode ── */}
                  <button
                    type="button"
                    onClick={() => handleStartEdit(a)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left active:opacity-70 transition-opacity"
                    aria-label={`Edit ${a.label || 'address'}`}
                  >
                    <span className="size-10 rounded-xl bg-secondary flex items-center justify-center shrink-0 text-foreground">
                      <Icon size={16} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-black tracking-tight truncate">{a.label || 'Address'}</p>
                        {a.isDefault && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-primary/10 text-primary uppercase tracking-widest">
                            Default
                          </span>
                        )}
                        {editing && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-primary text-primary-foreground uppercase tracking-widest">
                            Editing
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{a.address}</p>
                      {a.location && (
                        <p className="text-[9px] text-muted-foreground/50 font-mono mt-0.5">
                          {a.location.latitude.toFixed(5)}, {a.location.longitude.toFixed(5)}
                        </p>
                      )}
                      <p className="text-[9px] text-primary/70 font-bold mt-0.5 flex items-center gap-1">
                        <Pencil size={9} /> Tap to re-search or drag the pin
                      </p>
                    </div>
                  </button>

                  {!a.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(a.id)}
                      className="text-[10px] font-black text-primary px-2 py-1 rounded-md hover:bg-primary/10 shrink-0"
                    >
                      Set default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleStartEdit(a)}
                    className="size-9 rounded-xl hover:bg-primary/10 text-primary flex items-center justify-center shrink-0"
                    aria-label="Edit address"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(a.id)}
                    className="size-9 rounded-xl hover:bg-destructive/10 text-destructive flex items-center justify-center shrink-0"
                    aria-label="Delete address"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* ── Add / Edit Address Form ── */}
        {!showForm ? (
          <button
            type="button"
            onClick={() => { resetForm(); setShowForm(true); }}
            className="w-full h-12 rounded-2xl bg-primary text-white font-black text-sm tracking-tight flex items-center justify-center gap-2 active:scale-[0.99] transition-transform shadow-md shadow-primary/20"
          >
            <Plus size={16} /> Add Address
          </button>
        ) : (
          <div id="address-form" className="rounded-2xl bg-card border border-border/50 p-4 space-y-3 scroll-mt-24">
            <div className="flex items-center justify-between -mt-1 -mb-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                {isEditing ? 'Update address' : 'New address'}
              </p>
              {isEditing && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="size-7 rounded-full bg-secondary/60 hover:bg-secondary flex items-center justify-center text-muted-foreground"
                  aria-label="Cancel edit"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Category selector */}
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
                      active
                        ? 'bg-primary/10 border-primary/40 text-primary'
                        : 'bg-secondary/40 border-border/40 text-foreground',
                    )}
                  >
                    <I size={15} />
                    <span className="text-[10px] font-black">{c.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Label */}
            <input
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder="Label (optional, e.g. Mom's house)"
              style={{ fontSize: '16px' }}
              className="w-full h-11 px-3 rounded-xl bg-secondary/40 border border-border/40 outline-none focus:border-primary/40 font-medium"
            />

            {/* Place autocomplete */}
            <InAppPlaceAutocomplete
              countryRestriction="cm"
              variant="soft"
              value={addressText}
              onInputChange={setAddressText}
              placeholder="Search address"
              inputClassName="w-full h-11 px-3 rounded-xl bg-secondary/40 border border-border/40 outline-none focus:border-primary/40 text-sm font-medium"
              enableCurrentLocation
              onPlaceSelect={place => {
                if (place?.formatted_address) setAddressText(place.formatted_address);
                if (place?.geometry?.location) {
                  const lat = place.geometry.location.lat();
                  const lng = place.geometry.location.lng();
                  setCoords({ latitude: lat, longitude: lng });
                  // Pan the map to the new place
                  if (mapRef.current) {
                    mapRef.current.panTo({ lat, lng });
                    mapRef.current.setZoom(17);
                  }
                }
              }}
            />

            {/* ── Map pin drag ── */}
            {isLoaded && coords && (
              <div className="space-y-2">
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Move size={12} className="text-primary" />
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                      Drag pin to fine-tune
                    </p>
                  </div>
                  <p className="text-[9px] font-mono text-muted-foreground/60">
                    {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
                  </p>
                </div>

                {/* Map container */}
                <div className="relative rounded-2xl overflow-hidden border border-border/50 h-48 shadow-sm">
                  <GoogleMap
                    onLoad={m => {
                      mapRef.current = m;
                      m.setCenter(mapCenter);
                      m.setZoom(17);
                    }}
                    mapContainerStyle={mapContainerStyle}
                    center={mapCenter}
                    zoom={17}
                    options={mapOptions}
                  >
                    <AdvancedMarker
                      position={mapCenter}
                      draggable
                      onDragStart={() => setIsDragging(true)}
                      onDragEnd={handleMarkerDragEnd}
                      icon={
                        isLoaded && window.google
                          ? {
                              url: '/location-pin.svg',
                              scaledSize: new window.google.maps.Size(38, 38),
                              anchor: new window.google.maps.Point(19, 38),
                            }
                          : undefined
                      }
                    />
                  </GoogleMap>

                  {/* Dragging overlay */}
                  {isDragging && (
                    <div className="absolute inset-0 bg-primary/5 pointer-events-none flex items-end justify-center pb-3">
                      <div className="bg-black/70 text-white text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full">
                        Adjusting location…
                      </div>
                    </div>
                  )}

                  {/* Crosshair hint */}
                  {!isDragging && (
                    <div className="absolute top-2 right-2 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-sm rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 shadow-sm border border-border/30">
                      <Navigation2 size={10} className="text-primary" />
                      <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 dark:text-zinc-300">
                        Drag to adjust
                      </span>
                    </div>
                  )}
                </div>

                {/* Accuracy hint */}
                <p className="text-[9px] text-muted-foreground/60 text-center font-medium">
                  Drag the pin to your exact door or entrance for better pickup accuracy.
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={resetForm}
                className="flex-1 h-11 rounded-xl bg-secondary text-foreground font-black text-sm tracking-tight"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !addressText.trim()}
                className="flex-1 h-11 rounded-xl bg-primary text-white font-black text-sm tracking-tight flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                {isEditing ? 'Update' : 'Save'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
