import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '@shared/theme';
import { formatCurrency } from '@shared/utils';

const MAX_SEATS = 5;

export default function SeatPicker() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const router = useRouter();
  const [trip, setTrip] = useState<any>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tripId) return;
    const unsub = onSnapshot(doc(db, 'trips', tripId), snap => {
      const next = snap.exists() ? { id: snap.id, ...snap.data() } : null;
      setTrip(next);
      if (next) {
        const unavailable = new Set([...(next.bookedSeats || []), ...(next.pendingSeats || [])]);
        setSelected(prev => prev.filter(seat => !unavailable.has(seat)));
      }
      setLoading(false);
    }, error => {
      console.warn('[Bus/Seats] live trip subscription failed', error);
      setLoading(false);
    });
    return () => unsub();
  }, [tripId]);

  if (loading) return <ActivityIndicator color={Colors.primary} style={{ flex: 1 }} />;
  if (!trip) return <View style={styles.container}><Text style={styles.error}>Trip not found.</Text></View>;

  const booked: string[] = trip.bookedSeats || [];
  const pending: string[] = trip.pendingSeats || [];
  const total: number = trip.totalSeats || 40;

  const seats: string[] = Array.from({ length: total }, (_, i) => `S${i + 1}`);

  const toggle = (s: string) => {
    if (booked.includes(s) || pending.includes(s)) return;
    setSelected(prev => {
      if (prev.includes(s)) return prev.filter(x => x !== s);
      if (prev.length >= MAX_SEATS) return prev;
      return [...prev, s];
    });
  };

  const farePerSeat = trip.price ?? trip.fare ?? 0;
  const totalFare = selected.length * farePerSeat;

  const proceed = () => {
    if (selected.length === 0) return;
    router.push({
      pathname: '/bus/checkout' as any,
      params: { tripId, seats: selected.join(','), fare: String(totalFare) },
    });
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Pick seats', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 200 }}>
        <View style={styles.summary}>
          <Text style={styles.route}>{trip.origin} → {trip.destination}</Text>
          <Text style={styles.meta}>{formatCurrency(farePerSeat)} per seat</Text>
        </View>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: Colors.surface, borderColor: Colors.border }]} /><Text style={styles.legendText}>Available</Text></View>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: Colors.primary }]} /><Text style={styles.legendText}>Selected</Text></View>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#D97706' }]} /><Text style={styles.legendText}>Pending</Text></View>
          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: Colors.error + '55' }]} /><Text style={styles.legendText}>Booked</Text></View>
        </View>

        <Text style={styles.driverLabel}>🚍 Driver</Text>

        <View style={styles.grid}>
          {seats.map(s => {
            const isBooked = booked.includes(s);
            const isPending = pending.includes(s);
            const isUnavailable = isBooked || isPending;
            const isSelected = selected.includes(s);
            return (
              <TouchableOpacity
                key={s}
                style={[
                  styles.seat,
                  isBooked && styles.seatBooked,
                  isPending && styles.seatPending,
                  isSelected && styles.seatSelected,
                ]}
                onPress={() => toggle(s)}
                disabled={isUnavailable}
                activeOpacity={0.7}
              >
                <Text style={[styles.seatLabel, isSelected && { color: Colors.white }, isUnavailable && { color: Colors.textMuted }]}>{s}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <View>
          <Text style={styles.footerMeta}>{selected.length}/{MAX_SEATS} seats selected</Text>
          <Text style={styles.footerFare}>{formatCurrency(totalFare)}</Text>
        </View>
        <TouchableOpacity
          style={[styles.cta, selected.length === 0 && styles.ctaDisabled]}
          onPress={proceed}
          disabled={selected.length === 0}
        >
          <Text style={styles.ctaText}>Continue →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  error: { ...Fonts.semibold, color: Colors.textSecondary, textAlign: 'center', marginTop: 80 },
  summary: { gap: 4, marginBottom: Spacing.md },
  route: { ...Fonts.bold, fontSize: 18, color: Colors.white },
  meta: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  legendRow: { flexDirection: 'row', gap: Spacing.md, marginBottom: Spacing.md, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 14, height: 14, borderRadius: 4, borderWidth: 1 },
  legendText: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  driverLabel: { ...Fonts.semibold, color: Colors.textSecondary, fontSize: 12, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  seat: {
    width: 56, height: 56, borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  seatSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  seatBooked: { backgroundColor: Colors.error + '22', borderColor: Colors.error + '55' },
  seatPending: { backgroundColor: '#D9770622', borderColor: '#D97706' },
  seatLabel: { ...Fonts.semibold, fontSize: 12, color: Colors.white },
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surface, borderTopWidth: 1, borderTopColor: Colors.border,
    paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, paddingBottom: 28,
  },
  footerMeta: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  footerFare: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  cta: { backgroundColor: Colors.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: BorderRadius.xl },
  ctaDisabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, color: Colors.white, fontSize: 15 },
});
