import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { useSocket } from '../../../shared/hooks';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { useRouter } from 'expo-router';

interface LiveStats {
  totalUsers: number;
  activeDrivers: number;
  pendingRides: number;
  pendingOrders: number;
  pendingParcels: number;
  pendingApprovals: number;
  todayRevenue: number;
}

export default function AgentDashboard() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [stats, setStats] = useState<LiveStats>({
    totalUsers: 0, activeDrivers: 0, pendingRides: 0,
    pendingOrders: 0, pendingParcels: 0, pendingApprovals: 0, todayRevenue: 0,
  });
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const { on } = useSocket(user?.uid || null, 'agent');

  const loadStats = async () => {
    try {
      const [usersSnap, driversSnap, ridesSnap, ordersSnap, parcelsSnap, approvalsSnap] =
        await Promise.all([
          getDocs(collection(db, 'users')),
          getDocs(query(collection(db, 'users'), where('role', '==', 'driver'), where('isOnline', '==', true))),
          getDocs(query(collection(db, 'rides'), where('status', '==', 'pending'))),
          getDocs(query(collection(db, 'food_orders'), where('status', 'in', ['pending', 'preparing']))),
          getDocs(query(collection(db, 'parcels'), where('status', '==', 'pending'))),
          getDocs(query(collection(db, 'users'), where('status', '==', 'pending_approval'))),
        ]);

      setStats({
        totalUsers: usersSnap.size,
        activeDrivers: driversSnap.size,
        pendingRides: ridesSnap.size,
        pendingOrders: ordersSnap.size,
        pendingParcels: parcelsSnap.size,
        pendingApprovals: approvalsSnap.size,
        todayRevenue: 0,
      });

      const ridesArr = ridesSnap.docs.slice(0, 5).map((d) => ({
        id: d.id, type: 'ride', ...d.data(),
      }));
      const ordersArr = ordersSnap.docs.slice(0, 5).map((d) => ({
        id: d.id, type: 'order', ...d.data(),
      }));
      setRecentActivity([...ridesArr, ...ordersArr].slice(0, 8));
    } catch (e) {
      console.warn('[Agent] Failed to load stats:', e);
    }
  };

  useEffect(() => {
    loadStats();
    const unsub = on('agent_alert', (data: any) => {
      loadStats();
    });
    return unsub;
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  };

  const statCards = [
    { icon: '👥', label: 'Total Users', value: String(stats.totalUsers), color: Colors.info },
    { icon: '🚗', label: 'Active Drivers', value: String(stats.activeDrivers), color: Colors.success },
    { icon: '🛺', label: 'Pending Rides', value: String(stats.pendingRides), color: Colors.warning },
    { icon: '🍔', label: 'Active Orders', value: String(stats.pendingOrders), color: Colors.primary },
    { icon: '📦', label: 'Pending Parcels', value: String(stats.pendingParcels), color: Colors.gold },
    { icon: '⏳', label: 'Awaiting Approval', value: String(stats.pendingApprovals), color: Colors.error },
  ];

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F']} style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Operations Dashboard</Text>
            <Text style={styles.agentName}>{user?.displayName || 'Agent'}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/notifications')} style={styles.notifBtn}>
            <Text style={styles.notifIcon}>🔔</Text>
          </TouchableOpacity>
        </View>
        {stats.pendingApprovals > 0 && (
          <TouchableOpacity style={styles.alertBanner} onPress={() => router.push('/(tabs)/approvals')}>
            <Text style={styles.alertText}>
              ⚠️  {stats.pendingApprovals} registration{stats.pendingApprovals > 1 ? 's' : ''} awaiting approval
            </Text>
          </TouchableOpacity>
        )}
      </LinearGradient>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        <View style={styles.statsGrid}>
          {statCards.map((s) => (
            <View key={s.label} style={styles.statCard}>
              <Text style={styles.statIcon}>{s.icon}</Text>
              <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            {[
              { icon: '👥', label: 'Manage Users', route: '/(tabs)/users' },
              { icon: '✅', label: 'Approvals', route: '/(tabs)/approvals' },
              { icon: '🗺️', label: 'Live Ops', route: '/(tabs)/operations' },
              { icon: '⚖️', label: 'Disputes', route: '/(tabs)/users' },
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

        {recentActivity.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Activity</Text>
            {recentActivity.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.activityCard}
                onPress={() => router.push(`/${item.type === 'ride' ? 'ride' : 'order'}/${item.id}` as any)}
                activeOpacity={0.85}
              >
                <Text style={styles.activityIcon}>{item.type === 'ride' ? '🚗' : '🍔'}</Text>
                <View style={styles.activityInfo}>
                  <Text style={styles.activityTitle}>
                    {item.type === 'ride' ? 'Ride' : 'Order'} #{item.id.substring(0, 6).toUpperCase()}
                  </Text>
                  <Text style={styles.activitySub} numberOfLines={1}>
                    {item.type === 'ride' ? item.pickupAddress : item.deliveryAddress}
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) + '22' }]}>
                  <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
                    {getStatusLabel(item.status)}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: Spacing.sm },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  agentName: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  notifBtn: { padding: 8 },
  notifIcon: { fontSize: 22 },
  alertBanner: {
    backgroundColor: Colors.warning + '22', borderWidth: 1, borderColor: Colors.warning + '55',
    borderRadius: BorderRadius.md, paddingHorizontal: 12, paddingVertical: 8,
  },
  alertText: { ...Fonts.semibold, fontSize: 13, color: Colors.warning },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: Spacing.md, gap: 10 },
  statCard: {
    width: '30%', flex: 1, minWidth: '30%', backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg, padding: 12, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  statIcon: { fontSize: 20 },
  statValue: { ...Fonts.extrabold, fontSize: 20 },
  statLabel: { ...Fonts.regular, fontSize: 10, color: Colors.textMuted, textAlign: 'center' },
  section: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  sectionTitle: { ...Fonts.bold, fontSize: 17, color: Colors.white, marginBottom: 10 },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionCard: {
    width: '47%', backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  actionIcon: { fontSize: 28 },
  actionLabel: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
  activityCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  activityIcon: { fontSize: 22 },
  activityInfo: { flex: 1, gap: 2 },
  activityTitle: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  activitySub: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 10, paddingVertical: 3 },
  statusText: { ...Fonts.semibold, fontSize: 11 },
});
