import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import { collection, query, where, orderBy, limit, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate } from '../../../shared/utils';

type Trip = {
  id: string;
  origin: string;
  destination: string;
  departureTime: any;
  fare: number;
  totalSeats: number;
  bookedSeats?: string[];
  agencyName?: string;
  busNumber?: string;
};

export default function BusListing() {
  const router = useRouter();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'busTrips'),
        where('departureTime', '>=', Timestamp.now()),
        orderBy('departureTime', 'asc'),
        limit(50),
      );
      const snap = await getDocs(q);
      setTrips(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })));
    } catch (e) { console.warn('[Bus] load failed', e); }
    finally { setLoading(false); }
  };

  const filtered = trips.filter(t => {
    const o = (origin || '').trim().toLowerCase();
    const d = (destination || '').trim().toLowerCase();
    if (o && !(t.origin || '').toLowerCase().includes(o)) return false;
    if (d && !(t.destination || '').toLowerCase().includes(d)) return false;
    return true;
  });

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Bus Tickets', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <View style={styles.search}>
        <TextInput
          style={styles.input}
          placeholder="From (e.g. Douala)"
          placeholderTextColor={Colors.textMuted}
          value={origin}
          onChangeText={setOrigin}
        />
        <TextInput
          style={styles.input}
          placeholder="To (e.g. Yaoundé)"
          placeholderTextColor={Colors.textMuted}
          value={destination}
          onChangeText={setDestination}
        />
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm, paddingBottom: 80 }}>
          {filtered.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🚌</Text>
              <Text style={styles.emptyText}>No trips found</Text>
              <Text style={styles.emptySubtext}>Try a different route or check back later</Text>
            </View>
          ) : (
            filtered.map(trip => {
              const booked = trip.bookedSeats?.length ?? 0;
              const available = (trip.totalSeats || 0) - booked;
              const dt = trip.departureTime?.toDate ? trip.departureTime.toDate() : new Date();
              return (
                <TouchableOpacity
                  key={trip.id}
                  style={styles.card}
                  onPress={() => router.push(`/bus/${trip.id}/seats` as any)}
                  activeOpacity={0.85}
                >
                  <View style={styles.row}>
                    <Text style={styles.route}>{trip.origin} → {trip.destination}</Text>
                    <Text style={styles.fare}>{formatCurrency(trip.fare)}</Text>
                  </View>
                  <Text style={styles.meta}>
                    {formatDate(dt)} • {trip.agencyName || 'EataLyft Bus'} {trip.busNumber ? `• ${trip.busNumber}` : ''}
                  </Text>
                  <View style={styles.row}>
                    <Text style={[styles.seats, available <= 5 && { color: Colors.warning }]}>
                      {available} of {trip.totalSeats} seats left
                    </Text>
                    <Text style={styles.cta}>Select seats →</Text>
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
  search: { padding: Spacing.md, gap: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border },
  input: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    paddingHorizontal: 16, paddingVertical: 14, color: Colors.white, fontSize: 15,
    borderWidth: 1, borderColor: Colors.border,
  },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, gap: 6, borderWidth: 1, borderColor: Colors.border,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  route: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  fare: { ...Fonts.bold, fontSize: 16, color: Colors.primary },
  meta: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  seats: { ...Fonts.medium, fontSize: 12, color: Colors.success },
  cta: { ...Fonts.semibold, fontSize: 12, color: Colors.primary },
  empty: { alignItems: 'center', paddingVertical: Spacing.xxl, gap: 8 },
  emptyIcon: { fontSize: 56 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  emptySubtext: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
});
