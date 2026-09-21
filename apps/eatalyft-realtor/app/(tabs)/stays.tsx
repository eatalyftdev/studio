import React, { useCallback, useState } from 'react';
import { View, Text, FlatList } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { S } from '../../lib/ui';
import { api } from '../../lib/api';

interface Stay {
  id: string;
  title: string;
  status: string;
  city_name: string;
  views: number;
}

interface StayBooking {
  id: string;
  code: string;
  check_in: string;
  check_out: string;
  guest_name: string;
  total_minor: number;
  status: string;
}

export default function StaysScreen() {
  const [stays, setStays] = useState<Stay[]>([]);
  const [bookings, setBookings] = useState<StayBooking[]>([]);

  const load = useCallback(async () => {
    try {
      const mine = await api.get<{ items: Stay[] }>('/api/listings?mine=1&limit=100');
      setStays(mine.items.filter((l) => (l as unknown as { kind: string }).kind === 'hotel'));
      // Manager reservations feed (works when this realtor also manages hotel
      // properties; otherwise empty — stays list above still stands).
      try {
        const b = await api.get<{ items: StayBooking[] }>('/api/hotel/manage/bookings');
        setBookings(b.items.slice(0, 50));
      } catch {
        // not a hotel manager
      }
    } catch {
      // offline
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  return (
    <View style={[S.container, { justifyContent: 'flex-start', paddingTop: 64 }]}>
      <Text style={S.title}>Stays</Text>
      <Text style={S.sub}>Hotel / short-stay listings + their reservations. Full property management lives in the hotel portal.</Text>
      <Text style={[S.label, { marginTop: 16 }]}>Hotel listings ({stays.length})</Text>
      <FlatList
        data={stays}
        keyExtractor={(i) => i.id}
        ListEmptyComponent={<Text style={S.sub}>No hotel-kind listings. Create one with kind “hotel”.</Text>}
        renderItem={({ item }) => (
          <View style={{ backgroundColor: '#1A1A1A', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#27272A' }}>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>{item.title}</Text>
            <Text style={{ color: '#A1A1AA', marginTop: 2 }}>{item.city_name} · {item.status} · 👁 {item.views}</Text>
          </View>
        )}
      />
      <Text style={S.label}>Recent reservations ({bookings.length})</Text>
      <FlatList
        data={bookings}
        keyExtractor={(i) => i.id}
        ListEmptyComponent={<Text style={S.sub}>No reservations yet.</Text>}
        renderItem={({ item }) => (
          <View style={{ backgroundColor: '#1A1A1A', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#27272A' }}>
            <Text style={{ color: '#FFF', fontWeight: '800' }}>🎫 {item.code}</Text>
            <Text style={{ color: '#A1A1AA', marginTop: 2 }}>{item.guest_name} · {item.check_in} → {item.check_out} · {item.status}</Text>
            <Text style={{ color: '#FFF', fontWeight: '700', marginTop: 2 }}>{item.total_minor.toLocaleString()} XAF</Text>
          </View>
        )}
      />
    </View>
  );
}
