import { useEffect, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Alert, Modal, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../../../shared/firebase';
import { useAuthStore, useDriverStore } from '../../../shared/store';
import { useSocket, useLocationTracking } from '../../../shared/hooks';
import { startBackgroundLocation, stopBackgroundLocation, storeAuthToken } from '../../../shared/backgroundLocation';
import { rideApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency } from '../../../shared/utils';
import { Ride } from '../../../shared/types';
import { useRouter } from 'expo-router';

const REQUEST_TIMEOUT_SEC = 30;

export default function DriverDashboard() {
  const { user } = useAuthStore();
  const { isOnline, setOnline, activeRideRequest, setRideRequest, currentLocation } = useDriverStore();
  const router = useRouter();

  const [todayEarnings, setTodayEarnings] = useState(0);
  const [todayTrips, setTodayTrips] = useState(0);
  const [rideRequestModal, setRideRequestModal] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [countdown, setCountdown] = useState(REQUEST_TIMEOUT_SEC);

  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const { emit, on } = useSocket(user?.uid || null, 'driver');
  const { startTracking, stopTracking } = useLocationTracking(user?.uid || null, 'driver');

  const startPulse = useCallback(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.04, duration: 500, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    ).start();
  }, [pulseAnim]);

  const stopPulse = useCallback(() => {
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
  }, [pulseAnim]);

  const dismissRideRequest = useCallback((reason: 'declined' | 'timeout') => {
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = null;
    stopPulse();

    if (activeRideRequest) {
      emit('job:rejected', {
        jobId: activeRideRequest.id,
        type: 'ride',
        driverId: user?.uid,
        reason,
      });
    }

    setRideRequest(null);
    setRideRequestModal(false);
    setCountdown(REQUEST_TIMEOUT_SEC);
  }, [activeRideRequest, emit, user?.uid, stopPulse]);

  useEffect(() => {
    if (rideRequestModal) {
      setCountdown(REQUEST_TIMEOUT_SEC);
      startPulse();
      countdownRef.current = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            dismissRideRequest('timeout');
            return REQUEST_TIMEOUT_SEC;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [rideRequestModal]);

  const toggleOnline = useCallback(async (value: boolean) => {
    if (!user?.uid) return;
    setOnline(value);
    await updateDoc(doc(db, 'drivers', user.uid), {
      isOnline: value,
      lastSeen: serverTimestamp(),
    });
    if (value) {
      startTracking();
      // Get Firebase ID token for authenticated HTTP POSTs in the background task
      const accessToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      if (accessToken) await storeAuthToken(accessToken);
      const ok = await startBackgroundLocation({
        userId: user.uid,
        role: 'driver',
        accessToken,
        distanceInterval: 10,
        timeInterval: 5_000,
      });
      if (!ok) {
        Alert.alert(
          'Background location limited',
          'You will receive jobs while the app is open. For full background tracking, go to Settings → EataLyft → Location → "Always".',
          [{ text: 'OK' }],
        );
      }
      emit('agent_online', { agentId: user.uid });
    } else {
      stopTracking();
      await stopBackgroundLocation();
      emit('agent_offline', { agentId: user.uid });
    }
  }, [user?.uid, setOnline, startTracking, stopTracking, emit]);

  useEffect(() => {
    const unsub = on('ride_request', (ride: Ride) => {
      if (isOnline && !rideRequestModal) {
        setRideRequest(ride);
        setRideRequestModal(true);
      }
    });
    return unsub;
  }, [on, isOnline, rideRequestModal, setRideRequest]);

  const handleAccept = async () => {
    if (!activeRideRequest) return;
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = null;
    stopPulse();
    setAccepting(true);
    try {
      await rideApi.accept(activeRideRequest.id);
      emit('job:accepted', {
        jobId: activeRideRequest.id,
        type: 'ride',
        driverId: user?.uid,
        userId: activeRideRequest.userId,
      });
      setRideRequestModal(false);
      setCountdown(REQUEST_TIMEOUT_SEC);
      router.push(`/ride/${activeRideRequest.id}`);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not accept ride.');
    } finally {
      setAccepting(false);
    }
  };

  const handleReject = () => {
    dismissRideRequest('declined');
  };

  const countdownPct = countdown / REQUEST_TIMEOUT_SEC;
  const countdownColor = countdown > 10 ? Colors.success : countdown > 5 ? Colors.warning : Colors.error;

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F']} style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Hello, Driver</Text>
            <Text style={styles.driverName}>{user?.displayName || 'Partner'}</Text>
          </View>
          <View style={styles.onlineToggle}>
            <Text style={[styles.onlineLabel, { color: isOnline ? Colors.success : Colors.textMuted }]}>
              {isOnline ? '● Online' : '● Offline'}
            </Text>
            <Switch
              value={isOnline}
              onValueChange={toggleOnline}
              trackColor={{ false: Colors.border, true: Colors.success + '88' }}
              thumbColor={isOnline ? Colors.success : Colors.textMuted}
            />
          </View>
        </View>
      </LinearGradient>

      <View style={styles.mapPlaceholder}>
        <Text style={styles.mapIcon}>🗺️</Text>
        <Text style={styles.mapText}>Live Map</Text>
        {currentLocation && (
          <View style={styles.coordsBadge}>
            <Text style={styles.coordsText}>
              📍 {currentLocation.lat.toFixed(4)}, {currentLocation.lng.toFixed(4)}
            </Text>
          </View>
        )}
        {!isOnline && (
          <View style={styles.offlineOverlay}>
            <Text style={styles.offlineText}>Go online to receive ride requests</Text>
          </View>
        )}
      </View>

      <View style={styles.statsBar}>
        {[
          { label: "Today's Earnings", value: formatCurrency(todayEarnings), icon: '💰' },
          { label: "Today's Trips", value: String(todayTrips), icon: '🚗' },
          { label: 'Rating', value: '4.8 ⭐', icon: '⭐' },
        ].map((stat) => (
          <View key={stat.label} style={styles.statCard}>
            <Text style={styles.statIcon}>{stat.icon}</Text>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.statusCard}>
        <View style={[styles.statusIndicator, { backgroundColor: isOnline ? Colors.success : Colors.border }]} />
        <View style={styles.statusInfo}>
          <Text style={styles.statusTitle}>{isOnline ? 'You are online' : 'You are offline'}</Text>
          <Text style={styles.statusSubtitle}>
            {isOnline
              ? 'Waiting for ride requests within your area...'
              : 'Toggle the switch to start receiving rides'
            }
          </Text>
        </View>
      </View>

      <Modal visible={rideRequestModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <Animated.View style={[styles.rideRequestSheet, { transform: [{ scale: pulseAnim }] }]}>
            <View style={styles.rideRequestHeader}>
              <Text style={styles.newRideTitle}>🔔 New Ride Request!</Text>
              <View style={styles.countdownWrap}>
                <View style={[styles.countdownBarBg]}>
                  <View style={[styles.countdownBarFill, { width: `${countdownPct * 100}%` as any, backgroundColor: countdownColor }]} />
                </View>
                <Text style={[styles.timerText, { color: countdownColor }]}>
                  Auto-decline in {countdown}s
                </Text>
              </View>
            </View>

            {activeRideRequest && (
              <>
                <View style={styles.rideLocations}>
                  <View style={styles.rideLocationRow}>
                    <View style={styles.dotGreen} />
                    <Text style={styles.rideAddress} numberOfLines={1}>{activeRideRequest.pickupAddress}</Text>
                  </View>
                  <View style={styles.rideLocationDivider} />
                  <View style={styles.rideLocationRow}>
                    <View style={styles.dotRed} />
                    <Text style={styles.rideAddress} numberOfLines={1}>{activeRideRequest.dropoffAddress}</Text>
                  </View>
                </View>

                {activeRideRequest._distanceKm !== undefined && (
                  <View style={styles.distanceBadge}>
                    <Text style={styles.distanceText}>📍 {activeRideRequest._distanceKm} km from you</Text>
                  </View>
                )}

                <View style={styles.rideDetails}>
                  <View style={styles.rideDetailItem}>
                    <Text style={styles.rideDetailLabel}>Service</Text>
                    <Text style={styles.rideDetailValue}>{activeRideRequest.serviceClass}</Text>
                  </View>
                  <View style={styles.rideDetailItem}>
                    <Text style={styles.rideDetailLabel}>Fare</Text>
                    <Text style={[styles.rideDetailValue, { color: Colors.success }]}>
                      {formatCurrency(activeRideRequest.fare)}
                    </Text>
                  </View>
                  <View style={styles.rideDetailItem}>
                    <Text style={styles.rideDetailLabel}>Payment</Text>
                    <Text style={styles.rideDetailValue}>{activeRideRequest.paymentMethod}</Text>
                  </View>
                </View>

                <View style={styles.rideActions}>
                  <TouchableOpacity
                    style={styles.rejectBtn}
                    onPress={handleReject}
                    disabled={accepting}
                  >
                    <Text style={styles.rejectText}>✕ Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.acceptBtn, accepting && styles.btnDisabled]}
                    onPress={handleAccept}
                    disabled={accepting}
                  >
                    <Text style={styles.acceptText}>✓ Accept</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  driverName: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  onlineToggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  onlineLabel: { ...Fonts.semibold, fontSize: 13 },
  mapPlaceholder: {
    flex: 1, backgroundColor: '#0D1B2A', alignItems: 'center', justifyContent: 'center',
    position: 'relative',
  },
  mapIcon: { fontSize: 56 },
  mapText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  coordsBadge: {
    position: 'absolute', bottom: 16, left: 16, right: 16,
    backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: BorderRadius.md, padding: 8,
    alignItems: 'center',
  },
  coordsText: { ...Fonts.regular, fontSize: 11, color: Colors.textSecondary },
  offlineOverlay: {
    position: 'absolute', bottom: 20, left: 20, right: 20,
    backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: BorderRadius.lg, padding: Spacing.md,
    alignItems: 'center',
  },
  offlineText: { ...Fonts.medium, fontSize: 13, color: Colors.white },
  statsBar: {
    flexDirection: 'row', backgroundColor: Colors.surface,
    borderTopWidth: 1, borderTopColor: Colors.border, paddingVertical: Spacing.md,
  },
  statCard: { flex: 1, alignItems: 'center', gap: 4 },
  statIcon: { fontSize: 18 },
  statValue: { ...Fonts.extrabold, fontSize: 14, color: Colors.white },
  statLabel: { ...Fonts.regular, fontSize: 10, color: Colors.textMuted },
  statusCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    margin: Spacing.lg, backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md, padding: Spacing.md,
    borderWidth: 1, borderColor: Colors.border,
  },
  statusIndicator: { width: 12, height: 12, borderRadius: 6 },
  statusInfo: { flex: 1, gap: 2 },
  statusTitle: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  statusSubtitle: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  rideRequestSheet: {
    backgroundColor: Colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: Spacing.lg, gap: Spacing.md, paddingBottom: 40,
  },
  rideRequestHeader: { gap: 10 },
  newRideTitle: { ...Fonts.extrabold, fontSize: 20, color: Colors.white, textAlign: 'center' },
  countdownWrap: { gap: 4 },
  countdownBarBg: {
    height: 4, backgroundColor: Colors.border, borderRadius: 2, overflow: 'hidden',
  },
  countdownBarFill: { height: '100%', borderRadius: 2 },
  timerText: { ...Fonts.semibold, fontSize: 12, textAlign: 'center' },
  rideLocations: {
    backgroundColor: Colors.background, borderRadius: BorderRadius.md, padding: Spacing.md, gap: 4,
  },
  rideLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dotGreen: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.success },
  dotRed: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  rideLocationDivider: { height: 1, backgroundColor: Colors.border, marginLeft: 18 },
  rideAddress: { ...Fonts.medium, fontSize: 13, color: Colors.white, flex: 1 },
  distanceBadge: {
    backgroundColor: Colors.primary + '20', borderRadius: BorderRadius.md,
    paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start',
  },
  distanceText: { ...Fonts.semibold, fontSize: 12, color: Colors.primary },
  rideDetails: { flexDirection: 'row', justifyContent: 'space-between' },
  rideDetailItem: { alignItems: 'center', gap: 4 },
  rideDetailLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  rideDetailValue: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  rideActions: { flexDirection: 'row', gap: 12 },
  rejectBtn: {
    flex: 1, borderWidth: 1.5, borderColor: Colors.error,
    borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  rejectText: { ...Fonts.bold, fontSize: 15, color: Colors.error },
  acceptBtn: {
    flex: 2, backgroundColor: Colors.success,
    borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  acceptText: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  btnDisabled: { opacity: 0.6 },
});
