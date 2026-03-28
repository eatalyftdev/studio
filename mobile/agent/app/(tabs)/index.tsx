import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Switch, Modal, Alert, Dimensions, RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { doc, updateDoc, serverTimestamp, collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore, useAgentStore } from '../../../shared/store';
import { useSocket, useLocationTracking } from '../../../shared/hooks';
import { foodApi, parcelApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate } from '../../../shared/utils';
import { FoodOrder, Parcel } from '../../../shared/types';
import { useRouter } from 'expo-router';

const { height } = Dimensions.get('window');

export default function AgentDashboard() {
  const { user } = useAuthStore();
  const { isOnline, setOnline, activeDelivery, setActiveDelivery, todayCount, todayEarnings, setPendingCount } = useAgentStore();
  const router = useRouter();

  const [incomingRequest, setIncomingRequest] = useState<{ type: 'food' | 'parcel'; data: FoodOrder | Parcel } | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { on } = useSocket(user?.uid || null, 'agent');
  const { startTracking, stopTracking } = useLocationTracking(user?.uid || null, 'agent');

  const loadActiveDelivery = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const [foodSnap, parcelSnap] = await Promise.all([
        getDocs(query(
          collection(db, 'food_orders'),
          where('agentId', '==', user.uid),
          where('status', 'in', ['out_for_delivery']),
          orderBy('createdAt', 'desc'),
          limit(1)
        )),
        getDocs(query(
          collection(db, 'parcels'),
          where('agentId', '==', user.uid),
          where('status', 'in', ['assigned', 'picked_up']),
          orderBy('createdAt', 'desc'),
          limit(1)
        )),
      ]);
      if (!foodSnap.empty) {
        setActiveDelivery({ type: 'food', data: { id: foodSnap.docs[0].id, ...foodSnap.docs[0].data() } as FoodOrder });
      } else if (!parcelSnap.empty) {
        setActiveDelivery({ type: 'parcel', data: { id: parcelSnap.docs[0].id, ...parcelSnap.docs[0].data() } as Parcel });
      } else {
        setActiveDelivery(null);
      }
      const pendingSnap = await getDocs(query(
        collection(db, 'food_orders'),
        where('agentId', '==', user.uid),
        where('status', 'in', ['out_for_delivery'])
      ));
      const pendingParcelSnap = await getDocs(query(
        collection(db, 'parcels'),
        where('agentId', '==', user.uid),
        where('status', 'in', ['assigned', 'picked_up'])
      ));
      setPendingCount(pendingSnap.size + pendingParcelSnap.size);
    } catch (e) {
      console.warn('[Agent] load active delivery error:', e);
    }
  }, [user?.uid]);

  const toggleOnline = useCallback(async (value: boolean) => {
    if (!user?.uid) return;
    setOnline(value);
    await updateDoc(doc(db, 'users', user.uid), {
      isOnline: value,
      lastSeen: serverTimestamp(),
    });
    if (value) startTracking();
    else stopTracking();
  }, [user?.uid]);

  useEffect(() => {
    loadActiveDelivery();

    const unsubFood = on('delivery_assigned', (order: FoodOrder) => {
      if (isOnline && !activeDelivery) {
        setIncomingRequest({ type: 'food', data: order });
        setShowModal(true);
      }
    });
    const unsubParcel = on('parcel_assigned', (parcel: Parcel) => {
      if (isOnline && !activeDelivery) {
        setIncomingRequest({ type: 'parcel', data: parcel });
        setShowModal(true);
      }
    });
    return () => {
      unsubFood();
      unsubParcel();
    };
  }, [isOnline, activeDelivery]);

  const handleAccept = async () => {
    if (!incomingRequest) return;
    setAccepting(true);
    try {
      if (incomingRequest.type === 'food') {
        const order = incomingRequest.data as FoodOrder;
        await updateDoc(doc(db, 'food_orders', order.id), { status: 'out_for_delivery', agentId: user?.uid });
        setActiveDelivery({ type: 'food', data: { ...order, status: 'out_for_delivery' } });
        setShowModal(false);
        router.push(`/order/${order.id}` as any);
      } else {
        const parcel = incomingRequest.data as Parcel;
        await updateDoc(doc(db, 'parcels', parcel.id), { status: 'assigned', agentId: user?.uid });
        setActiveDelivery({ type: 'parcel', data: { ...parcel, status: 'assigned' } });
        setShowModal(false);
        router.push(`/parcel/${parcel.id}` as any);
      }
      setIncomingRequest(null);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not accept delivery.');
    } finally {
      setAccepting(false);
    }
  };

  const handleDecline = () => {
    setIncomingRequest(null);
    setShowModal(false);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadActiveDelivery();
    setRefreshing(false);
  };

  const getActiveIcon = () => activeDelivery?.type === 'food' ? '🍔' : '📦';
  const getActiveTitle = () => activeDelivery?.type === 'food'
    ? `Order #${activeDelivery.data.id.substring(0, 6).toUpperCase()}`
    : `Parcel #${activeDelivery.data.id.substring(0, 6).toUpperCase()}`;
  const getActiveAddress = () => activeDelivery?.type === 'food'
    ? (activeDelivery.data as FoodOrder).deliveryAddress
    : (activeDelivery.data as Parcel).dropoffAddress;
  const getActiveRoute = () => activeDelivery?.type === 'food'
    ? `/order/${activeDelivery.data.id}`
    : `/parcel/${activeDelivery.data.id}`;

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F']} style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Hello, Courier</Text>
            <Text style={styles.name}>{user?.displayName || 'Agent'}</Text>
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

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        <View style={styles.statsRow}>
          {[
            { icon: '📦', label: "Today's Deliveries", value: String(todayCount) },
            { icon: '💰', label: "Today's Earnings", value: formatCurrency(todayEarnings) },
          ].map((s) => (
            <View key={s.label} style={styles.statCard}>
              <Text style={styles.statIcon}>{s.icon}</Text>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {activeDelivery ? (
          <TouchableOpacity
            style={styles.activeCard}
            onPress={() => router.push(getActiveRoute() as any)}
            activeOpacity={0.9}
          >
            <LinearGradient colors={[Colors.primary + 'CC', Colors.primaryDark]} style={styles.activeCardGradient}>
              <View style={styles.activeCardTop}>
                <Text style={styles.activeCardIcon}>{getActiveIcon()}</Text>
                <View style={styles.activeCardInfo}>
                  <Text style={styles.activeCardLabel}>ACTIVE DELIVERY</Text>
                  <Text style={styles.activeCardTitle}>{getActiveTitle()}</Text>
                </View>
                <Text style={styles.activeCardChevron}>›</Text>
              </View>
              <Text style={styles.activeCardAddr} numberOfLines={1}>
                📍 {getActiveAddress()}
              </Text>
              <View style={styles.activeCardAction}>
                <Text style={styles.activeCardActionText}>Tap to continue delivery →</Text>
              </View>
            </LinearGradient>
          </TouchableOpacity>
        ) : (
          <View style={styles.waitingCard}>
            <View style={[styles.waitingIndicator, { backgroundColor: isOnline ? Colors.success : Colors.border }]} />
            <View style={styles.waitingInfo}>
              <Text style={styles.waitingTitle}>
                {isOnline ? 'Waiting for deliveries...' : 'You are offline'}
              </Text>
              <Text style={styles.waitingSubtitle}>
                {isOnline
                  ? 'New assignments will appear here and send you an alert'
                  : 'Toggle the switch above to go online and start receiving delivery requests'
                }
              </Text>
            </View>
          </View>
        )}

        <View style={styles.quickActions}>
          <Text style={styles.sectionTitle}>Quick Links</Text>
          <View style={styles.actionsGrid}>
            {[
              { icon: '📦', label: 'My Deliveries', route: '/(tabs)/deliveries' },
              { icon: '📋', label: 'History', route: '/(tabs)/history' },
              { icon: '🔔', label: 'Notifications', route: '/notifications' },
              { icon: '👤', label: 'My Profile', route: '/(tabs)/profile' },
            ].map((a) => (
              <TouchableOpacity
                key={a.label}
                style={styles.actionCard}
                onPress={() => router.push(a.route as any)}
                activeOpacity={0.8}
              >
                <Text style={styles.actionIcon}>{a.icon}</Text>
                <Text style={styles.actionLabel}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      <Modal visible={showModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.requestSheet}>
            <View style={styles.requestHeader}>
              <Text style={styles.requestTitle}>
                🔔 New {incomingRequest?.type === 'food' ? 'Food Order' : 'Parcel'} Delivery!
              </Text>
            </View>

            {incomingRequest && (
              <>
                <View style={styles.requestDetails}>
                  <Text style={styles.requestIcon}>
                    {incomingRequest.type === 'food' ? '🍔' : '📦'}
                  </Text>
                  <View style={styles.requestInfo}>
                    {incomingRequest.type === 'food' ? (
                      <>
                        <Text style={styles.requestId}>
                          Order #{incomingRequest.data.id.substring(0, 6).toUpperCase()}
                        </Text>
                        <Text style={styles.requestAddr} numberOfLines={1}>
                          📍 {(incomingRequest.data as FoodOrder).deliveryAddress}
                        </Text>
                        <Text style={styles.requestEarning}>
                          {formatCurrency((incomingRequest.data as FoodOrder).deliveryFee)} delivery fee
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.requestId}>
                          Parcel #{incomingRequest.data.id.substring(0, 6).toUpperCase()}
                        </Text>
                        <Text style={styles.requestAddr} numberOfLines={1}>
                          📍 {(incomingRequest.data as Parcel).dropoffAddress}
                        </Text>
                        <Text style={styles.requestEarning}>
                          {formatCurrency((incomingRequest.data as Parcel).fee)} delivery fee
                        </Text>
                      </>
                    )}
                  </View>
                </View>

                <View style={styles.requestActions}>
                  <TouchableOpacity
                    style={styles.declineBtn}
                    onPress={handleDecline}
                    disabled={accepting}
                  >
                    <Text style={styles.declineText}>✕ Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.acceptBtn, accepting && { opacity: 0.6 }]}
                    onPress={handleAccept}
                    disabled={accepting}
                  >
                    <Text style={styles.acceptText}>✓ Accept</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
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
  name: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  onlineToggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  onlineLabel: { ...Fonts.semibold, fontSize: 13 },
  statsRow: { flexDirection: 'row', gap: 10, padding: Spacing.md },
  statCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  statIcon: { fontSize: 22 },
  statValue: { ...Fonts.extrabold, fontSize: 20, color: Colors.white },
  statLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
  activeCard: { marginHorizontal: Spacing.lg, borderRadius: BorderRadius.xl, overflow: 'hidden', marginBottom: Spacing.md },
  activeCardGradient: { padding: Spacing.lg, gap: 10 },
  activeCardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  activeCardIcon: { fontSize: 32 },
  activeCardInfo: { flex: 1 },
  activeCardLabel: { ...Fonts.bold, fontSize: 10, color: 'rgba(255,255,255,0.7)', letterSpacing: 1.5 },
  activeCardTitle: { ...Fonts.extrabold, fontSize: 18, color: Colors.white },
  activeCardChevron: { ...Fonts.bold, fontSize: 28, color: 'rgba(255,255,255,0.7)' },
  activeCardAddr: { ...Fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  activeCardAction: {
    backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: BorderRadius.md,
    paddingVertical: 8, alignItems: 'center',
  },
  activeCardActionText: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
  waitingCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: Spacing.lg, backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg, padding: Spacing.md,
    borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md,
  },
  waitingIndicator: { width: 12, height: 12, borderRadius: 6 },
  waitingInfo: { flex: 1, gap: 4 },
  waitingTitle: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  waitingSubtitle: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary, lineHeight: 18 },
  quickActions: { paddingHorizontal: Spacing.lg },
  sectionTitle: { ...Fonts.bold, fontSize: 17, color: Colors.white, marginBottom: 10 },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionCard: {
    width: '47%', backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  actionIcon: { fontSize: 28 },
  actionLabel: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  requestSheet: {
    backgroundColor: Colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: Spacing.lg, gap: Spacing.md, paddingBottom: 40,
  },
  requestHeader: { alignItems: 'center' },
  requestTitle: { ...Fonts.extrabold, fontSize: 20, color: Colors.white },
  requestDetails: {
    flexDirection: 'row', gap: 14, alignItems: 'center',
    backgroundColor: Colors.background, borderRadius: BorderRadius.lg, padding: Spacing.md,
  },
  requestIcon: { fontSize: 40 },
  requestInfo: { flex: 1, gap: 4 },
  requestId: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  requestAddr: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  requestEarning: { ...Fonts.semibold, fontSize: 14, color: Colors.success },
  requestActions: { flexDirection: 'row', gap: 12 },
  declineBtn: {
    flex: 1, borderWidth: 1.5, borderColor: Colors.error,
    borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  declineText: { ...Fonts.bold, fontSize: 15, color: Colors.error },
  acceptBtn: {
    flex: 2, backgroundColor: Colors.success,
    borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  acceptText: { ...Fonts.bold, fontSize: 15, color: Colors.white },
});
