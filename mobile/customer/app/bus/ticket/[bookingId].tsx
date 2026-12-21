import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Share,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { doc, onSnapshot } from 'firebase/firestore';
import QRCode from 'react-native-qrcode-svg';
import { db } from '@shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '@shared/theme';
import { formatCurrency, formatDate } from '@shared/utils';

/**
 * E-ticket screen.
 *
 * Reads from the `bus` collection (single doc per seat) — same place
 * `/api/bus/book-trip` writes to and `/api/agency/validate-ticket` reads from
 * when station staff scan the QR.
 *
 * QR payload uses the v2 structured format that the validator understands:
 *   { v: 2, bookingId, agencyId, stationId, tripId, ticketCode, seat, pax }
 */

export default function BusTicket() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const [ticket, setTicket] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!bookingId) return;
    const unsub = onSnapshot(doc(db, 'bus', bookingId), snap => {
      setTicket(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      setLoading(false);
    });
    return () => unsub();
  }, [bookingId]);

  if (loading) return <ActivityIndicator color={Colors.primary} style={{ flex: 1 }} />;
  if (!ticket) {
    return (
      <View style={styles.container}>
        <Text style={styles.error}>Ticket not found.</Text>
      </View>
    );
  }

  const departureDate = ticket.departureAt?.toDate?.() || ticket.departureDate?.toDate?.() || null;

  const qrPayload = JSON.stringify({
    v: 2,
    type: 'eatalyft-bus-ticket',
    bookingId: ticket.id,
    ticketCode: ticket.ticketCode || '',
    agencyId: ticket.agencyId || '',
    stationId: ticket.stationId || '',
    tripId: ticket.tripId || '',
    seat: ticket.seatNumber || '',
    pax: ticket.customerName || '',
    from: ticket.from || '',
    to: ticket.to || '',
    dep: departureDate ? departureDate.toISOString() : '',
  });

  const onShare = () => {
    Share.share({
      title: 'My EataLyft bus ticket',
      message:
        `EataLyft bus ticket #${(ticket.ticketCode || ticket.id).toString().slice(-8).toUpperCase()}\n` +
        `${ticket.from} → ${ticket.to}\nSeat: ${ticket.seatNumber}`,
    });
  };

  const isPaid = (ticket.paymentStatus || '').toLowerCase() === 'paid';
  const checkedIn = ticket.checkedIn === true;

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Your ticket',
          headerStyle: { backgroundColor: Colors.background },
          headerTintColor: Colors.white,
        }}
      />
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 60 }}>
        <View
          style={[
            styles.successBanner,
            !isPaid && { backgroundColor: Colors.warning + '22', borderColor: Colors.warning + '55' },
            checkedIn && { backgroundColor: Colors.textMuted + '22', borderColor: Colors.textMuted + '55' },
          ]}
        >
          <Text style={styles.successIcon}>{checkedIn ? '🎫' : isPaid ? '✅' : '⏳'}</Text>
          <Text
            style={[
              styles.successText,
              !isPaid && { color: Colors.warning },
              checkedIn && { color: Colors.textSecondary },
            ]}
          >
            {checkedIn ? 'Already boarded' : isPaid ? 'Booking confirmed' : 'Pending payment'}
          </Text>
        </View>

        <View style={styles.ticket}>
          <View style={styles.headerRow}>
            <Text style={styles.brand}>{ticket.agencyName || 'EataLyft Bus'}</Text>
            <Text style={styles.ref}>
              #{(ticket.ticketCode || ticket.id).toString().slice(-8).toUpperCase()}
            </Text>
          </View>

          <View style={styles.routeRow}>
            <View style={styles.routeCol}>
              <Text style={styles.cityLabel}>From</Text>
              <Text style={styles.city}>{ticket.from}</Text>
            </View>
            <Text style={styles.arrow}>→</Text>
            <View style={[styles.routeCol, { alignItems: 'flex-end' }]}>
              <Text style={styles.cityLabel}>To</Text>
              <Text style={styles.city}>{ticket.to}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.detailGrid}>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Departure</Text>
              <Text style={styles.detailValue}>
                {departureDate ? formatDate(departureDate) : '—'}
              </Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Seat</Text>
              <Text style={styles.detailValue}>{ticket.seatNumber || '—'}</Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Passenger</Text>
              <Text style={styles.detailValue}>{ticket.customerName || '—'}</Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Bus</Text>
              <Text style={styles.detailValue}>{ticket.busNumber || '—'}</Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Station</Text>
              <Text style={styles.detailValue}>{ticket.stationName || ticket.stationLocation || '—'}</Text>
            </View>
            <View style={styles.detail}>
              <Text style={styles.detailLabel}>Total paid</Text>
              <Text style={styles.detailValue}>{formatCurrency(ticket.totalCharge ?? ticket.price ?? 0)}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Per-seat fare breakdown — snapshot from booking time */}
          <View style={styles.breakdown}>
            <View style={styles.breakdownRow}>
              <Text style={styles.bdLabel}>Fare</Text>
              <Text style={styles.bdValue}>{formatCurrency(ticket.basePrice ?? ticket.price ?? 0)}</Text>
            </View>
            <View style={styles.breakdownRow}>
              <Text style={styles.bdLabel}>Platform fee</Text>
              <Text style={styles.bdValue}>{formatCurrency(ticket.bookingFee ?? ticket.fee ?? 0)}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.qrWrap}>
            {isPaid ? (
              <View style={[styles.qrBox, checkedIn && { opacity: 0.4 }]}>
                <QRCode value={qrPayload} size={180} backgroundColor="#fff" color="#000" />
              </View>
            ) : (
              <View style={styles.qrPending}>
                <Text style={styles.qrCaption}>Your ticket QR will appear after payment is confirmed.</Text>
              </View>
            )}
            <Text style={styles.qrCaption}>
              {checkedIn ? 'This ticket has already been used' : isPaid ? 'Show this code at boarding' : 'Payment confirmation pending'}
            </Text>
            {ticket.ticketCode ? (
              <Text style={styles.codeText}>{ticket.ticketCode}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={[styles.shareBtn, !isPaid && { opacity: 0.45 }]} onPress={onShare} disabled={!isPaid}>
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
  brand: { ...Fonts.extrabold, fontSize: 18, color: Colors.primary, flex: 1, marginRight: 8 },
  ref: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary, letterSpacing: 1 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  routeCol: { flex: 1, gap: 2 },
  cityLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  city: { ...Fonts.bold, fontSize: 18, color: Colors.white },
  arrow: { fontSize: 24, color: Colors.primary },
  divider: { height: 1, backgroundColor: Colors.border },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  detail: { width: '50%', gap: 2, marginBottom: Spacing.sm, paddingRight: 8 },
  detailLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  detailValue: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  breakdown: { gap: 4 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between' },
  bdLabel: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  bdValue: { ...Fonts.semibold, fontSize: 12, color: Colors.white },
  qrWrap: { alignItems: 'center', gap: 10 },
  qrBox: { backgroundColor: '#fff', padding: 14, borderRadius: BorderRadius.md },
  qrCaption: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  codeText: { ...Fonts.bold, fontSize: 18, color: Colors.white, letterSpacing: 4, marginTop: 4 },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.lg },
  shareBtn: { flex: 1, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center' },
  shareText: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  homeBtn: { flex: 1, backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center' },
  homeText: { ...Fonts.bold, fontSize: 14, color: Colors.white },
});
