import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { Ride } from '../../../shared/types';

export default function RideDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [ride, setRide] = useState<Ride | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!id) return;
    getDoc(doc(db, 'rides', id))
      .then((snap) => {
        if (snap.exists()) setRide({ id: snap.id, ...snap.data() } as Ride);
      })
      .catch(console.warn)
      .finally(() => setLoading(false));
  }, [id]);

  const handleCancel = async () => {
    Alert.alert('Cancel Ride', 'Are you sure you want to cancel this ride?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel Ride', style: 'destructive',
        onPress: async () => {
          setProcessing(true);
          try {
            await updateDoc(doc(db, 'rides', id!), {
              status: 'cancelled', cancelledAt: serverTimestamp(),
            });
            setRide((prev) => prev ? { ...prev, status: 'cancelled' } : prev);
            Alert.alert('Done', 'Ride has been cancelled.');
          } catch (e: any) {
            Alert.alert('Error', e.message);
          } finally {
            setProcessing(false);
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.centered}><ActivityIndicator size="large" color={Colors.primary} /></View>
    );
  }

  if (!ride) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Ride not found.</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLink}>← Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Ride Detail</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(ride.status) + '22' }]}>
            <Text style={[styles.statusText, { color: getStatusColor(ride.status) }]}>
              {getStatusLabel(ride.status)}
            </Text>
          </View>
        </View>
        <Text style={styles.rideId}>#{ride.id.substring(0, 8).toUpperCase()}</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.locationCard}>
          <View style={styles.locationRow}>
            <View style={styles.dotGreen} />
            <View style={styles.locationInfo}>
              <Text style={styles.locationLabel}>Pickup</Text>
              <Text style={styles.locationAddr}>{ride.pickupAddress}</Text>
            </View>
          </View>
          <View style={styles.verticalLine} />
          <View style={styles.locationRow}>
            <View style={styles.dotRed} />
            <View style={styles.locationInfo}>
              <Text style={styles.locationLabel}>Dropoff</Text>
              <Text style={styles.locationAddr}>{ride.dropoffAddress}</Text>
            </View>
          </View>
        </View>

        <View style={styles.detailsCard}>
          <Text style={styles.cardTitle}>Ride Information</Text>
          {[
            { label: 'Service Class', value: ride.serviceClass },
            { label: 'Fare', value: formatCurrency(ride.fare) },
            { label: 'Payment Method', value: ride.paymentMethod },
            { label: 'Rider ID', value: ride.userId?.substring(0, 12) + '...' },
            { label: 'Driver ID', value: ride.driverId ? ride.driverId.substring(0, 12) + '...' : 'Not assigned' },
            { label: 'Booked At', value: formatDate(ride.createdAt) },
          ].map((item) => (
            <View key={item.label} style={styles.detailRow}>
              <Text style={styles.detailLabel}>{item.label}</Text>
              <Text style={styles.detailValue}>{item.value}</Text>
            </View>
          ))}
        </View>

        {ride.status !== 'cancelled' && ride.status !== 'completed' && (
          <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} disabled={processing}>
            {processing
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.cancelBtnText}>✕ Cancel This Ride</Text>
            }
          </TouchableOpacity>
        )}

        <View style={{ height: 60 }} />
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
    paddingTop: 60, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 4,
  },
  backBtn: { marginBottom: 4 },
  backText: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 12, paddingVertical: 5 },
  statusText: { ...Fonts.semibold, fontSize: 12 },
  rideId: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  scroll: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  locationCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.border, gap: 4,
  },
  locationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dotGreen: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.success, marginTop: 4 },
  dotRed: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.primary, marginTop: 4 },
  verticalLine: { width: 1, height: 20, backgroundColor: Colors.border, marginLeft: 5.5, marginVertical: 2 },
  locationInfo: { flex: 1 },
  locationLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  locationAddr: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  detailsCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.border, gap: 10,
  },
  cardTitle: { ...Fonts.bold, fontSize: 16, color: Colors.white, marginBottom: 4 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  detailLabel: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  detailValue: { ...Fonts.semibold, fontSize: 13, color: Colors.white, maxWidth: '60%', textAlign: 'right' },
  cancelBtn: {
    backgroundColor: Colors.error, borderRadius: BorderRadius.xl,
    paddingVertical: 16, alignItems: 'center',
  },
  cancelBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 15 },
});
