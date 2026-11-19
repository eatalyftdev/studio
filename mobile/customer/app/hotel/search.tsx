/**
 * Customer app — hotel search + book + trips (Phase 5, API-native).
 * Replaces the Firestore-direct stub flow with the booking backend:
 * search → rooms → hold → confirm/charge → voucher + trips.
 */
import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, Modal, Alert, ScrollView } from 'react-native';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { api, ApiError } from '../../../shared/api';

interface Hit {
  id: string;
  name: string;
  stars: number;
  rating: number;
  review_count: number;
  city_name: string;
  fromPriceMinor: number | null;
  currency?: string;
  free_cancellation: boolean;
}

interface Room {
  id: string;
  name: string;
  capacity: number;
  subtotalMinor?: number;
  available?: boolean;
  currency?: string;
}

function fmt(minor: number, ccy = 'XAF'): string {
  const major = minor / (ccy === 'XAF' || ccy === 'XOF' ? 1 : 100);
  try {
    return new Intl.NumberFormat('fr-CM', { style: 'currency', currency: ccy }).format(major);
  } catch {
    return `${major.toLocaleString()} ${ccy}`;
  }
}

function isoPlus(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

type Tab = 'search' | 'trips';

export default function HotelBookingScreen() {
  const { t } = useLocaleStore();
  const [tab, setTab] = useState<Tab>('search');
  const [city, setCity] = useState('Douala');
  const [checkIn, setCheckIn] = useState(isoPlus(7));
  const [checkOut, setCheckOut] = useState(isoPlus(9));
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<{ id: string; rooms: Room[]; name: string } | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [booking, setBooking] = useState(false);
  const [trips, setTrips] = useState<{ upcoming: unknown[]; past: unknown[]; cancelled: unknown[] } | null>(null);

  const search = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ city, checkIn, checkOut, guests: '2', limit: '24' });
      const j = await api.get<{ items: Hit[] }>(`/api/hotels/search?${p}`);
      setHits(j.items);
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, [city, checkIn, checkOut]);

  const openDetail = async (id: string, name: string) => {
    try {
      const j = await api.get<{ rooms: Room[] }>(`/api/hotels/${id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=2`);
      setDetail({ id, name, rooms: j.rooms });
      setRoomId(null);
    } catch {
      Alert.alert('Error', 'Could not load rooms.');
    }
  };

  const book = async () => {
    if (!detail || !roomId || !guestName.trim() || !guestPhone.trim()) {
      Alert.alert('Check input', 'Pick a room and enter guest details.');
      return;
    }
    setBooking(true);
    try {
      const hold = await api.post<{ holdId: string }>(`/api/hotels/hold`, {
        propertyId: detail.id, roomTypeId: roomId, checkIn, checkOut, guests: 2,
      });
      const idem = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const done = await api.post<{ booking: { code: string } }>(`/api/hotels/book`, {
        holdId: hold.holdId, guestName: guestName.trim(), guestPhone: guestPhone.trim(), idempotencyKey: idem,
      });
      Alert.alert('Confirmed', `Voucher ${done.booking.code}`, [{ text: 'My Trips', onPress: () => { setDetail(null); setTab('trips'); loadTrips().catch(() => {}); } }]);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      Alert.alert(code === 'SOLD_OUT' ? 'Just sold out' : 'Booking failed', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBooking(false);
    }
  };

  const loadTrips = useCallback(async () => {
    try {
      setTrips(await api.get('/api/hotels/trips'));
    } catch {
      // offline
    }
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('stays_title')}</Text>
      <View style={styles.tabs}>
        {(['search', 'trips'] as Tab[]).map((tb) => (
          <TouchableOpacity key={tb} onPress={() => { setTab(tb); if (tb === 'trips') loadTrips().catch(() => {}); }}
            accessibilityRole="button" accessibilityLabel={tb} style={[styles.tab, tab === tb && styles.tabActive]}>
            <Text style={styles.tabText}>{tb === 'search' ? t('stays_search') : t('stays_trips')}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === 'search' ? (
        <ScrollView>
          <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="City" placeholderTextColor={Colors.muted} accessibilityLabel="City" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput style={[styles.input, { flex: 1 }]} value={checkIn} onChangeText={setCheckIn} placeholder="YYYY-MM-DD" placeholderTextColor={Colors.muted} accessibilityLabel="Check in" />
            <TextInput style={[styles.input, { flex: 1 }]} value={checkOut} onChangeText={setCheckOut} placeholder="YYYY-MM-DD" placeholderTextColor={Colors.muted} accessibilityLabel="Check out" />
          </View>
          <TouchableOpacity style={styles.cta} onPress={() => search().catch(() => {})} accessibilityRole="button" accessibilityLabel={t('stays_search')}>
            <Text style={styles.ctaText}>{loading ? t('stays_searching') : t('stays_search')}</Text>
          </TouchableOpacity>
          {hits.map((h) => (
            <TouchableOpacity key={h.id} style={styles.card} onPress={() => openDetail(h.id, h.name)} accessibilityRole="button" accessibilityLabel={h.name}>
              <Text style={styles.cardTitle}>{h.name}</Text>
              <Text style={styles.cardSub}>{'★'.repeat(Math.min(5, 3))} · ★ {Number(h.rating).toFixed(1)} ({h.review_count}) · {h.city_name}</Text>
              <Text style={styles.price}>{h.fromPriceMinor != null ? fmt(h.fromPriceMinor, h.currency) : '—'}</Text>
              {h.free_cancellation && <Text style={styles.free}>Free cancellation</Text>}
            </TouchableOpacity>
          ))}
          {!loading && hits.length === 0 && <Text style={styles.sub}>Search above to find stays.</Text>}
        </ScrollView>
      ) : (
        <ScrollView>
          {(['upcoming', 'past', 'cancelled'] as const).map((k) => (
            <View key={k}>
              <Text style={styles.group}>{k} ({((trips?.[k] ?? []) as unknown[]).length})</Text>
              {((trips?.[k] ?? []) as Array<{ id: string; code: string; check_in: string; check_out: string; status: string; total_minor: number; currency: string }>).map((b) => (
                <View key={b.id} style={styles.card}>
                  <Text style={styles.cardTitle}>🎫 {b.code}</Text>
                  <Text style={styles.cardSub}>{b.check_in} → {b.check_out} · {b.status}</Text>
                  <Text style={styles.price}>{fmt(b.total_minor, b.currency)}</Text>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={detail !== null} animationType="slide" onRequestClose={() => setDetail(null)}>
        <ScrollView style={styles.modal}>
          <Text style={styles.title}>{detail?.name}</Text>
          {(detail?.rooms ?? []).map((r) => (
            <TouchableOpacity key={r.id} onPress={() => setRoomId(r.id)} disabled={r.available === false}
              accessibilityRole="button" accessibilityLabel={r.name} style={[styles.card, roomId === r.id && styles.cardActive]}>
              <Text style={styles.cardTitle}>{r.name} · sleeps {r.capacity}</Text>
              <Text style={styles.price}>{r.subtotalMinor != null ? fmt(r.subtotalMinor, r.currency) : ''}</Text>
              {r.available === false && <Text style={styles.sold}>Sold out</Text>}
            </TouchableOpacity>
          ))}
          <Text style={styles.label}>Guest name</Text>
          <TextInput style={styles.input} value={guestName} onChangeText={setGuestName} accessibilityLabel="Guest name" />
          <Text style={styles.label}>Guest phone</Text>
          <TextInput style={styles.input} value={guestPhone} onChangeText={setGuestPhone} keyboardType="phone-pad" accessibilityLabel="Guest phone" />
          <TouchableOpacity style={[styles.cta, booking && styles.disabled]} onPress={book} disabled={booking} accessibilityRole="button" accessibilityLabel={t('stays_book')}>
            <Text style={styles.ctaText}>{booking ? t('stays_booking') : t('stays_book')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.close} onPress={() => setDetail(null)} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white, marginTop: 48 },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 8 },
  tab: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border },
  tabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tabText: { color: Colors.white, fontWeight: '700' },
  sub: { color: Colors.muted, marginTop: 8 },
  group: { ...Fonts.bold, color: Colors.white, marginTop: 14, textTransform: 'capitalize' },
  label: { ...Fonts.bold, fontSize: 12, color: Colors.muted, marginTop: 12, textTransform: 'uppercase' },
  input: { backgroundColor: Colors.card, borderRadius: 12, minHeight: 52, paddingHorizontal: 14, fontSize: 15, color: Colors.white, borderWidth: 1, borderColor: Colors.border, marginTop: 6 },
  cta: { backgroundColor: Colors.primary, borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  disabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  card: { backgroundColor: Colors.card, borderRadius: 12, padding: 14, marginTop: 10, borderWidth: 1, borderColor: Colors.border },
  cardActive: { borderColor: Colors.primary, borderWidth: 2 },
  cardTitle: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  cardSub: { fontSize: 12, color: Colors.muted, marginTop: 2 },
  price: { ...Fonts.bold, fontSize: 16, color: Colors.primary, marginTop: 4 },
  free: { fontSize: 12, color: Colors.success, fontWeight: '700' },
  sold: { fontSize: 12, color: Colors.error, fontWeight: '700' },
  close: { alignItems: 'center', minHeight: 48, justifyContent: 'center', marginBottom: 40 },
  closeText: { ...Fonts.bold, color: Colors.muted },
  modal: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
});
