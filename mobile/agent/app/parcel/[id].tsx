import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator, Linking,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { doc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAgentStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { Parcel } from '../../../shared/types';
import { LinearGradient } from 'expo-linear-gradient';

const STEPS = [
  { key: 'assigned',   label: 'Assigned',   icon: '📋' },
  { key: 'picked_up',  label: 'Picked Up',  icon: '🛺' },
  { key: 'in_transit', label: 'In Transit', icon: '🚀' },
  { key: 'delivered',  label: 'Delivered',  icon: '✅' },
];

const STATUS_ORDER = ['assigned', 'picked_up', 'in_transit', 'delivered'];

export default function CourierParcelDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { setActiveDelivery, incrementTodayCount, addEarnings } = useAgentStore();
  const [parcel, setParcel] = useState<Parcel | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    const unsub = onSnapshot(doc(db, 'parcels', id), (snap) => {
      if (snap.exists()) setParcel({ id: snap.id, ...snap.data() } as Parcel);
      setLoading(false);
    }, (err) => {
      console.warn('[ParcelDetail]', err);
      setLoading(false);
    });
    return () => unsub();
  }, [id]);

  const handlePickup = () => {
    Alert.alert(
      '🛺 Confirm Pickup',
      'Confirm that you have collected this parcel from the sender?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Picked Up',
          onPress: async () => {
            setBusy(true);
            try {
              await updateDoc(doc(db, 'parcels', id!), {
                status: 'picked_up',
                pickedUpAt: serverTimestamp(),
              });
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Could not update status.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleMarkInTransit = () => {
    Alert.alert(
      '🚀 Mark In Transit',
      'Confirm you are now en route to the delivery address?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, In Transit',
          onPress: async () => {
            setBusy(true);
            try {
              await updateDoc(doc(db, 'parcels', id!), {
                status: 'in_transit',
                inTransitAt: serverTimestamp(),
              });
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Could not update status.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleMarkDelivered = () => {
    Alert.alert(
      '✅ Confirm Delivery',
      'Confirm that you have delivered this parcel to the recipient?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Delivered',
          onPress: async () => {
            setBusy(true);
            try {
              await updateDoc(doc(db, 'parcels', id!), {
                status: 'delivered',
                deliveredAt: serverTimestamp(),
              });
              setActiveDelivery(null);
              const earning = (parcel?.fee || 0) * 0.75;
              incrementTodayCount();
              addEarnings(earning);
              Alert.alert('🎉 Delivery Complete!', `You earned ${formatCurrency(earning)}`, [
                { text: 'OK', onPress: () => router.replace('/(tabs)') },
              ]);
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Could not mark as delivered.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!parcel) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Parcel not found.</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLink}>← Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const currentIdx = STATUS_ORDER.indexOf(parcel.status as string);
  const isDelivered = parcel.status === 'delivered';
  const myEarning = (parcel.fee || 0) * 0.75;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>📦 Parcel Delivery</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(parcel.status) + '22' }]}>
            <Text style={[styles.statusText, { color: getStatusColor(parcel.status) }]}>
              {getStatusLabel(parcel.status)}
            </Text>
          </View>
        </View>
        <Text style={styles.subId}>Parcel #{parcel.id.substring(0, 8).toUpperCase()}</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.stepsRow}>
          {STEPS.map((step, i) => {
            const done = currentIdx > i;
            const active = parcel.status === step.key;
            return (
              <View key={step.key} style={styles.step}>
                <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                  {done && <Text style={styles.stepCheck}>✓</Text>}
                  {active && <Text style={styles.stepCheck}>•</Text>}
                </View>
                {i < STEPS.length - 1 && (
                  <View style={[styles.stepLine, done && styles.stepLineDone]} />
                )}
                <Text style={[styles.stepLabel, (done || active) && styles.stepLabelActive]}>
                  {step.icon} {step.label}
                </Text>
              </View>
            );
          })}
        </View>

        <LinearGradient colors={[Colors.primary + '22', Colors.background]} style={styles.earningCard}>
          <Text style={styles.earningLabel}>Your Delivery Earning</Text>
          <Text style={styles.earningAmount}>{formatCurrency(myEarning)}</Text>
          <Text style={styles.earningNote}>75% of {formatCurrency(parcel.fee)} delivery fee</Text>
        </LinearGradient>

        <View style={styles.routeCard}>
          <View style={styles.routeRow}>
            <View style={styles.dotGreen} />
            <View style={styles.routeInfo}>
              <Text style={styles.routeLabel}>PICKUP</Text>
              <Text style={styles.routeAddr}>{parcel.pickupAddress}</Text>
            </View>
            <TouchableOpacity
              style={styles.mapsBtn}
              onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(parcel.pickupAddress)}`)}
            >
              <Text style={styles.mapsBtnText}>🗺️</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.vertLine} />
          <View style={styles.routeRow}>
            <View style={styles.dotRed} />
            <View style={styles.routeInfo}>
              <Text style={styles.routeLabel}>DROPOFF</Text>
              <Text style={styles.routeAddr}>{parcel.dropoffAddress}</Text>
            </View>
            <TouchableOpacity
              style={styles.mapsBtn}
              onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(parcel.dropoffAddress)}`)}
            >
              <Text style={styles.mapsBtnText}>🗺️</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Parcel Details</Text>
          {[
            { label: 'Description', value: parcel.parcelDescription || 'N/A' },
            { label: 'Weight', value: parcel.weight ? `${parcel.weight} kg` : 'Not specified' },
            { label: 'Payment', value: (parcel.paymentMethod || 'N/A').toUpperCase() },
            { label: 'Payment Status', value: (parcel.paymentStatus || 'pending').toUpperCase() },
            { label: 'Booked At', value: formatDate(parcel.createdAt) },
          ].map((item) => (
            <View key={item.label} style={styles.detailRow}>
              <Text style={styles.detailLabel}>{item.label}</Text>
              <Text style={styles.detailValue} numberOfLines={2}>{item.value}</Text>
            </View>
          ))}
        </View>

        {parcel.status === 'assigned' && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.pickupBtn, busy && styles.btnDisabled]}
            onPress={handlePickup}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.actionBtnText}>🛺 Confirm Pickup</Text>
            }
          </TouchableOpacity>
        )}

        {parcel.status === 'picked_up' && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.transitBtn, busy && styles.btnDisabled]}
            onPress={handleMarkInTransit}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.actionBtnText}>🚀 Mark In Transit</Text>
            }
          </TouchableOpacity>
        )}

        {parcel.status === 'in_transit' && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.deliverBtn, busy && styles.btnDisabled]}
            onPress={handleMarkDelivered}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.actionBtnText}>✅ Mark as Delivered</Text>
            }
          </TouchableOpacity>
        )}

        {isDelivered && (
          <View style={styles.completedCard}>
            <Text style={styles.completedIcon}>🎉</Text>
            <Text style={styles.completedTitle}>Delivery Complete!</Text>
            <Text style={styles.completedEarning}>You earned {formatCurrency(myEarning)}</Text>
            <TouchableOpacity style={styles.homeBtn} onPress={() => router.replace('/(tabs)')}>
              <Text style={styles.homeBtnText}>Back to Dashboard</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 80 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  centered: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorText: { ...Fonts.semibold, color: Colors.textSecondary, fontSize: 16 },
  backLink: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  header: {
    paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 4,
  },
  backBtn: { marginBottom: 4 },
  backText: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 12, paddingVertical: 5 },
  statusText: { ...Fonts.semibold, fontSize: 12 },
  subId: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  scroll: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  stepsRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    marginBottom: Spacing.md, paddingHorizontal: 4,
  },
  step: { alignItems: 'center', gap: 6, flex: 1, position: 'relative' },
  stepDot: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: Colors.border, alignItems: 'center', justifyContent: 'center',
    zIndex: 1,
  },
  stepDotActive: { backgroundColor: Colors.primary },
  stepDotDone: { backgroundColor: Colors.success },
  stepCheck: { fontSize: 13, color: Colors.white },
  stepLine: {
    position: 'absolute', top: 14, left: '50%', right: '-50%',
    height: 2, backgroundColor: Colors.border,
  },
  stepLineDone: { backgroundColor: Colors.success },
  stepLabel: { ...Fonts.medium, fontSize: 9, color: Colors.textMuted, textAlign: 'center' },
  stepLabelActive: { color: Colors.white },
  earningCard: {
    borderRadius: BorderRadius.xl, padding: Spacing.lg, alignItems: 'center',
    marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.primary + '33', gap: 4,
  },
  earningLabel: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  earningAmount: { ...Fonts.extrabold, fontSize: 36, color: Colors.success },
  earningNote: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  routeCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.border, gap: 6,
  },
  routeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dotGreen: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.success, marginTop: 5 },
  dotRed: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.primary, marginTop: 5 },
  vertLine: { width: 1, height: 18, backgroundColor: Colors.border, marginLeft: 5.5, marginVertical: 2 },
  routeInfo: { flex: 1 },
  routeLabel: { ...Fonts.bold, fontSize: 10, color: Colors.textMuted, letterSpacing: 1 },
  routeAddr: { ...Fonts.semibold, fontSize: 14, color: Colors.white, lineHeight: 20 },
  mapsBtn: {
    backgroundColor: Colors.background, borderRadius: 8, padding: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  mapsBtnText: { fontSize: 16 },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.border, gap: 10,
  },
  cardTitle: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  detailLabel: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  detailValue: { ...Fonts.semibold, fontSize: 13, color: Colors.white, maxWidth: '60%', textAlign: 'right' },
  actionBtn: {
    borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center',
    marginBottom: Spacing.md,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 6,
  },
  pickupBtn: { backgroundColor: Colors.warning, shadowColor: Colors.warning },
  transitBtn: { backgroundColor: Colors.info, shadowColor: Colors.info },
  deliverBtn: { backgroundColor: Colors.success, shadowColor: Colors.success },
  btnDisabled: { opacity: 0.6 },
  actionBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  completedCard: {
    backgroundColor: Colors.success + '15', borderRadius: BorderRadius.xl,
    borderWidth: 1, borderColor: Colors.success + '44',
    padding: Spacing.xl, alignItems: 'center', gap: 8, marginBottom: Spacing.md,
  },
  completedIcon: { fontSize: 48 },
  completedTitle: { ...Fonts.extrabold, fontSize: 20, color: Colors.success },
  completedEarning: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  homeBtn: {
    backgroundColor: Colors.success, borderRadius: BorderRadius.lg,
    paddingHorizontal: 24, paddingVertical: 12, marginTop: 8,
  },
  homeBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 14 },
});
