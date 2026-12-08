import { useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView,
  Platform, Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore, useRideStore } from '../../../shared/store';
import type { Ride } from '../../../shared/types';
import { rideApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius, Shadow } from '../../../shared/theme';
import { useLocation } from '../../../shared/hooks';
import { estimateFare, formatCurrency } from '../../../shared/utils';

// ─── constants ────────────────────────────────────────────────────────────────

const PRIMARY = Colors.primary || '#e11d1d';
const SURFACE = '#ffffff';
const BG      = '#f5f5f7';
const BORDER  = '#e5e7eb';
const MUTED   = '#9ca3af';
const DARK    = '#111827';

/** These mirror the Firestore tier IDs used on the web app.
 *  Admin can add ride types in the Admin Panel → Settings → Rides.
 *  Keep in sync with admin config; IDs must match. */
const SERVICE_CLASSES = [
  { id: 'lyftmoto',    emoji: '🏍️', label: 'LyftMoto',   desc: 'Fast & affordable',    seats: 1 },
  { id: 'lyftgo',      emoji: '🚗', label: 'LyftGo',     desc: 'Comfortable sedan',    seats: 4 },
  { id: 'lyftxl',      emoji: '🚐', label: 'LyftXL',     desc: 'For groups',           seats: 6 },
  { id: 'lyftpremium', emoji: '⭐', label: 'Premium',    desc: 'Luxury experience',    seats: 4 },
];

const PAYMENT_METHODS = [
  { id: 'wallet', emoji: '💳', label: 'EataPay',        sublabel: 'Wallet' },
  { id: 'momo',   emoji: '📱', label: 'MTN MoMo',      sublabel: 'Mobile Money' },
  { id: 'orange', emoji: '🟠', label: 'Orange Money',  sublabel: 'Mobile Money' },
  { id: 'cash',   emoji: '💵', label: 'Cash',          sublabel: 'Pay on arrival' },
];

// ─── component ────────────────────────────────────────────────────────────────

export default function RidesScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { selectedClass, setSelectedClass, setActiveRide } = useRideStore();
  const { getCurrentLocation } = useLocation();

  const [pickup,          setPickup]          = useState('');
  const [dropoff,         setDropoff]         = useState('');
  const [paymentMethod,   setPaymentMethod]   = useState('wallet');
  const [promoCode,       setPromoCode]       = useState('');
  const [promoApplied,    setPromoApplied]    = useState(false);
  const [showPromo,       setShowPromo]       = useState(false);
  const [loading,         setLoading]         = useState(false);
  const [estimatedFare,   setEstimatedFare]   = useState(0);
  const [distance,        setDistance]        = useState('');
  const [eta,             setEta]             = useState('');

  const selectedId = selectedClass || SERVICE_CLASSES[1].id;

  const useMyLocation = useCallback(async () => {
    const coords = await getCurrentLocation();
    if (coords) {
      const label = `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
      setPickup(label);
      if (dropoff) {
        const fare = estimateFare(5, selectedId);
        setEstimatedFare(fare);
        setDistance('~5 km');
        setEta('~12 min');
      }
    }
  }, [getCurrentLocation, dropoff, selectedId]);

  const handleClassSelect = (id: string) => {
    setSelectedClass(id);
    if (dropoff) {
      const fare = estimateFare(5, id);
      setEstimatedFare(fare);
    }
  };

  const handleApplyPromo = () => {
    if (!promoCode.trim()) return;
    // Simple client-side stub — full validation on the web booking page
    if (promoCode.toUpperCase().startsWith('EATA')) {
      setPromoApplied(true);
      Alert.alert('Promo Applied!', 'Discount will be applied at checkout.');
    } else {
      Alert.alert('Invalid Code', 'Please check your promo code and try again.');
    }
  };

  const handleBookRide = async () => {
    if (!pickup.trim() || !dropoff.trim()) {
      Alert.alert('Missing Information', 'Please enter both pickup and destination.');
      return;
    }
    if (!user) { Alert.alert('Not signed in', 'Please log in first.'); return; }

    setLoading(true);
    try {
      const fare = estimateFare(5, selectedId);
      const result = await rideApi.request({
        pickupAddress:  pickup,
        dropoffAddress: dropoff,
        pickupCoords:   { lat: 4.0511, lng: 9.7679 },
        dropoffCoords:  { lat: 4.0600, lng: 9.7800 },
        serviceClass:   selectedId,
        paymentMethod,
        fare,
      });
      setActiveRide({ id: result.rideId } as unknown as Ride);
      router.push(`/ride/${result.rideId}`);
    } catch (e: any) {
      Alert.alert('Booking Failed', e.message || 'Could not book your ride. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const discountAmount = promoApplied ? Math.floor(estimatedFare * 0.1) : 0;
  const totalFare      = Math.max(0, estimatedFare - discountAmount);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Book a Ride</Text>
        <Text style={styles.headerSub}>Where are you going?</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── From / To card ── */}
        <View style={styles.card}>
          {/* From */}
          <View style={styles.locationRow}>
            <View style={[styles.locationDot, { backgroundColor: '#3b82f6' }]} />
            <View style={styles.locationDotLine} />
            <Text style={styles.locationLabel}>FROM</Text>
            <TextInput
              style={styles.locationInput}
              value={pickup}
              onChangeText={setPickup}
              placeholder="Pickup location"
              placeholderTextColor={MUTED}
            />
            <TouchableOpacity onPress={useMyLocation} style={styles.gpsBtn}>
              <Text style={styles.gpsBtnText}>📍</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          {/* To */}
          <View style={styles.locationRow}>
            <View style={[styles.locationDot, { backgroundColor: PRIMARY }]} />
            <Text style={styles.locationLabel}>TO</Text>
            <TextInput
              style={styles.locationInput}
              value={dropoff}
              onChangeText={text => {
                setDropoff(text);
                if (text && pickup) {
                  const fare = estimateFare(5, selectedId);
                  setEstimatedFare(fare);
                  setDistance('~5 km');
                  setEta('~12 min');
                }
              }}
              placeholder="Where to?"
              placeholderTextColor={MUTED}
            />
          </View>

          {/* ETA / Distance pill */}
          {distance && eta && (
            <View style={styles.etaPill}>
              <Text style={styles.etaText}>🕐 {eta}  ·  📍 {distance}</Text>
            </View>
          )}
        </View>

        {/* ── Choose a Ride ── */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Choose a Ride</Text>
            {SERVICE_CLASSES.length > 1 && (
              <Text style={styles.compareText}>Compare ⚖️</Text>
            )}
          </View>

          <View style={styles.tierList}>
            {SERVICE_CLASSES.map(cls => {
              const active = selectedId === cls.id;
              const fare   = estimateFare(5, cls.id);
              return (
                <TouchableOpacity
                  key={cls.id}
                  style={[styles.tierRow, active && styles.tierRowActive]}
                  onPress={() => handleClassSelect(cls.id)}
                  activeOpacity={0.8}
                >
                  {/* Emoji car icon */}
                  <View style={[styles.tierIcon, active && styles.tierIconActive]}>
                    <Text style={{ fontSize: 26 }}>{cls.emoji}</Text>
                  </View>

                  {/* Info */}
                  <View style={styles.tierInfo}>
                    <View style={styles.tierNameRow}>
                      <Text style={[styles.tierName, active && { color: PRIMARY }]}>{cls.label}</Text>
                      <Text style={styles.tierSeats}>👤 {cls.seats}</Text>
                    </View>
                    <Text style={styles.tierDesc}>{cls.desc}</Text>
                    {distance && eta && (
                      <Text style={styles.tierMeta}>🕐 {eta}  ·  {distance}</Text>
                    )}
                  </View>

                  {/* Fare + radio */}
                  <View style={styles.tierRight}>
                    <Text style={[styles.tierFare, active && { color: PRIMARY }]}>
                      {estimatedFare > 0 ? formatCurrency(fare) : '—'}
                    </Text>
                    <View style={[styles.radio, active && styles.radioActive]}>
                      {active && <View style={styles.radioDot} />}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── Promo Code ── */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: PRIMARY }]}>🏷 Promo Code</Text>
            {!showPromo && !promoApplied && (
              <TouchableOpacity onPress={() => setShowPromo(true)}>
                <Text style={styles.applyLink}>Apply</Text>
              </TouchableOpacity>
            )}
          </View>

          {promoApplied ? (
            <View style={styles.promoSuccess}>
              <Text style={styles.promoSuccessText}>✅ {promoCode} — {formatCurrency(discountAmount)} off</Text>
              <TouchableOpacity onPress={() => { setPromoApplied(false); setPromoCode(''); }}>
                <Text style={styles.promoRemove}>✕</Text>
              </TouchableOpacity>
            </View>
          ) : showPromo ? (
            <View style={styles.promoRow}>
              <TextInput
                style={styles.promoInput}
                value={promoCode}
                onChangeText={t => setPromoCode(t.toUpperCase())}
                placeholder="Enter promo code"
                placeholderTextColor={MUTED}
                autoCapitalize="characters"
              />
              <TouchableOpacity style={styles.promoBtn} onPress={handleApplyPromo}>
                <Text style={styles.promoBtnText}>Apply</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* ── Payment Method ── */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Payment Method</Text>
            <Text style={styles.secureText}>🔒 Secure</Text>
          </View>

          <View style={styles.paymentGrid}>
            {PAYMENT_METHODS.map(pm => {
              const active = paymentMethod === pm.id;
              return (
                <TouchableOpacity
                  key={pm.id}
                  style={[styles.paymentTile, active && styles.paymentTileActive]}
                  onPress={() => setPaymentMethod(pm.id)}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 22, marginBottom: 4 }}>{pm.emoji}</Text>
                  <Text style={[styles.paymentLabel, active && { color: PRIMARY }]}>{pm.label}</Text>
                  <Text style={styles.paymentSub}>{pm.sublabel}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* spacer for fixed bottom */}
        <View style={{ height: 120 }} />
      </ScrollView>

      {/* ── Fixed bottom ── */}
      <View style={styles.bottomBar}>
        {/* Fare summary */}
        <View style={styles.fareRow}>
          <View>
            <Text style={styles.fareLabel}>Total Fare</Text>
            <Text style={styles.fareAmount}>
              {totalFare > 0 ? formatCurrency(totalFare) : '—'}
            </Text>
            {promoApplied && (
              <Text style={styles.fareDiscount}>-{formatCurrency(discountAmount)} promo</Text>
            )}
          </View>

          <TouchableOpacity
            style={[styles.confirmBtn, (loading || !pickup || !dropoff) && styles.confirmBtnDisabled]}
            onPress={handleBookRide}
            disabled={loading || !pickup || !dropoff}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={styles.confirmBtnText}>Confirm Ride</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.cancelNote}>You can cancel up to 5 mins before pickup</Text>

        {/* Trust badges */}
        <View style={styles.trustRow}>
          {[
            { icon: '📍', label: 'Live Tracking' },
            { icon: '🛡️', label: 'Safe & Reliable' },
            { icon: '✕',  label: 'Easy Cancellation' },
          ].map(b => (
            <View key={b.label} style={styles.trustBadge}>
              <Text style={{ fontSize: 13 }}>{b.icon}</Text>
              <Text style={styles.trustLabel}>{b.label}</Text>
            </View>
          ))}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root:          { flex: 1, backgroundColor: BG },
  header:        { backgroundColor: SURFACE, paddingTop: Platform.OS === 'ios' ? 56 : 20, paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: BORDER },
  headerTitle:   { fontSize: 20, fontWeight: '900', color: DARK, letterSpacing: -0.5 },
  headerSub:     { fontSize: 13, color: MUTED, marginTop: 2, fontWeight: '500' },

  scroll:        { flex: 1 },
  scrollContent: { padding: 16, gap: 12 },

  card:          { backgroundColor: SURFACE, borderRadius: 20, borderWidth: 1, borderColor: BORDER, padding: 16, ...Shadow.sm },

  // Location rows
  locationRow:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  locationDot:   { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: SURFACE, ...Shadow.sm },
  locationDotLine: { position: 'absolute', left: 5, top: 28, width: 2, height: 16, backgroundColor: BORDER },
  locationLabel: { fontSize: 9, fontWeight: '900', color: MUTED, letterSpacing: 1.5, width: 32 },
  locationInput: { flex: 1, fontSize: 14, fontWeight: '600', color: DARK, paddingVertical: 6 },
  gpsBtn:        { width: 32, height: 32, borderRadius: 16, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' },
  gpsBtnText:    { fontSize: 14 },
  divider:       { height: 1, backgroundColor: BORDER, marginVertical: 6, marginLeft: 22 },
  etaPill:       { marginTop: 10, alignSelf: 'flex-start', backgroundColor: BG, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 5 },
  etaText:       { fontSize: 11, fontWeight: '700', color: DARK },

  // Section header
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle:  { fontSize: 15, fontWeight: '900', color: DARK },
  compareText:   { fontSize: 12, fontWeight: '800', color: PRIMARY },

  // Tier rows
  tierList:      { gap: 10 },
  tierRow:       { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 2, borderColor: BORDER, backgroundColor: SURFACE },
  tierRowActive: { borderColor: PRIMARY, backgroundColor: '#fef2f2' },
  tierIcon:      { width: 56, height: 44, borderRadius: 12, backgroundColor: BG, alignItems: 'center', justifyContent: 'center' },
  tierIconActive:{ backgroundColor: '#fee2e2' },
  tierInfo:      { flex: 1, gap: 2 },
  tierNameRow:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tierName:      { fontSize: 13, fontWeight: '900', color: DARK },
  tierSeats:     { fontSize: 10, fontWeight: '700', color: MUTED },
  tierDesc:      { fontSize: 10, fontWeight: '600', color: MUTED },
  tierMeta:      { fontSize: 9, color: MUTED, marginTop: 1 },
  tierRight:     { alignItems: 'flex-end', gap: 6 },
  tierFare:      { fontSize: 14, fontWeight: '900', color: DARK },
  radio:         { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: BORDER, alignItems: 'center', justifyContent: 'center' },
  radioActive:   { borderColor: PRIMARY, backgroundColor: PRIMARY },
  radioDot:      { width: 8, height: 8, borderRadius: 4, backgroundColor: SURFACE },

  // Promo
  applyLink:        { fontSize: 13, fontWeight: '800', color: PRIMARY },
  promoRow:         { flexDirection: 'row', gap: 10 },
  promoInput:       { flex: 1, height: 44, borderRadius: 12, backgroundColor: BG, paddingHorizontal: 14, fontSize: 14, fontWeight: '700', color: DARK },
  promoBtn:         { height: 44, paddingHorizontal: 20, borderRadius: 12, backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center' },
  promoBtnText:     { color: SURFACE, fontWeight: '900', fontSize: 13 },
  promoSuccess:     { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#f0fdf4', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: '#bbf7d0' },
  promoSuccessText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#15803d' },
  promoRemove:      { fontSize: 13, color: MUTED, fontWeight: '700' },

  // Payment
  secureText:     { fontSize: 11, fontWeight: '700', color: '#16a34a' },
  paymentGrid:    { flexDirection: 'row', gap: 8 },
  paymentTile:    { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, borderWidth: 2, borderColor: BORDER, backgroundColor: BG },
  paymentTileActive: { borderColor: PRIMARY, backgroundColor: '#fef2f2' },
  paymentLabel:   { fontSize: 9, fontWeight: '900', color: DARK, textAlign: 'center', letterSpacing: 0.2 },
  paymentSub:     { fontSize: 8, color: MUTED, fontWeight: '600', textAlign: 'center', marginTop: 1 },

  // Bottom bar
  bottomBar:    { backgroundColor: SURFACE, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 12, paddingHorizontal: 16, paddingBottom: Platform.OS === 'ios' ? 28 : 16 },
  fareRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  fareLabel:    { fontSize: 9, fontWeight: '900', color: MUTED, letterSpacing: 1.5, textTransform: 'uppercase' },
  fareAmount:   { fontSize: 22, fontWeight: '900', color: DARK, letterSpacing: -0.5 },
  fareDiscount: { fontSize: 10, fontWeight: '700', color: '#16a34a', marginTop: 1 },
  confirmBtn:   { flex: 1, marginLeft: 20, height: 52, borderRadius: 16, backgroundColor: PRIMARY, alignItems: 'center', justifyContent: 'center', ...Shadow.md },
  confirmBtnDisabled: { opacity: 0.5 },
  confirmBtnText:     { color: SURFACE, fontSize: 15, fontWeight: '900', letterSpacing: 0.2 },
  cancelNote:   { fontSize: 10, color: MUTED, textAlign: 'center', marginBottom: 10, fontWeight: '500' },
  trustRow:     { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 10, borderTopWidth: 1, borderTopColor: BORDER },
  trustBadge:   { alignItems: 'center', gap: 2 },
  trustLabel:   { fontSize: 9, fontWeight: '800', color: MUTED, textAlign: 'center' },
});
