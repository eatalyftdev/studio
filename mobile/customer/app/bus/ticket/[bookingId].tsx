import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Share,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { doc, onSnapshot } from 'firebase/firestore';
import QRCode from 'react-native-qrcode-svg';
import { db } from '../../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../../shared/theme';
import { formatCurrency, formatDate } from '../../../../shared/utils';

export default function BusTicket() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const [booking, setBooking] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!bookingId) return;
    const unsub = onSnapshot(doc(db, 'busBookings', bookingId), snap => {
      setBooking(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      setLoading(false);
    });
    return () => unsub();
  }, [bookingId]);

  if (loading) return <ActivityIndicator color={Colors.primary} style={{ flex: 1 }} />;
  if (!booking) return <View style={styles.container}><Text style={styles.error}>Ticket not found.</Text></View>;

  const qrPayload = JSON.stringify({
    v: 1, type: 'eatalyft-bus-ticket',
    bid: booking.id, ref: booking.reference || booking.id,
    pax: booking.passengerName, seat: (booking.seats || []).join(','),
    dep: booking.departureTime?.toDate?.()?.toISOString?.() || '',
    from: booking.origin, to: booking.destination,
  });

  const onShare = () => {
    Share.share({
      title: 'My EataLyft bus ticket',
      message: `EataLyft bus ticket #${booking.reference || booking.id}\n${booking.origin} → ${booking.destination}\nSeat(s): ${(booking.seats || []).join(', ')}`,
    });
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Your ticket', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 60 }}>
        <View style={styles.successBanner}>
          <Text style={styles.successIcon}>✅</Text>
          <Text style={styles.successText}>Booking confirmed</Text>
        </View>

        <View style={styles.ticket}>
          <View style={styles.headerRow}>
            <Text style={styles.brand}>EataLyft Bus</Text>
            <Text style={styles.ref}>#{(booking.reference || booking.id).slice(-8).toUpperCase()}</Text>
          </View>

          <View style={styles.routeRow}>
            <View style={styles.routeCol}>
              <Text style={styles.cityLabel}>From</Text>
              <Text style={styles.city}>{booking.origin}</Text>
            </View>
            <Text style={styles.arrow}>→</Text>
            <View style={[styles.routeCol, { alignItems: 'flex-end' }]}>
              <Text style={styles.cityLabel}>To</Text>
              <Text style={styles.city}>{booking.destination}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.detailGrid}>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Departure</Text>
              <Text style={styles.detailValue}>
                {booking.departureTime?.toDate ? formatDate(booking.departureTime.toDate()) : '—'}
              </Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Seat(s)</Text>
              <Text style={styles.detailValue}>{(booking.seats || []).join(', ')}</Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Passenger</Text>
              <Text style={styles.detailValue}>{booking.passengerName}</Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Total paid</Text>
              <Text style={styles.detailValue}>{formatCurrency(booking.totalAmount || 0)}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.qrWrap}>
            <View style={styles.qrBox}>
              <QRCode value={qrPayload} size={180} backgroundColor="#fff" color="#000" />
            </View>
            <Text style={styles.qrCaption}>Show this code at boarding</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.shareBtn} onPress={onShare}>
            <Text style={styles.shareText}>Share ticket</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.homeBtn} onPress={() => router.replace('/(tabs)/' as any)}>
            <Text style={styles.homeText}>Done</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  error: { ...Fonts.semibold, color: Colors.textSecondary, textAlign: 'center', marginTop: 80 },
  successBanner: {
    backgroundColor: Colors.success + '22', borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', gap: 4, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.success + '55',
  },
  successIcon: { fontSize: 32 },
  successText: { ...Fonts.bold, fontSize: 15, color: Colors.success },
  ticket: { backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, padding: Spacing.lg, gap: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { ...Fonts.extrabold, fontSize: 18, color: Colors.primary },
  ref: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary, letterSpacing: 1 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  routeCol: { flex: 1, gap: 2 },
  cityLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  city: { ...Fonts.bold, fontSize: 18, color: Colors.white },
  arrow: { fontSize: 24, color: Colors.primary },
  divider: { height: 1, backgroundColor: Colors.border },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  detail: { width: '50%', gap: 2, marginBottom: Spacing.sm },
  detailLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  detailValue: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  qrWrap: { alignItems: 'center', gap: 10 },
  qrBox: { backgroundColor: '#fff', padding: 14, borderRadius: BorderRadius.md },
  qrCaption: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.lg },
  shareBtn: { flex: 1, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center' },
  shareText: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  homeBtn: { flex: 1, backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center' },
  homeText: { ...Fonts.bold, fontSize: 14, color: Colors.white },
});
