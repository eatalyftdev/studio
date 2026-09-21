import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import { S, Cta } from '../../lib/ui';
import { useOnboarding, useSession, type RealtorRole } from '../../lib/store';

const ROLES: Array<{ id: RealtorRole; label: string }> = [
  { id: 'realtor', label: 'Realtor / Agent' },
  { id: 'owner', label: 'Property Owner' },
  { id: 'hotel_manager', label: 'Hotel / Property Manager' },
];

const LANGS = ['French', 'English', 'Both'];

export default function ProfileSetupScreen() {
  const router = useRouter();
  const ob = useOnboarding();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 });
    if (!res.canceled && res.assets[0]) ob.set({ photoUrl: res.assets[0].uri });
  };

  const submit = async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setError('Signed out — sign in again.');
      return;
    }
    if (!ob.agencyName.trim() && ob.role !== 'owner') {
      setError('Agency name is required (owners may skip).');
      return;
    }
    setWorking(true);
    setError(null);
    try {
      await setDoc(doc(db, 'realtors', uid), {
        uid,
        role: ob.role,
        email: auth.currentUser?.email ?? null,
        phone: ob.phone,
        countryCode: ob.countryCode,
        cityId: ob.cityId,
        cityName: ob.cityName,
        neighborhoodId: ob.neighborhoodId || null,
        neighborhood: ob.neighborhood || null,
        photoUrl: ob.photoUrl,
        agencyName: ob.agencyName.trim(),
        licence: ob.licence.trim() || null,
        languages: ob.languages,
        bio: ob.bio.trim() || null,
        kycStatus: 'NOT_STARTED',
        kycTier: 0,
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      useSession.getState().setSession(uid);
      router.replace('/kyc/' as never);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save profile.');
    } finally {
      setWorking(false);
    }
  };

  const toggleLang = (l: string) => {
    ob.set({ languages: ob.languages.includes(l) ? ob.languages.filter((x) => x !== l) : [...ob.languages, l] });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#0F0F0F' }} contentContainerStyle={[S.container, { justifyContent: 'flex-start', paddingTop: 72 }]}>
      <Text style={S.title}>Set up your profile</Text>
      <Text style={S.sub}>{ob.cityName || ob.countryCode} · Publishing unlocks after KYC.</Text>

      <Text style={S.label}>I am a</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {ROLES.map((r) => (
          <TouchableOpacity
            key={r.id}
            onPress={() => ob.set({ role: r.id })}
            accessibilityRole="button"
            accessibilityLabel={r.label}
            accessibilityState={{ selected: ob.role === r.id }}
            style={{
              flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center',
              backgroundColor: ob.role === r.id ? '#DC2626' : '#1A1A1A',
              borderWidth: 1, borderColor: ob.role === r.id ? '#DC2626' : '#27272A',
            }}
          >
            <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700', textAlign: 'center' }}>{r.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity onPress={() => pickPhoto().catch(() => Alert.alert('Photo unavailable'))} accessibilityRole="button" accessibilityLabel="Pick profile photo"
        style={{ marginTop: 16, borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#27272A' }}>
        <Text style={{ color: '#FFF' }}>{ob.photoUrl ? '✓ Photo selected' : 'Add profile photo'}</Text>
      </TouchableOpacity>

      <Text style={S.label}>Agency name</Text>
      <TextInput style={S.input} value={ob.agencyName} onChangeText={(v) => ob.set({ agencyName: v })} placeholder="Agence …" placeholderTextColor="#71717A" accessibilityLabel="Agency name" />
      <Text style={S.label}>Licence / registration no.</Text>
      <TextInput style={S.input} value={ob.licence} onChangeText={(v) => ob.set({ licence: v })} placeholder="Optional" placeholderTextColor="#71717A" accessibilityLabel="Licence number" />

      <Text style={S.label}>Languages</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        {LANGS.map((l) => (
          <TouchableOpacity key={l} onPress={() => toggleLang(l)} accessibilityRole="button" accessibilityLabel={l}
            style={{ flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', backgroundColor: ob.languages.includes(l) ? '#DC2626' : '#1A1A1A', borderWidth: 1, borderColor: '#27272A' }}>
            <Text style={{ color: '#FFF', fontWeight: '700' }}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={S.label}>Bio</Text>
      <TextInput style={[S.input, { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 }]} value={ob.bio} onChangeText={(v) => ob.set({ bio: v })} multiline maxLength={500} placeholder="Trusted Douala realtor…" placeholderTextColor="#71717A" accessibilityLabel="Bio" />

      {error && <Text style={S.error} accessibilityRole="alert">{error}</Text>}
      <Cta title={working ? 'Saving…' : 'Continue to verification'} onPress={submit} disabled={working} />
    </ScrollView>
  );
}
