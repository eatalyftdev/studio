import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import {
  collection, query, where, orderBy, limit, onSnapshot, Timestamp,
} from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate } from '../../../shared/utils';

type Trip = {
  id: string;
  origin: string;
  destination: string;
  departureAt: any;
  price: number;
  totalSeats: number;
  bookedSeats?: string[];
  pendingSeats?: string[];
  agencyName?: string;
  agencyId?: string;
  busNumber?: string;
  busClass?: string;
  status?: string;
};

export default function BusListing() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Live subscription to all upcoming trips on the system.
  useEffect(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const q = query(
      collection(db, 'trips'),
      where('departureAt', '>=', Timestamp.fromDate(startOfToday)),
      orderBy('departureAt', 'asc'),
      limit(100),
    );
    const unsub = onSnapshot(
      q,
      snap => {
        const items = snap.docs
          .map(d => ({ id: d.id, ...(d.data() as any) }))
          .filter(t => t.status !== 'cancelled' && t.status !== 'completed');
        setTrips(items);
        setLoading(false);
        setRefreshing(false);
      },
      err => {
        console.warn('[Bus] subscribe failed', err);
        setLoading(false);
        setRefreshing(false);
      },
    );
    return () => unsub();
  }, []);

  const onRefresh = useCallback(() => setRefreshing(true), []);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Bus Tickets',
          headerStyle: { backgroundColor: Colors.background },
          headerTintColor: Colors.white,
        }}
      />

      <View style={styles.heroBlock}>
        <Text style={styles.heroTitle}>All available trips</Text>
        <Text style={styles.heroSub}>
          Pick a trip, choose your seat and pay. Your e-ticket works at the station scanner.
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm, paddingBottom: 80 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {trips.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🚌</Text>
              <Text style={styles.emptyText}>No trips available right now</Text>
              <Text style={styles.emptySubtext}>
                Agencies haven't published any upcoming trips yet — pull down to refresh.
              </Text>
            </View>
          ) : (
            trips.map(trip => {
              const booked = (trip.bookedSeats?.length ?? 0) + (trip.pendingSeats?.length ?? 0);
              const available = Math.max(0, (trip.totalSeats || 0) - booked);
              const dt = trip.departureAt?.toDate ? trip.departureAt.toDate() : new Date();
              const soldOut = available === 0;
              return (
                <TouchableOpacity
                  key={trip.id}
                  style={[styles.card, soldOut && { opacity: 0.55 }]}
                  onPress={() => !soldOut && router.push(`/bus/${trip.id}/seats` as any)}
                  activeOpacity={0.85}
                  disabled={soldOut}
                >
                  <View style={styles.row}>
                    <Text style={styles.route}>{trip.origin} → {trip.destination}</Text>
                    <Text style={styles.fare}>{formatCurrency(trip.price || 0)}</Text>
                  </View>
                  <Text style={styles.meta}>
                    {formatDate(dt)} • {trip.agencyName || 'Bus operator'}
                    {trip.busNumber ? `  •  ${trip.busNumber}` : ''}
                    {trip.busClass ? `  •  ${trip.busClass.toString().toUpperCase()}` : ''}
                  </Text>
                  <View style={styles.row}>
                    <Text
                      style={[
                        styles.seats,
                        soldOut ? { color: Colors.error } : available <= 5 && { color: Colors.warning },
                      ]}
                    >
                      {soldOut ? 'Sold out' : `${available} of ${trip.totalSeats} seats left`}
                    </Text>
                    <Text style={styles.cta}>{soldOut ? '—' : 'Select seats →'}</Text>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  heroBlock: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  heroTitle: { ...Fonts.bold, fontSize: 20, color: Colors.white },
  heroSub: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary, marginTop: 4 },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, gap: 6, borderWidth: 1, borderColor: Colors.border,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  route: { ...Fonts.bold, fontSize: 16, color: Colors.white, flex: 1, marginRight: 8 },
  fare: { ...Fonts.bold, fontSize: 16, color: Colors.primary },
  meta: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  seats: { ...Fonts.medium, fontSize: 12, color: Colors.success },
  cta: { ...Fonts.semibold, fontSize: 12, color: Colors.primary },
  empty: { alignItems: 'center', paddingVertical: Spacing.xxl, gap: 8 },
  emptyIcon: { fontSize: 56 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  emptySubtext: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center', paddingHorizontal: Spacing.lg },
});
