import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Image, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { S, Cta } from '../../lib/ui';
import { api } from '../../lib/api';
import { useOnboarding } from '../../lib/store';

type Kind = 'rent' | 'sale' | 'wanted' | 'hotel' | 'other';

interface Photo {
  localUri?: string;
  url?: string;
  order: number;
  pending: boolean;
  failed?: boolean;
  caption?: string;
}

/** Server truth is app_settings listing_photo_cap (default 20); client mirrors it. */
const PHOTO_CAP = 20;

const OUTBOX_KEY = 'realtor.photo_outbox';

async function readOutbox(): Promise<Photo[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(OUTBOX_KEY)) ?? '[]') as Photo[];
  } catch {
    return [];
  }
}

export default function ListingWizard() {
  const router = useRouter();
  const ob = useOnboarding();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<Kind>('rent');
  const [category, setCategory] = useState('apartment');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('XAF');
  const [amenities, setAmenities] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [availability, setAvailability] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);

  // Flush offline photo outbox when online.
  useEffect(() => {
    (async () => {
      const pending = (await readOutbox()).filter((p) => p.pending && p.localUri);
      if (pending.length === 0) return;
      for (const p of pending) {
        try {
          const up = await uploadLocal(p.localUri as string, p.order);
          p.url = up.url;
          p.pending = false;
        } catch {
          // stays queued
        }
      }
      await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(pending)).catch(() => {});
      setPhotos((prev) => {
        const byOrder = new Map(pending.map((p) => [p.order, p]));
        return prev.map((x) => byOrder.get(x.order) ?? x);
      });
    })().catch(() => {});
  }, []);

  const renumber = (list: Photo[]): Photo[] => list.map((x, i) => ({ ...x, order: i }));

  const pickPhoto = async () => {
    if (photos.length >= PHOTO_CAP) {
      Alert.alert('Limit', `Max ${PHOTO_CAP} photos per listing.`);
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: Math.min(PHOTO_CAP - photos.length, 10),
      quality: 0.6,
      exif: false, // strip EXIF/GPS at pick time
    });
    if (res.canceled || res.assets.length === 0) return;
    const fresh: Photo[] = res.assets.map((a, i) => ({ localUri: a.uri, order: photos.length + i, pending: true }));
    setPhotos((p) => [...p, ...fresh]);
    for (const entry of fresh) {
      try {
        const up = await uploadLocal(entry.localUri as string, entry.order);
        setPhotos((p) => p.map((x) => (x.order === entry.order ? { ...x, url: up.url, pending: false, failed: false } : x)));
      } catch {
        // Offline → queue for later (outbox survives restarts).
        setPhotos((p) => p.map((x) => (x.order === entry.order ? { ...x, failed: true } : x)));
        const box = await readOutbox();
        await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify([...box, entry])).catch(() => {});
      }
    }
  };

  const retryPhoto = async (order: number) => {
    const entry = photos.find((p) => p.order === order);
    if (!entry?.localUri) return;
    setPhotos((p) => p.map((x) => (x.order === order ? { ...x, pending: true, failed: false } : x)));
    try {
      const up = await uploadLocal(entry.localUri, order);
      setPhotos((p) => p.map((x) => (x.order === order ? { ...x, url: up.url, pending: false } : x)));
    } catch {
      setPhotos((p) => p.map((x) => (x.order === order ? { ...x, pending: false, failed: true } : x)));
    }
  };

  const removePhoto = (order: number) => setPhotos((p) => renumber(p.filter((x) => x.order !== order)));
  const movePhoto = (order: number, dir: -1 | 1) => setPhotos((p) => {
    const i = p.findIndex((x) => x.order === order);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= p.length) return p;
    const next = [...p];
    const [moved] = next.splice(i, 1);
    next.splice(j, 0, moved as Photo);
    return renumber(next);
  });
  const setCover = (order: number) => setPhotos((p) => {
    const i = p.findIndex((x) => x.order === order);
    if (i <= 0) return p;
    const next = [...p];
    const [cover] = next.splice(i, 1);
    next.unshift(cover as Photo);
    return renumber(next);
  });
  const setCaption = (order: number, caption: string) => setPhotos((p) => p.map((x) => (x.order === order ? { ...x, caption: caption.slice(0, 140) } : x)));

  const canNext = (): boolean => {
    if (step === 1) return title.trim().length >= 8 && Number(price) > 0;
    if (step === 2) return ob.cityId.length > 0;
    return true;
  };

  const payload = (draft: boolean) => ({
    kind,
    category,
    title: title.trim(),
    description: description.trim(),
    priceMinor: Math.round(Number(price) || 0),
    currency,
    countryCode: ob.countryCode,
    cityId: ob.cityId || undefined,
    cityName: ob.cityName,
    neighborhood: ob.neighborhood || undefined,
    amenities: amenities.split(',').map((a) => a.trim()).filter(Boolean).slice(0, 40),
    photos: photos.filter((p) => p.url).map((p) => ({ url: p.url as string, order: p.order, caption: p.caption ?? '', alt: p.caption ?? '' })),
    documents: [],
    availability: availability ? { note: availability } : {},
    draft,
  });

  const save = async (draft: boolean) => {
    setWorking(true);
    setError(null);
    try {
      const j = await api.post<{ id: string; status: string }>('/api/listings', payload(draft));
      if (draft) {
        setDraftId(j.id);
        return j.id;
      }
      router.replace('/(tabs)/listings' as never);
      return j.id;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
      return null;
    } finally {
      setWorking(false);
    }
  };

  const KINDS: Kind[] = ['rent', 'sale', 'wanted', 'hotel', 'other'];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#0F0F0F' }} contentContainerStyle={[S.container, { justifyContent: 'flex-start', paddingTop: 64 }]}>
      <Text style={S.title}>New listing ({step + 1}/6)</Text>

      {step === 0 && (
        <View>
          <Text style={S.label}>Type</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {KINDS.map((k) => (
              <TouchableOpacity key={k} onPress={() => setKind(k)} accessibilityRole="button" accessibilityLabel={k}
                style={{ borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: kind === k ? '#DC2626' : '#1A1A1A', borderWidth: 1, borderColor: '#27272A' }}>
                <Text style={{ color: '#FFF', fontWeight: '700', textTransform: 'capitalize' }}>{k}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={S.label}>Category</Text>
          <TextInput style={S.input} value={category} onChangeText={setCategory} placeholder="apartment, land, villa…" placeholderTextColor="#71717A" accessibilityLabel="Category" />
        </View>
      )}

      {step === 1 && (
        <View>
          <Text style={S.label}>Title (min 8 chars)</Text>
          <TextInput style={S.input} value={title} onChangeText={setTitle} maxLength={120} accessibilityLabel="Title" />
          <Text style={S.label}>Description</Text>
          <TextInput style={[S.input, { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 }]} value={description} onChangeText={setDescription} multiline maxLength={5000} accessibilityLabel="Description" />
          <Text style={S.label}>Price (minor units, e.g. XAF amount)</Text>
          <TextInput style={S.input} value={price} onChangeText={setPrice} keyboardType="numeric" accessibilityLabel="Price in minor units" />
          <Text style={S.label}>Currency</Text>
          <TextInput style={S.input} value={currency} onChangeText={(v) => setCurrency(v.toUpperCase())} maxLength={3} autoCapitalize="characters" accessibilityLabel="Currency" />
        </View>
      )}

      {step === 2 && (
        <View>
          <Text style={[S.sub, { textAlign: 'left' }]}>Market: {ob.countryCode} · {ob.cityName || 'unset'} {ob.neighborhood ? `· ${ob.neighborhood}` : ''}</Text>
          <Text style={[S.sub, { textAlign: 'left', marginTop: 8 }]}>Change it in onboarding location (profile setup keeps this market).</Text>
        </View>
      )}

      {step === 3 && (
        <View>
          <Text style={S.label}>Photos ({photos.length}/{PHOTO_CAP}, compressed) — first is the cover</Text>
          <View style={{ gap: 10, marginTop: 8 }}>
            {photos.map((p) => (
              <View key={p.order} style={{ backgroundColor: '#1A1A1A', borderRadius: 12, padding: 10, borderWidth: p.order === 0 ? 2 : 1, borderColor: p.order === 0 ? '#DC2626' : '#27272A' }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {p.url || p.localUri ? (
                    <Image source={{ uri: (p.url ?? p.localUri) as string }} style={{ width: 96, height: 96, borderRadius: 12, opacity: p.pending ? 0.5 : 1 }} />
                  ) : null}
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={{ color: '#FFF', fontWeight: '700' }}>{p.order === 0 ? '★ Cover' : `Photo ${p.order + 1}`}{p.pending ? ' · uploading…' : ''}{p.failed ? ' · failed' : ''}</Text>
                    <TextInput value={p.caption ?? ''} onChangeText={(v) => setCaption(p.order, v)} placeholder="Caption / alt text…" placeholderTextColor="#71717A" maxLength={140} accessibilityLabel={`Caption for photo ${p.order + 1}`}
                      style={{ backgroundColor: '#0F0F0F', color: '#FFF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 }} />
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {p.order > 0 && <TouchableOpacity onPress={() => movePhoto(p.order, -1)} accessibilityLabel="Move earlier"><Text style={{ color: '#60A5FA' }}>◀</Text></TouchableOpacity>}
                      <TouchableOpacity onPress={() => movePhoto(p.order, 1)} accessibilityLabel="Move later"><Text style={{ color: '#60A5FA' }}>▶</Text></TouchableOpacity>
                      {p.order > 0 && <TouchableOpacity onPress={() => setCover(p.order)} accessibilityLabel="Set as cover"><Text style={{ color: '#FBBF24' }}>★ Cover</Text></TouchableOpacity>}
                      <TouchableOpacity onPress={() => removePhoto(p.order)} accessibilityLabel={`Remove photo ${p.order + 1}`}><Text style={{ color: '#F87171' }}>Delete</Text></TouchableOpacity>
                      {p.failed && <TouchableOpacity onPress={() => retryPhoto(p.order)} accessibilityLabel="Retry upload"><Text style={{ color: '#34D399' }}>↻ Retry</Text></TouchableOpacity>}
                    </View>
                  </View>
                </View>
              </View>
            ))}
            <TouchableOpacity onPress={() => pickPhoto().catch(() => Alert.alert('Photo unavailable'))} accessibilityRole="button" accessibilityLabel="Add photos"
              style={{ borderRadius: 12, backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#27272A', alignItems: 'center', justifyContent: 'center', paddingVertical: 16 }}>
              <Text style={{ color: '#FFF', fontSize: 16 }}>+ Add photos (multi-select)</Text>
            </TouchableOpacity>
          </View>
          {photos.some((p) => p.pending) && <Text style={[S.sub, { textAlign: 'left', marginTop: 8 }]}>Some photos are queued offline and will upload automatically.</Text>}
        </View>
      )}

      {step === 4 && (
        <View>
          <Text style={S.label}>Amenities (comma separated)</Text>
          <TextInput style={S.input} value={amenities} onChangeText={setAmenities} placeholder="pool, parking, wifi" placeholderTextColor="#71717A" accessibilityLabel="Amenities" />
          <Text style={S.label}>Availability note</Text>
          <TextInput style={S.input} value={availability} onChangeText={setAvailability} placeholder="Available now, visits weekends…" placeholderTextColor="#71717A" accessibilityLabel="Availability" />
        </View>
      )}

      {step === 5 && (
        <View>
          <Text style={[S.sub, { textAlign: 'left' }]}>{kind.toUpperCase()} · {title}</Text>
          <Text style={[S.sub, { textAlign: 'left' }]}>{price} {currency} · {ob.cityName} {ob.neighborhood}</Text>
          <Text style={[S.sub, { textAlign: 'left' }]}>{photos.filter((p) => p.url).length} photos uploaded{photos.some((p) => p.pending) ? ' (some pending — submit anyway, they attach on upload)' : ''}</Text>
        </View>
      )}

      {error && <Text style={S.error} accessibilityRole="alert">{error}</Text>}

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {step > 0 && (
          <View style={{ flex: 1 }}>
            <Cta title="Back" onPress={() => setStep((s) => s - 1)} />
          </View>
        )}
        <View style={{ flex: 2 }}>
          {step < 5 ? (
            <Cta title="Continue" onPress={() => setStep((s) => s + 1)} disabled={!canNext()} />
          ) : (
            <Cta title={working ? 'Submitting…' : 'Submit for review'} onPress={() => save(false).catch(() => {})} disabled={working} />
          )}
        </View>
      </View>
      <Cta title={draftId ? 'Draft saved ✓' : 'Save draft'} onPress={() => save(true).catch(() => {})} disabled={working} />
    </ScrollView>
  );
}

async function uploadLocal(localUri: string, order: number): Promise<{ url: string }> {
  const { api: client } = await import('../../lib/api');
  // expo-file-system reads the picked file as base64 (queued offline on failure).
  // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
  const FS = require('expo-file-system') as { readAsStringAsync: (uri: string, opts: { encoding: string }) => Promise<string> };
  const b64 = await FS.readAsStringAsync(localUri, { encoding: 'base64' });
  const j = await client.post<{ url: string }>('/api/listings/photos', {
    filename: `photo-${order}.jpg`,
    contentType: 'image/jpeg',
    dataBase64: b64,
  });
  return { url: j.url };
}
