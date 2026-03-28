import { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../../shared/store';
import { parcelApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, estimateFare } from '../../../shared/utils';

const PAYMENT_METHODS = [
  { id: 'wallet', icon: '💳', label: 'EataPay Wallet' },
  { id: 'mtn', icon: '📱', label: 'MTN Mobile Money' },
  { id: 'orange', icon: '🟠', label: 'Orange Money' },
  { id: 'cash', icon: '💵', label: 'Cash on Delivery' },
];

export default function ParcelScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [description, setDescription] = useState('');
  const [weight, setWeight] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('wallet');
  const [loading, setLoading] = useState(false);

  const fee = estimateFare(5, 'EataLyft');

  const handleSubmit = async () => {
    if (!pickup.trim() || !dropoff.trim() || !description.trim()) {
      Alert.alert('Missing fields', 'Please fill in pickup, dropoff, and parcel description.');
      return;
    }
    if (!user) return;
    setLoading(true);
    try {
      const result = await parcelApi.create({
        userId: user.uid,
        pickupAddress: pickup,
        dropoffAddress: dropoff,
        parcelDescription: description,
        weight: weight ? parseFloat(weight) : undefined,
        paymentMethod,
        fee,
      });
      Alert.alert('Parcel Booked!', 'Your parcel delivery has been scheduled. An agent will be assigned shortly.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert('Failed', e.message || 'Could not book your parcel delivery.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Send a Parcel 📦</Text>
        <Text style={styles.subtitle}>Fast & secure delivery across the city</Text>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.locationCard}>
          <View style={styles.locationRow}>
            <Text style={styles.dotGreen}>●</Text>
            <TextInput
              style={styles.locationInput}
              placeholder="Pickup location"
              placeholderTextColor={Colors.textMuted}
              value={pickup}
              onChangeText={setPickup}
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.locationRow}>
            <Text style={styles.dotRed}>●</Text>
            <TextInput
              style={styles.locationInput}
              placeholder="Dropoff location"
              placeholderTextColor={Colors.textMuted}
              value={dropoff}
              onChangeText={setDropoff}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Parcel Description</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder="e.g. Documents, clothing, electronics..."
            placeholderTextColor={Colors.textMuted}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Approximate Weight (kg) — Optional</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 2.5"
            placeholderTextColor={Colors.textMuted}
            value={weight}
            onChangeText={setWeight}
            keyboardType="decimal-pad"
          />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Payment Method</Text>
          <View style={styles.paymentList}>
            {PAYMENT_METHODS.map((pm) => (
              <TouchableOpacity
                key={pm.id}
                style={[styles.paymentRow, paymentMethod === pm.id && styles.paymentRowActive]}
                onPress={() => setPaymentMethod(pm.id)}
                activeOpacity={0.8}
              >
                <Text style={styles.paymentIcon}>{pm.icon}</Text>
                <Text style={styles.paymentLabel}>{pm.label}</Text>
                {paymentMethod === pm.id && <Text style={styles.checkmark}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Delivery Fee</Text>
            <Text style={styles.summaryValue}>{formatCurrency(fee)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Estimated Time</Text>
            <Text style={styles.summaryValue}>45–60 min</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color={Colors.white} />
            : <Text style={styles.submitBtnText}>Book Parcel Delivery</Text>
          }
        </TouchableOpacity>
        <View style={{ height: 60 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  backBtn: { marginBottom: 8 },
  backBtnText: { ...Fonts.medium, fontSize: 15, color: Colors.textSecondary },
  title: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  scroll: { flex: 1, paddingHorizontal: Spacing.lg },
  locationCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
    gap: 4, marginBottom: Spacing.md,
  },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  dotGreen: { fontSize: 14, color: Colors.success },
  dotRed: { fontSize: 14, color: Colors.primary },
  locationInput: { flex: 1, ...Fonts.regular, fontSize: 15, color: Colors.white, paddingVertical: 6 },
  divider: { height: 1, backgroundColor: Colors.border, marginLeft: 24 },
  section: { marginBottom: Spacing.md, gap: 8 },
  sectionLabel: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  input: {
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, paddingHorizontal: 14, paddingVertical: 12,
    color: Colors.white, fontSize: 15,
  },
  textarea: { height: 90, textAlignVertical: 'top' },
  paymentList: { gap: 8 },
  paymentRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, borderWidth: 1.5, borderColor: Colors.border,
  },
  paymentRowActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '10' },
  paymentIcon: { fontSize: 20 },
  paymentLabel: { ...Fonts.medium, fontSize: 14, color: Colors.white, flex: 1 },
  checkmark: { ...Fonts.bold, fontSize: 16, color: Colors.primary },
  summaryCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
    gap: 8, marginBottom: Spacing.md,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  summaryValue: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  submitBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginBottom: Spacing.md,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  submitBtnDisabled: { opacity: 0.7 },
  submitBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
});
