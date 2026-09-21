import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TextInput, Alert } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { S, Cta } from '../../lib/ui';
import { api } from '../../lib/api';
import { useSession } from '../../lib/store';

export default function RealtorProfile() {
  const router = useRouter();
  const uid = useSession((s) => s.uid);
  const kycStatus = useSession((s) => s.kycStatus);
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [payout, setPayout] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!uid) return;
    try {
      const snap = await getDoc(doc(db, 'realtors', uid));
      if (snap.exists()) {
        const d = snap.data() as Record<string, unknown>;
        setProfile(d);
        if (typeof d.payoutDetails === 'string') setPayout(d.payoutDetails);
      }
    } catch {
      // offline
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const savePayout = async () => {
    if (!uid || !payout.trim()) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'realtors', uid), { payoutDetails: payout.trim(), updatedAt: new Date().toISOString() });
      await load();
    } catch {
      Alert.alert('Offline', 'Could not save. Retry when connected.');
    } finally {
      setSaving(false);
    }
  };

  const deleteAccount = () => {
    Alert.alert('Delete account?', 'Your realtor profile deactivates immediately. Listings stay visible until they expire.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          api
            .post('/api/user/request-deletion', { confirm: true, reason: 'realtor-app' })
            .then(() => signOut(auth).catch(() => {}))
            .then(() => {
              useSession.getState().setSession(null);
              router.replace('/(auth)/welcome' as never);
            })
            .catch(() => Alert.alert('Failed', 'Could not delete. Contact support.'));
        },
      },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#0F0F0F' }} contentContainerStyle={[S.container, { justifyContent: 'flex-start', paddingTop: 64 }]}>
      <Text style={S.title}>Profile</Text>
      <Text style={S.sub}>{(profile?.agencyName as string) ?? ''} · KYC {kycStatus}</Text>
      {kycStatus === 'VERIFIED' && (
        <Text style={{ color: '#22C55E', fontWeight: '800', marginTop: 4 }}>✓ Verified realtor</Text>
      )}

      <Text style={S.label}>Public preview</Text>
      <View style={{ backgroundColor: '#1A1A1A', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#27272A', marginTop: 8 }}>
        <Text style={{ color: '#FFF', fontWeight: '800' }}>{String(profile?.agencyName ?? '—')}</Text>
        <Text style={{ color: '#A1A1AA', marginTop: 2 }}>{String(profile?.cityName ?? '')} {String(profile?.neighborhood ?? '')}</Text>
        <Text style={{ color: '#A1A1AA', marginTop: 2 }} numberOfLines={3}>{String(profile?.bio ?? 'No bio yet.')}</Text>
      </View>

      <Text style={S.label}>Payout details (MoMo / bank)</Text>
      <TextInput
        style={S.input}
        value={payout}
        onChangeText={setPayout}
        placeholder={String(profile?.payoutDetails ?? 'MTN MoMo 6XX XXX XXX')}
        placeholderTextColor="#71717A"
        accessibilityLabel="Payout details"
      />
      <View style={{ marginTop: 8 }}>
        <Cta title={saving ? 'Saving…' : 'Save payout details'} onPress={() => savePayout().catch(() => {})} disabled={saving || !payout.trim()} />
      </View>

      <View style={{ marginTop: 8 }}>
        <Cta title="Identity verification" onPress={() => router.push('/kyc/' as never)} />
      </View>
      <View style={{ marginTop: 8 }}>
        <Cta title="Delete account" onPress={deleteAccount} />
      </View>
      <View style={{ marginTop: 8 }}>
        <Cta
          title="Sign out"
          onPress={() => {
            signOut(auth)
              .catch(() => {})
              .finally(() => {
                useSession.getState().setSession(null);
                router.replace('/(auth)/welcome' as never);
              });
          }}
        />
      </View>
    </ScrollView>
  );
}
