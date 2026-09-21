import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, TouchableOpacity } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { S, Cta } from '../../lib/ui';
import { api } from '../../lib/api';
import { useSession } from '../../lib/store';

interface MineItem {
  id: string;
  status: string;
  views: number;
  saves: number;
  inquiries: number;
  price_minor: number;
  title: string;
}

export default function RealtorDashboard() {
  const router = useRouter();
  const kycStatus = useSession((s) => s.kycStatus);
  const [items, setItems] = useState<MineItem[]>([]);
  const [viewings, setViewings] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [mine, kyc, upcoming] = await Promise.all([
        api.get<{ items: MineItem[] }>('/api/listings?mine=1&limit=100'),
        api.get<{ status: string; tier: number }>('/api/kyc/status').catch(() => null),
        api.get<{ items: unknown[] }>('/api/listings/viewings/mine').catch(() => ({ items: [] })),
      ]);
      setItems(mine.items);
      if (kyc) useSession.getState().setKyc(kyc.status, kyc.tier);
      setViewings(upcoming.items.length);
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const locked = kycStatus !== 'VERIFIED';
  const sum = (f: (i: MineItem) => number) => items.reduce((a, i) => a + f(i), 0);
  const live = items.filter((i) => i.status === 'live').length;
  const kpis = [
    { label: 'Live', value: live },
    { label: 'Views', value: sum((i) => i.views) },
    { label: 'Saves', value: sum((i) => i.saves) },
    { label: 'Inquiries', value: sum((i) => i.inquiries) },
    { label: 'Viewings', value: viewings },
    { label: 'Pipeline', value: sum((i) => (i.status === 'live' ? i.price_minor : 0)) },
  ];
  const recent = [...items].sort((a, b) => b.views - a.views).slice(0, 3);
  const maxViews = Math.max(1, ...items.map((i) => i.views));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#0F0F0F' }}
      contentContainerStyle={[S.container, { justifyContent: 'flex-start', paddingTop: 64 }]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load().catch(() => {})} />}
    >
      <Text style={S.title}>Dashboard</Text>
      {locked && (
        <View style={{ marginTop: 12, backgroundColor: '#3A2A10', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#8A6D1B' }}>
          <Text style={{ color: '#FCD34D', fontWeight: '800' }}>Publishing locked — KYC {kycStatus.toLowerCase().replace('_', ' ')}</Text>
          <View style={{ marginTop: 12 }}>
            <Cta title="Verify now" onPress={() => router.push('/kyc/' as never)} />
          </View>
        </View>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
        {kpis.map((k) => (
          <View key={k.label} style={{ width: '31%', backgroundColor: '#1A1A1A', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#27272A' }}>
            <Text style={{ color: '#FFF', fontSize: 20, fontWeight: '800' }}>
              {k.label === 'Pipeline' ? `${(k.value / 1000000).toFixed(k.value >= 1000000 ? 1 : 2)}M` : k.value.toLocaleString()}
            </Text>
            <Text style={{ color: '#A1A1AA', fontSize: 11, fontWeight: '700', marginTop: 2 }}>{k.label}</Text>
          </View>
        ))}
      </View>

      <Text style={[S.label, { marginTop: 20 }]}>Top by views</Text>
      {recent.length === 0 && <Text style={S.sub}>No listings yet — create your first one.</Text>}
      {recent.map((l) => (
        <View key={l.id} style={{ marginTop: 8 }}>
          <Text style={{ color: '#FFF', fontWeight: '700' }} numberOfLines={1}>{l.title}</Text>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: '#1A1A1A', marginTop: 4 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#DC2626', width: `${Math.max(4, Math.round((l.views / maxViews) * 100))}%` }} />
          </View>
        </View>
      ))}

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
        <TouchableOpacity onPress={() => router.push('/listings/new' as never)} accessibilityRole="button" accessibilityLabel="New listing"
          style={{ flex: 1, borderRadius: 12, padding: 14, backgroundColor: '#DC2626', alignItems: 'center' }}>
          <Text style={{ color: '#FFF', fontWeight: '800' }}>+ New listing</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.push('/(tabs)/inbox' as never)} accessibilityRole="button" accessibilityLabel="Inbox"
          style={{ flex: 1, borderRadius: 12, padding: 14, backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#27272A', alignItems: 'center' }}>
          <Text style={{ color: '#FFF', fontWeight: '800' }}>Inbox</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
