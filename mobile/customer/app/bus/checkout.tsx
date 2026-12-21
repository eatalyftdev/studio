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

type PlatformFee = { type: 'fixed' | 'percentage'; value: number };

const PAYMENT_METHODS = [
  { id: 'wallet', icon: '💳', label: 'EataPay Wallet', api: 'wallet' as const },
  { id: 'mtn', icon: '📱', label: 'MTN Mobile Money', api: 'momopay' as const },
  { id: 'orange', icon: '🟠', label: 'Orange Money', api: 'momopay' as const },
];

// Fallback only used until the live admin config arrives.
const FALLBACK_FEE: PlatformFee = { type: 'fixed', value: 500 };

export default function BusCheckout() {
  const { tripId, seats, fare } = useLocalSearchParams<{ tripId: string; seats: string; fare: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const seatList = (seats || '').split(',').filter(Boolean);

  const [name, setName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState((user as any)?.phoneNumber || '');
  const [payment, setPayment] = useState('wallet');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Live-subscribe to the central pricing config so changes made in
  // admin/settings/bus immediately reflect on the customer's checkout total.
  const [platformFee, setPlatformFee] = useState<PlatformFee>(FALLBACK_FEE);
  const [feeLoaded, setFeeLoaded] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'system', 'settings', 'bus', 'config'),
      snap => {
        const d = snap.data() as any;
        if (d?.platformFee?.type && d.platformFee.value != null) {
          setPlatformFee({
            type: d.platformFee.type === 'percentage' ? 'percentage' : 'fixed',
            value: Number(d.platformFee.value) || 0,
          });
        }
        setFeeLoaded(true);
      },
      err => {
        console.warn('[Bus/Checkout] platform fee subscribe failed', err);
        setFeeLoaded(true);
      },
    );
    return () => unsub();
  }, []);

  const fareTotal = parseInt(fare || '0', 10);
  const farePerSeat = seatList.length > 0 ? Math.round(fareTotal / seatList.length) : 0;

  const bookingFeePerSeat = useMemo(() => {
    if (platformFee.type === 'percentage') {
      return Math.round((farePerSeat * platformFee.value) / 100);
    }
    return Math.round(platformFee.value);
  }, [platformFee, farePerSeat]);

  const bookingFee = bookingFeePerSeat * seatList.length;
  const grand = fareTotal + bookingFee;

  const submit = async () => {
    if (!name.trim() || !phone.trim()) {
      Alert.alert('Missing info', 'Please fill in passenger name and phone.');
      return;
    }
    const method = PAYMENT_METHODS.find(m => m.id === payment);
    if (!method || method.api !== 'wallet') return;
    if (!/^\\d{4,6}$/.test(pin)) {
      Alert.alert('Safe PIN required', 'Enter your 4–6 digit Safe PIN to authorize this booking.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post<{ bookingId: string; ticketIds?: string[] }>('/api/bus/book-trip', {
        tripId,
        seatNumbers: seatList,
        passengerName: name,
        passengerPhone: phone,
        paymentMethod: method.api,
        pin,
      });
      router.replace(`/bus/ticket/${res.bookingId}` as any);
    } catch (e: any) {
      Alert.alert('Booking failed', e.message || 'Please try again.');
    } finally { setSubmitting(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <Stack.Screen options={{ title: 'Checkout', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 120 }}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your seats</Text>
          <Text style={styles.cardValue}>{seatList.join(', ')}</Text>
        </View>

        <Text style={styles.section}>Passenger details</Text>
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Full name</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Jane Doe" placeholderTextColor={Colors.textMuted} />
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
            onChangeText={(value) => setPin(value.replace(/\\D/g, '').slice(0, 6))}
            placeholder="Enter your Safe PIN"
            placeholderTextColor={Colors.textMuted}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
            accessibilityLabel="Safe PIN"
          />
        </View>

        <Text style={styles.section}>Payment method</Text>
        {PAYMENT_METHODS.map(m => (
          <TouchableOpacity
            key={m.id}
            style={[styles.payOption, payment === m.id && styles.payOptionActive]}
            onPress={() => setPayment(m.id)}
            disabled={m.api === 'momopay'}
            accessibilityState={{ disabled: m.api === 'momopay', selected: payment === m.id }}
          >
            <Text style={styles.payIcon}>{m.icon}</Text>
            <Text style={[styles.payLabel, m.api === 'momopay' && { opacity: 0.45 }]}>{m.label}{m.api === 'momopay' ? ' · Coming soon' : ''}</Text>
            <View style={[styles.radio, payment === m.id && styles.radioActive]} />
          </TouchableOpacity>
        ))}

        <View style={styles.summary}>
          <View style={styles.row}>
            <Text style={styles.sumLabel}>Fare ({seatList.length} × {formatCurrency(farePerSeat)})</Text>
            <Text style={styles.sumValue}>{formatCurrency(fareTotal)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.sumLabel}>
              Platform fee
              {platformFee.type === 'percentage'
                ? ` (${platformFee.value}% × ${seatList.length})`
                : ` (${formatCurrency(platformFee.value)} × ${seatList.length})`}
            </Text>
            <Text style={styles.sumValue}>{formatCurrency(bookingFee)}</Text>
          </View>
          <Text style={styles.feeNote}>
            {feeLoaded ? 'Set by EataLyft admin · updates apply to new tickets only.' : 'Loading current platform fee…'}
          </Text>
          <View style={[styles.row, { marginTop: 8 }]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{formatCurrency(grand)}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={[styles.cta, submitting && { opacity: 0.6 }]} onPress={submit} disabled={submitting}>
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
  feeNote: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, fontStyle: 'italic', marginTop: 2 },
  totalLabel: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  totalValue: { ...Fonts.extrabold, fontSize: 22, color: Colors.primary },
  footer: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: Spacing.md, paddingBottom: 28, backgroundColor: Colors.background, borderTopWidth: 1, borderTopColor: Colors.border },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center' },
  ctaText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
});
