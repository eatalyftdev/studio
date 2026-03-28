import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRealtimeDoc, useLocationTracking } from '../../../shared/hooks';
import { rideApi } from '../../../shared/api';
import { useAuthStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { Ride } from '../../../shared/types';

type DriverAction = {
  label: string;
  action: () => void;
  color: string;
  show: boolean;
};

export default function ActiveRideScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const { data: ride, loading } = useRealtimeDoc<Ride>('rides', id);
  const [busy, setBusy] = useState(false);
  const { startTracking, stopTracking } = useLocationTracking(user?.uid || null, 'driver', id);

  useEffect(() => {
    startTracking();
    return () => stopTracking();
  }, []);

  const performAction = async (apiCall: () => Promise<any>, successMsg?: string) => {
    setBusy(true);
    try {
      await apiCall();
      if (successMsg) Alert.alert('Success', successMsg);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Action failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const actions: DriverAction[] = [
    {
      label: '🏁 I\'ve Arrived',
      action: () => performAction(() => rideApi.arrived(id), 'Arrival confirmed. Wait for the passenger.'),
      color: Colors.info,
      show: ride?.status === 'matched',
    },
    {
      label: '🚀 Start Ride',
      action: () => performAction(() => rideApi.start(id), 'Ride started! Safe driving.'),
      color: Colors.success,
      show: ride?.status === 'driver_arrived',
    },
    {
      label: '✅ Complete Ride',
      action: () => performAction(() => rideApi.complete(id), 'Ride completed. Earnings credited!').then(() => router.replace('/(tabs)')),
      color: Colors.primary,
      show: ride?.status === 'in_progress',
    },
  ];

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  if (!ride) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={styles.errorText}>Ride not found</Text>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.replace('/(tabs)')}>
        <Text style={styles.backBtnText}>Go to Dashboard</Text>
      </TouchableOpacity>
    </View>
  );

  const activeAction = actions.find((a) => a.show);

  return (
    <View style={styles.container}>
      <View style={styles.mapArea}>
        <Text style={styles.mapEmoji}>🗺️</Text>
        <Text style={styles.mapLabel}>Live Navigation</Text>
        <TouchableOpacity
          style={styles.navBtn}
          onPress={() => Linking.openURL(`https://maps.google.com/?q=${ride.dropoffCoords.lat},${ride.dropoffCoords.lng}`)}
        >
          <Text style={styles.navBtnText}>Open Google Maps</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.sheet}>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: getStatusColor(ride.status) }]} />
          <Text style={styles.statusText}>{getStatusLabel(ride.status)}</Text>
        </View>

        <View style={styles.passengerCard}>
          <View style={styles.passengerAvatar}>
            <Text style={styles.passengerAvatarText}>👤</Text>
          </View>
          <View style={styles.passengerInfo}>
            <Text style={styles.passengerLabel}>Passenger</Text>
            <Text style={styles.passengerName}>{ride.userId?.substring(0, 8)}...</Text>
          </View>
          <TouchableOpacity
            style={styles.callBtn}
            onPress={() => Linking.openURL('tel:+237600000000')}
          >
            <Text style={styles.callBtnText}>📞</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tripCard}>
          <View style={styles.tripRow}>
            <View style={styles.dotGreen} />
            <Text style={styles.tripText} numberOfLines={2}>{ride.pickupAddress}</Text>
          </View>
          <View style={styles.tripDivider} />
          <View style={styles.tripRow}>
            <View style={styles.dotRed} />
            <Text style={styles.tripText} numberOfLines={2}>{ride.dropoffAddress}</Text>
          </View>
        </View>

        <View style={styles.fareRow}>
          <View>
            <Text style={styles.fareLabel}>Trip Fare</Text>
            <Text style={styles.fareAmount}>{formatCurrency(ride.fare)}</Text>
          </View>
          <View style={styles.earningBox}>
            <Text style={styles.earningLabel}>Your Earning</Text>
            <Text style={styles.earningAmount}>{formatCurrency(Math.round(ride.fare * 0.75))}</Text>
          </View>
        </View>

        {activeAction && (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: activeAction.color }, busy && styles.actionBtnDisabled]}
            onPress={activeAction.action}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.actionBtnText}>{activeAction.label}</Text>
            }
          </TouchableOpacity>
        )}

        {ride.status === 'completed' && (
          <TouchableOpacity style={styles.doneBtn} onPress={() => router.replace('/(tabs)')}>
            <Text style={styles.doneBtnText}>Back to Dashboard</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  mapArea: {
    flex: 1, backgroundColor: '#0D1B2A', alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  mapEmoji: { fontSize: 56 },
  mapLabel: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  navBtn: {
    backgroundColor: Colors.info, borderRadius: BorderRadius.lg,
    paddingHorizontal: 20, paddingVertical: 10,
  },
  navBtnText: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  sheet: {
    backgroundColor: Colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: Spacing.lg, gap: Spacing.md, paddingBottom: 40,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusText: { ...Fonts.bold, fontSize: 18, color: Colors.white },
  passengerCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.background, borderRadius: BorderRadius.md, padding: Spacing.md,
  },
  passengerAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center',
  },
  passengerAvatarText: { fontSize: 20 },
  passengerInfo: { flex: 1, gap: 2 },
  passengerLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  passengerName: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  callBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.success + '22', alignItems: 'center', justifyContent: 'center',
  },
  callBtnText: { fontSize: 18 },
  tripCard: {
    backgroundColor: Colors.background, borderRadius: BorderRadius.md, padding: Spacing.md, gap: 6,
  },
  tripRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dotGreen: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.success, marginTop: 4 },
  dotRed: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary, marginTop: 4 },
  tripDivider: { height: 1, backgroundColor: Colors.border, marginLeft: 18 },
  tripText: { ...Fonts.medium, fontSize: 13, color: Colors.white, flex: 1 },
  fareRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  fareLabel: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  fareAmount: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  earningBox: { alignItems: 'flex-end' },
  earningLabel: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  earningAmount: { ...Fonts.extrabold, fontSize: 22, color: Colors.success },
  actionBtn: {
    borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  actionBtnDisabled: { opacity: 0.7 },
  actionBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  doneBtn: {
    backgroundColor: Colors.success, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  doneBtnText: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  errorText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary, marginBottom: 20 },
  backBtn: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, paddingHorizontal: 24, paddingVertical: 12 },
  backBtnText: { ...Fonts.bold, color: Colors.white },
});
