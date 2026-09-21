import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { S, Cta } from '../../lib/ui';
import { api } from '../../lib/api';

interface Detail {
  id: string;
  title: string;
  description: string;
  status: string;
  kind: string;
  price_minor: number;
  currency: string;
  city_name: string;
  neighborhood: string;
  views: number;
  saves: number;
  inquiries: number;
  rejection_reason: string | null;
  photos: Array<{ url: string; order: number }>;
}

export default function ListingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [item, setItem] = useState<Detail | null>(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      const j = await api.get<{ item: Detail }>(`/api/listings/${id}`);
      setItem(j.item);
    } catch {
      // offline
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setWorking(true);
    try {
      await fn();
      await load();
      if (done) Alert.alert(done);
    } catch (e) {
      Alert.alert('Failed', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setWorking(false);
    }
  };

  if (!item) {
    return (
      <View style={S.container}>
        <Text style={S.sub}>Loading…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#0F0F0F' }} contentContainerStyle={[S.container, { justifyContent: 'flex-start', paddingTop: 64 }]}>
      <Text style={S.title}>{item.title}</Text>
      <Text style={S.sub}>{item.kind} · {item.status.toUpperCase()} · {item.city_name} {item.neighborhood}</Text>
      <Text style={{ color: '#FFF', fontSize: 22, fontWeight: '800', marginTop: 12 }}>
        {item.price_minor.toLocaleString()} {item.currency}
      </Text>
      <Text style={[S.sub, { textAlign: 'left', marginTop: 8 }]}>{item.description || 'No description.'}</Text>
      <Text style={[S.sub, { textAlign: 'left', marginTop: 8 }]}>
        👁 {item.views} · ♥ {item.saves} · ✉ {item.inquiries} · 📷 {item.photos.length}
      </Text>
      {item.rejection_reason && (
        <Text style={{ color: '#EF4444', marginTop: 8 }}>Moderation: {item.rejection_reason}</Text>
      )}
      <View style={{ height: 12 }} />
      <Cta title={item.status === 'paused' ? 'Resume (re-review)' : 'Pause'} onPress={() => act(() => api.patch(`/api/listings/${id}`, { status: item.status === 'paused' ? 'pending_review' : 'paused' }), '')} disabled={working} />
      <Cta title="Duplicate as draft" onPress={() => act(() => api.post(`/api/listings/${id}`, { duplicate: true }), 'Draft copy created.')} disabled={working} />
      <Cta
        title="Retire"
        onPress={() =>
          Alert.alert('Retire listing?', 'It leaves search immediately but stays in history.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Retire', style: 'destructive', onPress: () => act(() => api.del(`/api/listings/${id}`), 'Retired.') },
          ])
        }
        disabled={working}
      />
      <Cta title="Back to listings" onPress={() => router.back()} />
    </ScrollView>
  );
}
