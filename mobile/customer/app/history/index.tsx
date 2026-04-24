import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { useAuthStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { EmptyState, HapticButton } from '../../../shared/components';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor } from '../../../shared/utils';

type Kind = 'ride' | 'food' | 'parcel' | 'bus' | 'hotel';
type Item = {
  id: string;
  kind: Kind;
  title: string;
  subtitle: string;
  amount: number;
  status: string;
  createdAt: any;
  route: string;
};

const FILTERS: { id: 'all' | Kind; label: string; icon: string }[] = [
  { id: 'all', label: 'All', icon: '🗂' },
  { id: 'ride', label: 'Rides', icon: '🚗' },
  { id: 'food', label: 'Food', icon: '🍔' },
  { id: 'parcel', label: 'Parcels', icon: '📦' },
  { id: 'bus', label: 'Bus', icon: '🚌' },
  { id: 'hotel', label: 'Hotels', icon: '🏨' },
];

export default function HistoryScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const uid = user?.uid || '';
  const [filter, setFilter] = useState<'all' | Kind>('all');

  const rides = useRealtimeCollection<any>('rides', [{ field: 'userId', op: '==', value: uid }], 'createdAt', 100);
  const orders = useRealtimeCollection<any>('foodOrders', [{ field: 'userId', op: '==', value: uid }], 'createdAt', 100);
  const parcels = useRealtimeCollection<any>('parcels', [{ field: 'userId', op: '==', value: uid }], 'createdAt', 100);
  const buses = useRealtimeCollection<any>('bus', [{ field: 'userId', op: '==', value: uid }], 'createdAt', 100);
  const hotels = useRealtimeCollection<any>('hotel_bookings', [{ field: 'userId', op: '==', value: uid }], 'createdAt', 100);

  const loading = rides.loading || orders.loading || parcels.loading || buses.loading || hotels.loading;

  const items: Item[] = useMemo(() => {
    const all: Item[] = [];
    rides.data.forEach((r: any) => all.push({
      id: r.id, kind: 'ride',
      title: `${r.pickupAddress || '—'} → ${r.dropoffAddress || '—'}`,
      subtitle: r.serviceClass || 'Ride',
      amount: r.fare || 0, status: r.status || 'pending', createdAt: r.createdAt,
      route: `/ride/${r.id}`,
    }));
    orders.data.forEach((o: any) => all.push({
      id: o.id, kind: 'food',
      title: o.restaurantName || 'Food order',
      subtitle: `${(o.items || []).length} item${(o.items || []).length === 1 ? '' : 's'}`,
      amount: o.total || 0, status: o.status || 'pending', createdAt: o.createdAt,
      route: `/food/${o.restaurantId || ''}`,
    }));
    parcels.data.forEach((p: any) => all.push({
      id: p.id, kind: 'parcel',
      title: `Parcel to ${p.dropoffAddress || '—'}`,
      subtitle: p.parcelType || 'Parcel',
      amount: p.fare || 0, status: p.status || 'pending', createdAt: p.createdAt,
      route: `/parcel/`,
    }));
    buses.data.forEach((b: any) => all.push({
      id: b.id, kind: 'bus',
      title: `${b.from || b.origin || '—'} → ${b.to || b.destination || '—'}`,
      subtitle: `Seat ${b.seatNumber || (b.seats || []).join(', ') || '—'}`,
      amount: b.totalCharge ?? b.totalAmount ?? b.price ?? 0,
      status: b.status || (b.checkedIn ? 'used' : 'confirmed'),
      createdAt: b.createdAt,
      route: `/bus/ticket/${b.id}`,
    }));
    hotels.data.forEach((h: any) => all.push({
      id: h.id, kind: 'hotel',
      title: h.hotelName || 'Hotel stay',
      subtitle: `${h.nights || 1} night${(h.nights || 1) === 1 ? '' : 's'} · ${h.guests || 1} guest${(h.guests || 1) === 1 ? '' : 's'}${h.roomName ? ' · ' + h.roomName : ''}`,
      amount: h.totalAmount || 0, status: h.status || 'pending', createdAt: h.createdAt,
      route: `/hotel/${h.hotelId || ''}`,
    }));
    return all
      .filter(i => filter === 'all' || i.kind === filter)
      .sort((a, b) => {
        const da = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
        const db = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
        return db - da;
      });
  }, [rides.data, orders.data, parcels.data, buses.data, hotels.data, filter]);

  const iconFor = (k: Kind) =>
    k === 'ride' ? '🚗' : k === 'food' ? '🍔' : k === 'parcel' ? '📦' : k === 'bus' ? '🚌' : '🏨';

  const totalSpent = useMemo(() => items.reduce((s, i) => s + i.amount, 0), [items]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'My activity', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />

      <View style={styles.summary}>
        <View>
          <Text style={styles.summaryLabel}>Total spent</Text>
          <Text style={styles.summaryValue}>{formatCurrency(totalSpent)}</Text>
        </View>
        <View>
          <Text style={styles.summaryLabel}>Activities</Text>
          <Text style={styles.summaryValue}>{items.length}</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {FILTERS.map(f => (
          <HapticButton
            key={f.id}
            haptic="selection"
            style={[styles.filter, filter === f.id && styles.filterActive] as any}
            onPress={() => setFilter(f.id)}
          >
            <Text style={styles.filterIcon}>{f.icon}</Text>
            <Text style={[styles.filterLabel, filter === f.id && { color: Colors.white }]}>{f.label}</Text>
          </HapticButton>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      ) : items.length === 0 ? (
        <EmptyState icon="🗂" title="No activity yet" subtitle="Book a ride, order food or send a parcel — it will all show up here." />
      ) : (
        <ScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm, paddingBottom: 60 }}>
          {items.map(i => (
            <TouchableOpacity
              key={`${i.kind}-${i.id}`}
              style={styles.card}
              onPress={() => router.push(i.route as any)}
              activeOpacity={0.85}
            >
              <View style={styles.cardIcon}><Text style={{ fontSize: 22 }}>{iconFor(i.kind)}</Text></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{i.title}</Text>
                <Text style={styles.cardSub}>
                  {i.subtitle} • {i.createdAt?.toDate ? formatDate(i.createdAt.toDate()) : '—'}
                </Text>
                <View style={[styles.statusPill, { borderColor: getStatusColor(i.status) }]}>
                  <Text style={[styles.statusText, { color: getStatusColor(i.status) }]}>{i.status}</Text>
                </View>
              </View>
              <Text style={styles.cardAmount}>{formatCurrency(i.amount)}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  summary: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  summaryLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  summaryValue: { ...Fonts.extrabold, fontSize: 20, color: Colors.white, marginTop: 2 },
  filterRow: { paddingHorizontal: Spacing.md, gap: 8, paddingVertical: Spacing.sm },
  filter: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 8,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    borderWidth: 1, borderColor: Colors.border,
  },
  filterActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterIcon: { fontSize: 14 },
  filterLabel: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
  },
  cardIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  cardSub: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  statusPill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full, borderWidth: 1, marginTop: 4 },
  statusText: { ...Fonts.bold, fontSize: 10, textTransform: 'uppercase' },
  cardAmount: { ...Fonts.extrabold, fontSize: 14, color: Colors.white },
});
