import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  RefreshControl, TextInput,
} from 'react-native';
import { useRouter, Stack } from 'expo-router';
import * as Location from 'expo-location';
import { withLocationPrePrompt } from '@shared/permissions';
import {
  collection, query, where, orderBy, limit, onSnapshot, Timestamp,
} from 'firebase/firestore';
import { db } from '@shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '@shared/theme';
import { formatCurrency, formatDate } from '@shared/utils';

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
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [originCity, setOriginCity] = useState('');
  const [locationMessage, setLocationMessage] = useState('Detect your departure city or enter it manually.');

  // Location is requested only inside the Bus experience, where it is used
  // to suggest the departure city. Manual origin entry remains available.
  useEffect(() => {
    let active = true;
    void withLocationPrePrompt(
      {
        title: 'Find buses leaving near you',
        body: 'Allow location access to suggest your current city as the departure point. You can also enter a city manually.',
        allowLabel: 'Detect my city',
        laterLabel: 'Enter manually',
      },
      async () => {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') return false;
        const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const places = await Location.reverseGeocodeAsync({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        const place = places[0];
        const city = place?.city || place?.subregion || place?.district || place?.region || '';
        if (active && city) {
          setOriginCity(city);
          setLocationMessage(`Showing trips departing from ${city}.`);
        } else if (active) {
          setLocationMessage('Location detected, but the city could not be identified. Enter your departure city.');
        }
        return true;
      },
    ).then((granted) => {
      if (active && !granted) setLocationMessage('Location is optional. Enter your departure city to filter trips.');
    });
    return () => { active = false; };
  }, []);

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
  }, [refreshVersion]);

  const onRefresh = useCallback(() => { setRefreshing(true); setLoading(true); setRefreshVersion(v => v + 1); }, []);
  const visibleTrips = originCity.trim()
    ? trips.filter((trip) => String(trip.origin || '').toLowerCase().includes(originCity.trim().toLowerCase()))
    : trips;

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
        <Text style={styles.heroTitle}>Trips from your city</Text>
        <Text style={styles.heroSub}>
          {locationMessage}
        </Text>
        <TextInput
          value={originCity}
          onChangeText={setOriginCity}
          placeholder="Departure city (e.g. Bamenda)"
          placeholderTextColor={Colors.textMuted}
          autoCapitalize="words"
          style={styles.originInput}
          accessibilityLabel="Departure city"
        />
        {originCity ? (
          <TouchableOpacity onPress={() => setOriginCity('')} accessibilityRole="button">
            <Text style={styles.clearOrigin}>Clear departure city filter</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: Spacing.xl }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: Spacing.md, gap: Spacing.sm, paddingBottom: 80 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        >
          {visibleTrips.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🚌</Text>
              <Text style={styles.emptyText}>No trips available right now</Text>
              <Text style={styles.emptySubtext}>
                Agencies haven't published any upcoming trips yet — pull down to refresh.
              </Text>
            </View>
          ) : (
            visibleTrips.map(trip => {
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
  originInput: { marginTop: 12, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.md, paddingHorizontal: 14, paddingVertical: 12, color: Colors.white, fontSize: 14 },
  clearOrigin: { ...Fonts.semibold, color: Colors.primary, fontSize: 11, marginTop: 8 },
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
