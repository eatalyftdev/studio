import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { useSocket } from '../../../shared/hooks';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { useRouter } from 'expo-router';
import { Ride, FoodOrder, Parcel } from '../../../shared/types';

type Tab = 'rides' | 'orders' | 'parcels';

export default function OperationsScreen() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('rides');
  const [rides, setRides] = useState<Ride[]>([]);
  const [orders, setOrders] = useState<FoodOrder[]>([]);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const { on } = useSocket(user?.uid || null, 'agent');

  const loadData = async () => {
    try {
      const [ridesSnap, ordersSnap, parcelsSnap] = await Promise.all([
        getDocs(query(collection(db, 'rides'), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'food_orders'), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'parcels'), orderBy('createdAt', 'desc'), limit(30))),
      ]);
      setRides(ridesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Ride)));
      setOrders(ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() } as FoodOrder)));
      setParcels(parcelsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Parcel)));
    } catch (e) {
      console.warn('[Agent] Ops load error:', e);
    }
  };

  useEffect(() => {
    loadData();
    const unsub = on('ride_request_update', () => loadData());
    return unsub;
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const TABS: { key: Tab; label: string; icon: string; count: number }[] = [
    { key: 'rides', label: 'Rides', icon: '🚗', count: rides.length },
    { key: 'orders', label: 'Orders', icon: '🍔', count: orders.length },
    { key: 'parcels', label: 'Parcels', icon: '📦', count: parcels.length },
  ];

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F']} style={styles.header}>
        <Text style={styles.title}>Live Operations</Text>
        <Text style={styles.subtitle}>Monitor and manage all active services</Text>
      </LinearGradient>

      <View style={styles.tabRow}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, activeTab === t.key && styles.tabActive]}
            onPress={() => setActiveTab(t.key)}
          >
            <Text style={styles.tabIcon}>{t.icon}</Text>
            <Text style={[styles.tabLabel, activeTab === t.key && styles.tabLabelActive]}>{t.label}</Text>
            <View style={[styles.tabBadge, activeTab === t.key && styles.tabBadgeActive]}>
              <Text style={styles.tabBadgeText}>{t.count}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {activeTab === 'rides' && rides.map((ride) => (
          <TouchableOpacity
            key={ride.id}
            style={styles.card}
            onPress={() => router.push(`/ride/${ride.id}` as any)}
            activeOpacity={0.85}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardId}>🚗 Ride #{ride.id.substring(0, 6).toUpperCase()}</Text>
              <View style={[styles.badge, { backgroundColor: getStatusColor(ride.status) + '22' }]}>
                <Text style={[styles.badgeText, { color: getStatusColor(ride.status) }]}>
                  {getStatusLabel(ride.status)}
                </Text>
              </View>
            </View>
            <Text style={styles.cardAddr} numberOfLines={1}>📍 {ride.pickupAddress}</Text>
            <Text style={styles.cardAddr} numberOfLines={1}>🏁 {ride.dropoffAddress}</Text>
            <View style={styles.cardMeta}>
              <Text style={styles.cardMetaText}>{ride.serviceClass} · {formatCurrency(ride.fare)}</Text>
              <Text style={styles.cardMetaText}>{formatDate(ride.createdAt)}</Text>
            </View>
          </TouchableOpacity>
        ))}

        {activeTab === 'orders' && orders.map((order) => (
          <TouchableOpacity
            key={order.id}
            style={styles.card}
            onPress={() => router.push(`/order/${order.id}` as any)}
            activeOpacity={0.85}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardId}>🍔 Order #{order.id.substring(0, 6).toUpperCase()}</Text>
              <View style={[styles.badge, { backgroundColor: getStatusColor(order.status) + '22' }]}>
                <Text style={[styles.badgeText, { color: getStatusColor(order.status) }]}>
                  {getStatusLabel(order.status)}
                </Text>
              </View>
            </View>
            <Text style={styles.cardAddr} numberOfLines={1}>📍 {order.deliveryAddress}</Text>
            <View style={styles.cardMeta}>
              <Text style={styles.cardMetaText}>{order.items?.length || 0} items · {formatCurrency(order.totalAmount)}</Text>
              <Text style={styles.cardMetaText}>{formatDate(order.createdAt)}</Text>
            </View>
            {!order.agentId && order.status === 'ready' && (
              <TouchableOpacity
                style={styles.assignBtn}
                onPress={() => router.push(`/order/${order.id}` as any)}
              >
                <Text style={styles.assignBtnText}>Assign Delivery Agent →</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        ))}

        {activeTab === 'parcels' && parcels.map((parcel) => (
          <TouchableOpacity
            key={parcel.id}
            style={styles.card}
            onPress={() => router.push(`/parcel/${parcel.id}` as any)}
            activeOpacity={0.85}
          >
            <View style={styles.cardTop}>
              <Text style={styles.cardId}>📦 Parcel #{parcel.id.substring(0, 6).toUpperCase()}</Text>
              <View style={[styles.badge, { backgroundColor: getStatusColor(parcel.status) + '22' }]}>
                <Text style={[styles.badgeText, { color: getStatusColor(parcel.status) }]}>
                  {getStatusLabel(parcel.status)}
                </Text>
              </View>
            </View>
            <Text style={styles.cardAddr} numberOfLines={1}>📍 {parcel.pickupAddress}</Text>
            <Text style={styles.cardAddr} numberOfLines={1}>🏁 {parcel.dropoffAddress}</Text>
            <View style={styles.cardMeta}>
              <Text style={styles.cardMetaText}>{formatCurrency(parcel.fee)}</Text>
              <Text style={styles.cardMetaText}>{formatDate(parcel.createdAt)}</Text>
            </View>
            {!parcel.agentId && parcel.status === 'pending' && (
              <TouchableOpacity
                style={styles.assignBtn}
                onPress={() => router.push(`/parcel/${parcel.id}` as any)}
              >
                <Text style={styles.assignBtnText}>Assign Agent →</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        ))}

        {((activeTab === 'rides' && rides.length === 0) ||
          (activeTab === 'orders' && orders.length === 0) ||
          (activeTab === 'parcels' && parcels.length === 0)) && (
          <Text style={styles.emptyText}>No {activeTab} found. Pull to refresh.</Text>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 60, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  tabRow: { flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: 10, paddingVertical: 12 },
  tab: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: 10, borderWidth: 1, borderColor: Colors.border, justifyContent: 'center',
  },
  tabActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  tabIcon: { fontSize: 16 },
  tabLabel: { ...Fonts.semibold, fontSize: 12, color: Colors.textMuted },
  tabLabelActive: { color: Colors.primary },
  tabBadge: { backgroundColor: Colors.border, borderRadius: BorderRadius.full, paddingHorizontal: 6, paddingVertical: 1 },
  tabBadgeActive: { backgroundColor: Colors.primary },
  tabBadgeText: { ...Fonts.bold, fontSize: 10, color: Colors.white },
  list: { paddingHorizontal: Spacing.lg, paddingTop: 4 },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 10, gap: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardId: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  badge: { borderRadius: BorderRadius.full, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { ...Fonts.semibold, fontSize: 11 },
  cardAddr: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  cardMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  cardMetaText: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  assignBtn: {
    backgroundColor: Colors.primary + '22', borderRadius: BorderRadius.sm,
    paddingVertical: 8, alignItems: 'center', borderWidth: 1, borderColor: Colors.primary + '44',
  },
  assignBtnText: { ...Fonts.semibold, fontSize: 12, color: Colors.primary },
  emptyText: { ...Fonts.regular, color: Colors.textMuted, textAlign: 'center', marginTop: 60 },
});
