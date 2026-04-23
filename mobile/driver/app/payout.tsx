import { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, ScrollView, Alert,
  ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useAuthStore } from '../../shared/store';
import { useRealtimeCollection } from '../../shared/hooks';
import { requestPayout, usePayoutRequests, PayoutMethod, PayoutStatus } from '../../shared/payouts';
import { HapticButton, EmptyState } from '../../shared/components';
import { Colors, Fonts, Spacing, BorderRadius } from '../../shared/theme';
import { formatCurrency, formatDate } from '../../shared/utils';
import { Ride } from '../../shared/types';

const METHODS: { id: PayoutMethod; label: string; icon: string; placeholder: string }[] = [
  { id: 'mtn', label: 'MTN MoMo', icon: '📱', placeholder: '+237 6XX XXX XXX' },
  { id: 'orange', label: 'Orange Money', icon: '🟠', placeholder: '+237 6XX XXX XXX' },
  { id: 'bank', label: 'Bank account', icon: '🏦', placeholder: 'Account number' },
];

const STATUS_COLOR: Record<PayoutStatus, string> = {
  pending: Colors.warning,
  processing: Colors.info,
  paid: Colors.success,
  rejected: Colors.error,
};

const MIN_PAYOUT = 5000;

export default function DriverPayoutScreen() {
  const { user } = useAuthStore();
  const router = useRouter();
  const { data: rides } = useRealtimeCollection<Ride>(
    'rides',
    [{ field: 'driverId', op: '==', value: user?.uid || '' }, { field: 'status', op: '==', value: 'completed' }],
    'createdAt',
    500,
  );
  const { data: payouts } = usePayoutRequests(user?.uid || null);

  const [method, setMethod] = useState<PayoutMethod>('mtn');
  const [account, setAccount] = useState((user as any)?.phoneNumber || '');
  const [amount, setAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const lifetimeNet = useMemo(
    () => Math.round(rides.reduce((s, r) => s + (r.fare || 0), 0) * 0.75),
    [rides],
  );
  const pendingTotal = useMemo(
    () => payouts.filter(p => p.status !== 'rejected' && p.status !== 'paid').reduce((s, p) => s + p.amount, 0),
    [payouts],
  );
  const paidTotal = useMemo(
    () => payouts.filter(p => p.status === 'paid').reduce((s, p) => s + p.amount, 0),
    [payouts],
  );
  const available = Math.max(0, lifetimeNet - pendingTotal - paidTotal);

  const submit = async () => {
    const n = parseInt(amount, 10);
    if (!n || isNaN(n) || n < MIN_PAYOUT) {
      Alert.alert('Invalid amount', `Minimum payout is ${formatCurrency(MIN_PAYOUT)}.`);
      return;
    }
    if (n > available) {
      Alert.alert('Insufficient balance', `You can only request up to ${formatCurrency(available)} right now.`);
      return;
    }
    if (!account.trim()) { Alert.alert('Missing account', 'Enter your payout account.'); return; }
    setSubmitting(true);
    try {
      await requestPayout({
        userId: user!.uid, role: 'driver',
        amount: n, method, account: account.trim(),
        accountName: user?.displayName,
      });
      Alert.alert('Request submitted', 'Your payout will be processed within 1-3 business days.', [
        { text: 'OK', onPress: () => { setAmount(''); } },
      ]);
    } catch (e: any) {
      Alert.alert('Could not submit', e.message || 'Try again.');
    } finally { setSubmitting(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <Stack.Screen options={{ title: 'Request payout', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: 60 }}>
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Available to withdraw</Text>
          <Text style={styles.balanceValue}>{formatCurrency(available)}</Text>
          <View style={styles.balanceRow}>
            <View style={styles.balanceItem}>
              <Text style={styles.balanceItemLabel}>Pending</Text>
              <Text style={styles.balanceItemValue}>{formatCurrency(pendingTotal)}</Text>
            </View>
            <View style={styles.balanceDivider} />
            <View style={styles.balanceItem}>
              <Text style={styles.balanceItemLabel}>Paid out</Text>
              <Text style={styles.balanceItemValue}>{formatCurrency(paidTotal)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.section}>Payout method</Text>
        <View style={styles.methodRow}>
          {METHODS.map(m => (
            <HapticButton
              key={m.id}
              haptic="selection"
              style={[styles.methodChip, method === m.id && styles.methodChipActive] as any}
              onPress={() => setMethod(m.id)}
            >
              <Text style={styles.methodIcon}>{m.icon}</Text>
              <Text style={[styles.methodLabel, method === m.id && { color: Colors.primary }]}>{m.label}</Text>
            </HapticButton>
          ))}
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Account</Text>
          <TextInput
            style={styles.input}
            value={account}
            onChangeText={setAccount}
            placeholder={METHODS.find(m => m.id === method)?.placeholder}
            placeholderTextColor={Colors.textMuted}
            keyboardType={method === 'bank' ? 'default' : 'phone-pad'}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Amount (XAF)</Text>
          <TextInput
            style={styles.input}
            value={amount}
            onChangeText={t => setAmount(t.replace(/[^0-9]/g, ''))}
            placeholder={`Min ${formatCurrency(MIN_PAYOUT)}`}
            placeholderTextColor={Colors.textMuted}
            keyboardType="numeric"
          />
          <View style={styles.quickRow}>
            {[5000, 10000, 25000, available].filter(n => n >= MIN_PAYOUT).slice(0, 4).map(n => (
              <HapticButton key={n} haptic="selection" style={styles.quick as any} onPress={() => setAmount(String(n))}>
                <Text style={styles.quickText}>{formatCurrency(n)}</Text>
              </HapticButton>
            ))}
          </View>
        </View>

        <HapticButton
          haptic="medium"
          style={[styles.submit, (submitting || available < MIN_PAYOUT) && { opacity: 0.5 }] as any}
          onPress={submit}
          disabled={submitting || available < MIN_PAYOUT}
        >
          {submitting
            ? <ActivityIndicator color={Colors.white} />
            : <Text style={styles.submitText}>Request payout</Text>}
        </HapticButton>

        <Text style={styles.section}>Recent requests</Text>
        {payouts.length === 0
          ? <EmptyState icon="💸" title="No payout requests yet" subtitle="Your past withdrawals will show up here." />
          : payouts.map(p => (
              <View key={p.id} style={styles.payRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.payAmount}>{formatCurrency(p.amount)}</Text>
                  <Text style={styles.payMeta}>
                    {p.method.toUpperCase()} • {p.account} • {p.createdAt?.toDate ? formatDate(p.createdAt.toDate()) : '—'}
                  </Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: STATUS_COLOR[p.status] + '22', borderColor: STATUS_COLOR[p.status] }]}>
                  <Text style={[styles.statusText, { color: STATUS_COLOR[p.status] }]}>{p.status}</Text>
                </View>
              </View>
          ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  balanceCard: { backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, padding: Spacing.lg, marginBottom: Spacing.md, gap: 6 },
  balanceLabel: { ...Fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  balanceValue: { ...Fonts.extrabold, fontSize: 36, color: Colors.white },
  balanceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  balanceItem: { flex: 1, gap: 2 },
  balanceItemLabel: { ...Fonts.regular, fontSize: 11, color: 'rgba(255,255,255,0.75)' },
  balanceItemValue: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  balanceDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.25)' },
  section: { ...Fonts.bold, fontSize: 14, color: Colors.white, marginTop: Spacing.md, marginBottom: Spacing.sm },
  methodRow: { flexDirection: 'row', gap: 8, marginBottom: Spacing.sm },
  methodChip: { flex: 1, alignItems: 'center', paddingVertical: 14, gap: 4, backgroundColor: Colors.surface, borderRadius: BorderRadius.md, borderWidth: 1.5, borderColor: Colors.border },
  methodChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  methodIcon: { fontSize: 22 },
  methodLabel: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  inputGroup: { gap: 6, marginTop: Spacing.sm },
  label: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  input: { backgroundColor: Colors.surface, borderRadius: BorderRadius.md, paddingHorizontal: 16, paddingVertical: 14, color: Colors.white, fontSize: 15, borderWidth: 1, borderColor: Colors.border },
  quickRow: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  quick: { backgroundColor: Colors.surface, borderRadius: BorderRadius.full, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: Colors.border },
  quickText: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary },
  submit: { backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center', marginTop: Spacing.md },
  submitText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Colors.border },
  payAmount: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  payMeta: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full, borderWidth: 1 },
  statusText: { ...Fonts.bold, fontSize: 11, textTransform: 'uppercase' },
});
