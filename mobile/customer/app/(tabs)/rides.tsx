import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore, useRideStore } from '../../../shared/store';
import { rideApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius, Shadow } from '../../../shared/theme';
import { useLocation } from '../../../shared/hooks';
import { estimateFare, formatCurrency } from '../../../shared/utils';

const SERVICE_CLASSES = [
  { id: 'EataLyft Moto', icon: '🏍️', label: 'Moto', desc: 'Fast & affordable' },
  { id: 'EataLyft', icon: '🚗', label: 'Car', desc: 'Comfortable sedan' },
  { id: 'EataLyft XL', icon: '🚐', label: 'XL', desc: 'For groups' },
  { id: 'EataLyft Premium', icon: '⭐', label: 'Premium', desc: 'Luxury experience' },
];

const PAYMENT_METHODS = [
  { id: 'wallet', icon: '💳', label: 'EataPay Wallet' },
  { id: 'mtn', icon: '📱', label: 'MTN Mobile Money' },
  { id: 'orange', icon: '🟠', label: 'Orange Money' },
  { id: 'cash', icon: '💵', label: 'Cash' },
];

export default function RidesScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { selectedClass, setSelectedClass, setActiveRide } = useRideStore();
  const { getCurrentLocation } = useLocation();

  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('wallet');
  const [loading, setLoading] = useState(false);
  const [estimatedFare, setEstimatedFare] = useState(0);

  const useMyLocation = useCallback(async () => {
    const coords = await getCurrentLocation();
    if (coords) {
      setPickup(`${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`);
      if (dropoff) {
        const fare = estimateFare(5, selectedClass);
        setEstimatedFare(fare);
      }
    }
  }, [getCurrentLocation, dropoff, selectedClass]);

  const handleBookRide = async () => {
    if (!pickup.trim() || !dropoff.trim()) {
      Alert.alert('Missing Information', 'Please enter both pickup and dropoff locations.');
      return;
    }
    if (!user) { Alert.alert('Not logged in'); return; }
    setLoading(true);
    try {
      const fare = estimateFare(5, selectedClass);
      const result = await rideApi.request({
        pickupAddress: pickup,
        dropoffAddress: dropoff,
        pickupCoords: { lat: 5.9631, lng: 10.1591 },
        dropoffCoords: { lat: 5.9600, lng: 10.1550 },
        serviceClass: selectedClass,
        paymentMethod,
        fare,
      });
      router.push(`/ride/${result.rideId}`);
    } catch (e: any) {
      Alert.alert('Booking Failed', e.message || 'Could not book your ride. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Book a Ride</Text>
        <Text style={styles.subtitle}>Where are you going?</Text>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.section}>
          <View style={styles.locationCard}>
            <View style={styles.locationRow}>
              <View style={styles.dotGreen} />
              <TextInput
                style={styles.locationInput}
                placeholder="Pickup location"
                placeholderTextColor={Colors.textMuted}
                value={pickup}
                onChangeText={setPickup}
              />
              <TouchableOpacity onPress={useMyLocation} style={styles.locationBtn}>
                <Text style={styles.locationBtnIcon}>📍</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.divider} />
            <View style={styles.locationRow}>
              <View style={styles.dotRed} />
              <TextInput
                style={styles.locationInput}
                placeholder="Where to?"
                placeholderTextColor={Colors.textMuted}
                value={dropoff}
                onChangeText={(v) => {
                  setDropoff(v);
                  if (v) setEstimatedFare(estimateFare(5, selectedClass));
                }}
              />
            </View>
          </View>
        </View>

        <Text style={styles.sectionLabel}>Choose Service</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.classScroll}>
          {SERVICE_CLASSES.map((cls) => (
            <TouchableOpacity
              key={cls.id}
              style={[styles.classCard, selectedClass === cls.id && styles.classCardActive]}
              onPress={() => {
                setSelectedClass(cls.id);
                if (dropoff) setEstimatedFare(estimateFare(5, cls.id));
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.classIcon}>{cls.icon}</Text>
              <Text style={[styles.classLabel, selectedClass === cls.id && styles.classLabelActive]}>{cls.label}</Text>
              <Text style={styles.classDesc}>{cls.desc}</Text>
              {dropoff && (
                <Text style={[styles.classFare, selectedClass === cls.id && styles.classFareActive]}>
                  {formatCurrency(estimateFare(5, cls.id))}
                </Text>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>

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

        {estimatedFare > 0 && (
          <View style={styles.fareCard}>
            <Text style={styles.fareLabel}>Estimated Fare</Text>
            <Text style={styles.fareAmount}>{formatCurrency(estimatedFare)}</Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.bookBtn, loading && styles.bookBtnDisabled]}
          onPress={handleBookRide}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color={Colors.white} />
            : <Text style={styles.bookBtnText}>Confirm Booking</Text>
          }
        </TouchableOpacity>
        <View style={{ height: 100 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  scroll: { flex: 1, paddingHorizontal: Spacing.lg },
  section: { marginBottom: Spacing.md },
  locationCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, gap: 4,
  },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  dotGreen: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.success },
  dotRed: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  locationInput: { flex: 1, ...Fonts.regular, fontSize: 15, color: Colors.white, paddingVertical: 6 },
  locationBtn: { padding: 4 },
  locationBtnIcon: { fontSize: 18 },
  divider: { height: 1, backgroundColor: Colors.border, marginLeft: 20 },
  sectionLabel: { ...Fonts.semibold, fontSize: 14, color: Colors.textSecondary, marginBottom: 8, marginTop: 4 },
  classScroll: { marginBottom: Spacing.md },
  classCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginRight: 10, alignItems: 'center', gap: 4,
    borderWidth: 1.5, borderColor: Colors.border, width: 110,
  },
  classCardActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  classIcon: { fontSize: 28 },
  classLabel: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  classLabelActive: { color: Colors.primary },
  classDesc: { ...Fonts.regular, fontSize: 10, color: Colors.textMuted, textAlign: 'center' },
  classFare: { ...Fonts.semibold, fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  classFareActive: { color: Colors.primary },
  paymentList: { gap: 8, marginBottom: Spacing.md },
  paymentRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, borderWidth: 1.5, borderColor: Colors.border,
  },
  paymentRowActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '10' },
  paymentIcon: { fontSize: 20 },
  paymentLabel: { ...Fonts.medium, fontSize: 14, color: Colors.white, flex: 1 },
  checkmark: { ...Fonts.bold, fontSize: 16, color: Colors.primary },
  fareCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md,
  },
  fareLabel: { ...Fonts.semibold, fontSize: 14, color: Colors.textSecondary },
  fareAmount: { ...Fonts.extrabold, fontSize: 20, color: Colors.primary },
  bookBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginBottom: Spacing.md,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  bookBtnDisabled: { opacity: 0.7 },
  bookBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
});
