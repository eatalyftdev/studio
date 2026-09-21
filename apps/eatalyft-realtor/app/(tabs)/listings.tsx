import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, TextInput, Alert } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { S, Cta } from '../../lib/ui';
import { api } from '../../lib/api';

const TABS = ['all', 'draft', 'pending_review', 'live', 'paused', 'rejected', 'sold', 'rented', 'expired', 'flagged'] as const;

interface Item {
  id: string;
  title: string;
  status: string;
  price_minor: number;
  currency: string;
  city_name: string;
  views: number;
  saves: number;
  inquiries: number;
  rejection_reason: string | null;
}

export default function ListingsScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ mine: '1', limit: '100', sort });
      if (tab !== 'all') params.set('status', tab);
      const j = await api.get<{ items: Item[] }>(`/api/listings?${params}`);
      setItems(j.items);
      setSelected([]);
    } catch {
      // offline — keep last
    } finally {
      setLoading(false);
    }
  }, [tab, sort]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((i) => i.title.toLowerCase().includes(needle));
  }, [items, q]);

  const toggleSelect = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const bulk = async (status: 'paused' | 'expired') => {
    if (selected.length === 0) return;
    try {
      await Promise.all(selected.map((id) => api.patch(`/api/listings/${id}`, { status })));
      await load();
    } catch {
      Alert.alert('Bulk action partially failed — list refreshed.');
      await load();
    }
  };

  return (
    <View style={[S.container, { justifyContent: 'flex-start', paddingTop: 64 }]}>
      <Text style={S.title}>Listings</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <TextInput
          style={[S.input, { flex: 1, marginTop: 0 }]}
          value={q}
          onChangeText={setQ}
          placeholder="Search mine…"
          placeholderTextColor="#71717A"
          accessibilityLabel="Search listings"
        />
        <TouchableOpacity
          onPress={() => setSort((s) => (s === 'newest' ? 'price_desc' : s === 'price_desc' ? 'price_asc' : 'newest'))}
          accessibilityRole="button"
          accessibilityLabel="Change sort"
          style={{ borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#27272A' }}
        >
          <Text style={{ color: '#FFF', fontWeight: '700' }}>{sort === 'newest' ? 'New' : sort === 'price_desc' ? '$$$' : '$'}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        horizontal
        data={TABS as unknown as string[]}
        keyExtractor={(t) => t}
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: 12, maxHeight: 44 }}
        renderItem={({ item: t }) => (
          <TouchableOpacity
            onPress={() => setTab(t as (typeof TABS)[number])}
            accessibilityRole="button"
            accessibilityLabel={`Filter ${t}`}
            style={{ borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, backgroundColor: tab === t ? '#DC2626' : '#1A1A1A', borderWidth: 1, borderColor: '#27272A' }}
          >
            <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>{t.replace('_', ' ')}</Text>
          </TouchableOpacity>
        )}
      />

      {selected.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <TouchableOpacity onPress={() => bulk('paused')} accessibilityRole="button" accessibilityLabel="Pause selected"
            style={{ flex: 1, borderRadius: 12, padding: 12, backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#27272A', alignItems: 'center' }}>
            <Text style={{ color: '#FFF', fontWeight: '700' }}>Pause ({selected.length})</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => bulk('expired')} accessibilityRole="button" accessibilityLabel="Retire selected"
            style={{ flex: 1, borderRadius: 12, padding: 12, backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#27272A', alignItems: 'center' }}>
            <Text style={{ color: '#FFF', fontWeight: '700' }}>Retire ({selected.length})</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <Text style={[S.sub, { marginTop: 24 }]}>Loading…</Text>
      ) : (
        <FlatList
          style={{ marginTop: 12 }}
          data={filtered}
          keyExtractor={(i) => i.id}
          ListEmptyComponent={<Text style={S.sub}>No listings in this state.</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => router.push(`/listings/${item.id}` as never)}
              onLongPress={() => toggleSelect(item.id)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              style={{
                backgroundColor: '#1A1A1A', borderRadius: 12, padding: 14, marginBottom: 10,
                borderWidth: selected.includes(item.id) ? 2 : 1,
                borderColor: selected.includes(item.id) ? '#DC2626' : '#27272A',
              }}
            >
              <Text style={{ color: '#FFF', fontWeight: '800' }}>{item.title}</Text>
              <Text style={{ color: '#A1A1AA', marginTop: 2 }}>{item.city_name} · {item.price_minor.toLocaleString()} {item.currency}</Text>
              <Text style={{ color: item.status === 'rejected' || item.status === 'flagged' ? '#EF4444' : '#A1A1AA', marginTop: 4, fontSize: 12, fontWeight: '700' }}>
                {item.status.toUpperCase()} · 👁 {item.views} · ♥ {item.saves} · ✉ {item.inquiries}
              </Text>
              {(item.status === 'rejected' || item.status === 'flagged') && item.rejection_reason && (
                <Text style={{ color: '#EF4444', fontSize: 12, marginTop: 2 }}>{item.rejection_reason}</Text>
              )}
            </TouchableOpacity>
          )}
        />
      )}
      <Cta title="+ New listing" onPress={() => router.push('/listings/new' as never)} />
    </View>
  );
}
