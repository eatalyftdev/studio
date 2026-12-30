import { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@shared/firebase';
import { useAuthStore } from '@shared/store';
import { api } from '@shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '@shared/theme';
import { formatCurrency } from '@shared/utils';

type TripPricingSnapshot = {
  price?: number;
  fare?: number;
  status?: string;
};

const PLATFORM_FEE_PER_SEAT_XAF = 200;

const PAYMENT_METHODS = [
  { id: 'wallet', icon: '💳', label: 'EataPay Wallet', api: 'wallet' as const },
  { id: 'mtn', icon: '📱', label: 'MTN Mobile Money', api: 'momopay' as const },
  { id: 'orange', icon: '🟠', label: 'Orange Money', api: 'momopay' as const },
];

export default function BusCheckout() {
  const { tripId, seats } = useLocalSearchParams<{ tripId: string; seats: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const seatList = useMemo(
    () => (seats || '').split(',').map((seat) => seat.trim()).filter(Boolean),
    [seats],
  );

  const [name, setName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [payment, setPayment] = useState('wallet');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [trip, setTrip] = useState<TripPricingSnapshot | null>(null);
  const [tripLoading, setTripLoading] = useState(true);
  const [tripError, setTripError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId) {
      setTripError('The selected trip could not be identified. Return to trip search and select it again.');
      setTripLoading(false);
      return;
    }

    let active = true;
    const unsubscribe = onSnapshot(
      doc(db, 'trips', tripId),
      (snapshot) => {
        if (!active) return;
        if (!snapshot.exists()) {
          setTrip(null);
          setTripError('This trip is no longer available.');
        } else {
          const next = snapshot.data() as TripPricingSnapshot;
          setTrip(next);
          setTripError(
            next.status === 'cancelled' || next.status === 'completed'
              ? `This trip is ${next.status} and is no longer accepting bookings.`
              : null,
          );
        }
        setTripLoading(false);
      },
      (error) => {
        if (!active) return;
        console.warn('[Bus/Checkout] trip pricing subscription failed:', error);
        setTripError('Trip details could not be loaded. Check your connection and try again.');
        setTripLoading(false);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [tripId]);

  const baseFarePerSeat = Number(trip?.price ?? trip?.fare ?? 0);
  const validFare = Number.isFinite(baseFarePerSeat) && baseFarePerSeat > 0;
  const fareTotal = validFare ? baseFarePerSeat * seatList.length : 0;
  const platformFee = PLATFORM_FEE_PER_SEAT_XAF * seatList.length;
  const estimatedTotal = fareTotal + platformFee;
  const canSubmit = !tripLoading && !tripError && validFare &&
    seatList.length >= 1 && seatList.length <= 5 && !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    if (!name.trim() || !phone.trim()) {
      Alert.alert('Missing info', 'Please fill in passenger name and phone.');
      return;
    }
    const method = PAYMENT_METHODS.find((item) => item.id === payment);
    if (!method || method.api !== 'wallet') {
      Alert.alert('Payment method unavailable', 'Only EataPay Wallet is currently enabled for bus checkout.');
      return;
    }
    if (!/^\d{4,6}$/.test(pin)) {
      Alert.alert('Safe PIN required', 'Enter your 4–6 digit Safe PIN to authorize this booking.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.post<{ bookingId: string; ticketIds?: string[] }>('/api/bus/book-trip', {
        tripId,
        seatNumbers: seatList,
        passengerName: name.trim(),
        passengerPhone: phone.trim(),
        paymentMethod: method.api,
        pin,
      });
      if (!result.bookingId) {
        throw new Error('The booking response did not include a ticket reference. Check your tickets before retrying.');
      }
      router.replace(`/bus/ticket/${result.bookingId}` as never);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please check your tickets before trying again.';
      Alert.alert('Booking could not be confirmed', message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <Stack.Screen options={{ title: 'Checkout', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your seats</Text>
          <Text style={styles.cardValue}>{seatList.join(', ') || 'No seats selected'}</Text>
        </View>

        {tripLoading ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.stateText}>Refreshing trip fare…</Text>
          </View>
        ) : tripError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{tripError}</Text>
            <TouchableOpacity onPress={() => router.replace('/bus' as never)}>
              <Text style={styles.retryText}>Back to trips</Text>
            </TouchableOpacity>
          </View>
        ) : !validFare ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>The trip does not have a valid fare. Please select another trip.</Text>
          </View>
        ) : null}

        <Text style={styles.section}>Passenger details</Text>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Full name</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Jane Doe" placeholderTextColor={Colors.textMuted} autoCapitalize="words" />
        </View>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Phone number</Text>
          <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="+237 6XX XXX XXX" placeholderTextColor={Colors.textMuted} keyboardType="phone-pad" />
        </View>

        <Text style={styles.section}>Authorize payment</Text>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>EataLyft Safe PIN (verified securely by the server)</Text>
          <TextInput
            style={styles.input}
            value={pin}
            onChangeText={(value) => setPin(value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Enter your Safe PIN"
            placeholderTextColor={Colors.textMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            accessibilityLabel="Safe PIN"
          />
        </View>

        <Text style={styles.section}>Payment method</Text>
        {PAYMENT_METHODS.map((method) => (
          <TouchableOpacity
            key={method.id}
            style={[styles.payOption, payment === method.id && styles.payOptionActive]}
            onPress={() => setPayment(method.id)}
            disabled={method.api === 'momopay'}
            accessibilityState={{ disabled: method.api === 'momopay', selected: payment === method.id }}
          >
            <Text style={styles.payIcon}>{method.icon}</Text>
            <Text style={[styles.payLabel, method.api === 'momopay' && { opacity: 0.45 }]}>
              {method.label}{method.api === 'momopay' ? ' · Coming soon' : ''}
            </Text>
            <View style={[styles.radio, payment === method.id && styles.radioActive]} />
          </TouchableOpacity>
        ))}

        <View style={styles.summary}>
          <View style={styles.row}>
            <Text style={styles.sumLabel}>Fare ({seatList.length} × {formatCurrency(baseFarePerSeat)})</Text>
            <Text style={styles.sumValue}>{formatCurrency(fareTotal)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.sumLabel}>EataLyft platform fee ({seatList.length} × {formatCurrency(PLATFORM_FEE_PER_SEAT_XAF)})</Text>
            <Text style={styles.sumValue}>{formatCurrency(platformFee)}</Text>
          </View>
          <Text style={styles.feeNote}>Estimate only. The booking service recalculates the fare and fee from the current trip record before payment.</Text>
          <View style={[styles.row, { marginTop: 8 }]}>
            <Text style={styles.totalLabel}>Estimated total</Text>
            <Text style={styles.totalValue}>{formatCurrency(estimatedTotal)}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={[styles.cta, !canSubmit && styles.ctaDisabled]} onPress={submit} disabled={!canSubmit}>
          {submitting ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.ctaText}>Confirm & Pay</Text>}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  card: { backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, padding: Spacing.md, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  cardTitle: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  cardValue: { ...Fonts.bold, fontSize: 18, color: Colors.white, marginTop: 4 },
  stateCard: { alignItems: 'center', gap: 8, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, padding: Spacing.md, marginBottom: Spacing.md },
  stateText: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  errorCard: { backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, padding: Spacing.md, marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.error },
  errorText: { ...Fonts.semibold, color: Colors.error, fontSize: 13 },
  retryText: { ...Fonts.bold, color: Colors.primary, fontSize: 13, marginTop: 10 },
  section: { ...Fonts.bold, fontSize: 14, color: Colors.white, marginTop: Spacing.md, marginBottom: Spacing.sm },
  inputGroup: { gap: 6, marginBottom: Spacing.sm },
  label: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  input: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    paddingHorizontal: 16, paddingVertical: 14, color: Colors.white, fontSize: 15,
    borderWidth: 1, borderColor: Colors.border,
  },
  payOption: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    paddingHorizontal: 16, paddingVertical: 14,
    borderWidth: 1, borderColor: Colors.border, marginBottom: 8,
  },
  payOptionActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  payIcon: { fontSize: 20 },
  payLabel: { ...Fonts.semibold, fontSize: 14, color: Colors.white, flex: 1 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: Colors.border },
  radioActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  summary: { backgroundColor: Colors.surface, borderRadius: BorderRadius.lg, padding: Spacing.md, marginTop: Spacing.md, borderWidth: 1, borderColor: Colors.border },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 3 },
  sumLabel: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary, flex: 1, marginRight: 8 },
  sumValue: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  feeNote: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, fontStyle: 'italic', marginTop: 8 },
  totalLabel: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  totalValue: { ...Fonts.extrabold, fontSize: 22, color: Colors.primary },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: Spacing.md, paddingBottom: 28, backgroundColor: Colors.background, borderTopWidth: 1, borderTopColor: Colors.border },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center' },
  ctaDisabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
});
