import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Linking, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSocket, useRealtimeDoc } from '../../../shared/hooks';
import { rideApi } from '../../../shared/api';
import { useAuthStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { Ride } from '../../../shared/types';

const STATUS_STEPS = ['searching', 'matched', 'driver_arriving', 'in_progress', 'completed'];

function StatusStep({ label, active, done }: { label: string; active: boolean; done: boolean }) {
  return (
    <View style={styles.step}>
      <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
        {done && <Text style={styles.stepCheck}>✓</Text>}
      </View>
      <Text style={[styles.stepLabel, (active || done) && styles.stepLabelActive]}>{label}</Text>
    </View>
  );
}

export default function RideTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const { data: ride, loading } = useRealtimeDoc<Ride>('rides', id);
  const [cancelling, setCancelling] = useState(false);
  const { on } = useSocket(user?.uid || null, 'user');

  useEffect(() => {
    const unsub = on('ride_status_update', (data: { rideId: string; status: string }) => {
      if (data.rideId === id) {
        console.log('[Socket] Ride status update:', data.status);
      }
    });
    return unsub;
  }, [id, on]);

  const handleCancel = () => {
    Alert.alert('Cancel Ride?', 'Are you sure you want to cancel this ride?', [
      { text: 'Keep Ride', style: 'cancel' },
      {
        text: 'Cancel Ride', style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await rideApi.cancel(id, 'Customer cancelled');
            router.back();
          } catch (e: any) {
            Alert.alert('Error', e.message || 'Could not cancel ride.');
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  };

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  if (!ride) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center', padding: 40 }]}>
      <Text style={styles.errorText}>Ride not found</Text>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <Text style={styles.backBtnText}>Go Back</Text>
      </TouchableOpacity>
    </View>
  );

  const currentStepIndex = STATUS_STEPS.indexOf(ride.status);

  return (
    <View style={styles.container}>
      <View style={styles.mapPlaceholder}>
        <Text style={styles.mapIcon}>🗺️</Text>
        <Text style={styles.mapText}>Live Map Tracking</Text>
        {ride.driverLocation && (
          <Text style={styles.mapCoords}>
            Driver: {ride.driverLocation.lat.toFixed(4)}, {ride.driverLocation.lng.toFixed(4)}
          </Text>
        )}
      </View>

      <View style={styles.sheet}>
        <View style={styles.statusBar}>
          <View style={[styles.statusDot, { backgroundColor: getStatusColor(ride.status) }]} />
          <Text style={styles.statusText}>{getStatusLabel(ride.status)}</Text>
        </View>

        {ride.status === 'searching' && (
          <View style={styles.searchingSection}>
            <ActivityIndicator color={Colors.primary} size="small" />
            <Text style={styles.searchingText}>Finding the best driver for you...</Text>
          </View>
        )}

        <View style={styles.stepsRow}>
          {['Searching', 'Matched', 'Arriving', 'On Trip', 'Done'].map((label, i) => (
            <StatusStep key={label} label={label} done={i < currentStepIndex} active={i === currentStepIndex} />
          ))}
        </View>

        {ride.driverName && (
          <View style={styles.driverCard}>
            <View style={styles.driverAvatar}>
              <Text style={styles.driverAvatarText}>🚗</Text>
            </View>
            <View style={styles.driverInfo}>
              <Text style={styles.driverName}>{ride.driverName}</Text>
              {ride.vehiclePlate && <Text style={styles.driverPlate}>🚗 {ride.vehiclePlate}</Text>}
              {ride.driverRating && <Text style={styles.driverRating}>⭐ {ride.driverRating}</Text>}
            </View>
            <TouchableOpacity
              style={styles.callBtn}
              onPress={() => ride.driverPhone && Linking.openURL(`tel:${ride.driverPhone}`)}
            >
              <Text style={styles.callBtnIcon}>📞</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.tripInfo}>
          <View style={styles.tripRow}>
            <View style={styles.dotGreen} />
            <Text style={styles.tripAddress} numberOfLines={1}>{ride.pickupAddress}</Text>
          </View>
          <View style={styles.tripDivider} />
          <View style={styles.tripRow}>
            <View style={styles.dotRed} />
            <Text style={styles.tripAddress} numberOfLines={1}>{ride.dropoffAddress}</Text>
          </View>
        </View>

        <View style={styles.fareRow}>
          <Text style={styles.fareLabel}>Fare</Text>
          <Text style={styles.fareAmount}>{formatCurrency(ride.fare)}</Text>
        </View>

        {['searching', 'matched'].includes(ride.status) && (
          <TouchableOpacity
            style={[styles.cancelBtn, cancelling && styles.cancelBtnDisabled]}
            onPress={handleCancel}
            disabled={cancelling}
          >
            {cancelling
              ? <ActivityIndicator color={Colors.error} size="small" />
              : <Text style={styles.cancelText}>Cancel Ride</Text>
            }
          </TouchableOpacity>
        )}

        {ride.status === 'completed' && (
          <TouchableOpacity style={styles.doneBtn} onPress={() => router.replace('/(tabs)')}>
            <Text style={styles.doneBtnText}>Back to Home</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  mapPlaceholder: {
    flex: 1, backgroundColor: '#1A1A2E', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  mapIcon: { fontSize: 48 },
  mapText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  mapCoords: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  sheet: {
    backgroundColor: Colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: Spacing.lg, gap: Spacing.md, paddingBottom: 40,
  },
  statusBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusText: { ...Fonts.bold, fontSize: 18, color: Colors.white },
  searchingSection: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchingText: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  stepsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  step: { alignItems: 'center', gap: 4, flex: 1 },
  stepDot: {
    width: 20, height: 20, borderRadius: 10,
    backgroundColor: Colors.border, alignItems: 'center', justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: Colors.primary },
  stepDotDone: { backgroundColor: Colors.success },
  stepCheck: { fontSize: 10, color: Colors.white },
  stepLabel: { ...Fonts.regular, fontSize: 9, color: Colors.textMuted, textAlign: 'center' },
  stepLabelActive: { color: Colors.white },
  driverCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.background, borderRadius: BorderRadius.md, padding: Spacing.md,
  },
  driverAvatar: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: Colors.primary + '22', alignItems: 'center', justifyContent: 'center',
  },
  driverAvatarText: { fontSize: 22 },
  driverInfo: { flex: 1, gap: 2 },
  driverName: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  driverPlate: { ...Fonts.medium, fontSize: 12, color: Colors.textSecondary },
  driverRating: { ...Fonts.regular, fontSize: 12, color: Colors.gold },
  callBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: Colors.success + '22', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: Colors.success + '44',
  },
  callBtnIcon: { fontSize: 20 },
  tripInfo: {
    backgroundColor: Colors.background, borderRadius: BorderRadius.md,
    padding: Spacing.md, gap: 4,
  },
  tripRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dotGreen: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.success },
  dotRed: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  tripDivider: { height: 1, backgroundColor: Colors.border, marginLeft: 18 },
  tripAddress: { ...Fonts.medium, fontSize: 13, color: Colors.white, flex: 1 },
  fareRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  fareLabel: { ...Fonts.semibold, fontSize: 14, color: Colors.textSecondary },
  fareAmount: { ...Fonts.extrabold, fontSize: 22, color: Colors.primary },
  cancelBtn: {
    borderWidth: 1.5, borderColor: Colors.error, borderRadius: BorderRadius.xl,
    paddingVertical: 14, alignItems: 'center',
  },
  cancelBtnDisabled: { opacity: 0.5 },
  cancelText: { ...Fonts.bold, fontSize: 15, color: Colors.error },
  doneBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 16, alignItems: 'center',
  },
  doneBtnText: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  errorText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary, marginBottom: 20 },
  backBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.lg,
    paddingHorizontal: 24, paddingVertical: 12,
  },
  backBtnText: { ...Fonts.bold, color: Colors.white },
});
