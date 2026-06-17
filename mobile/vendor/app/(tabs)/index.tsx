import { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore, useOrderStore } from '../../../shared/store';
import { useRealtimeCollection, useSocket } from '../../../shared/hooks';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { FoodOrder } from '../../../shared/types';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function VendorDashboard() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(true);
  const { setPendingOrders } = useOrderStore();

  const isShop = user?.role === 'shop';
  const collectionField = isShop ? 'shopId' : 'vendorId';
  const ordersCollection = isShop ? 'shop_orders' : 'food_orders';
  const partnerCollection = isShop ? 'shops' : 'vendors';

  const { data: recentOrders } = useRealtimeCollection<FoodOrder>(
    ordersCollection,
    [{ field: collectionField, op: '==', value: user?.uid || '' }],
    'createdAt',
    10
  );

  const { data: pendingOrders } = useRealtimeCollection<FoodOrder>(
    ordersCollection,
    [
      { field: collectionField, op: '==', value: user?.uid || '' },
      { field: 'status', op: 'in', value: ['pending', isShop ? 'confirmed' : 'preparing'] },
    ],
    'createdAt',
    20
  );

  const { on } = useSocket(user?.uid || null, isShop ? 'shop' : 'vendor');

  useEffect(() => {
    setPendingOrders(pendingOrders);
  }, [pendingOrders]);

  useEffect(() => {
    const unsub = on('order_created', (order: FoodOrder) => {
      Alert.alert('🔔 New Order!', `Order from ${order.deliveryAddress}\nTotal: ${formatCurrency(order.totalAmount)}`);
    });
    return unsub;
  }, [on]);

  const toggleOpen = async (value: boolean) => {
    setIsOpen(value);
    if (user?.uid) {
      await updateDoc(doc(db, partnerCollection, user.uid), {
        isOpen: value,
        updatedAt: serverTimestamp(),
      });
    }
  };

  const todayOrders = recentOrders.filter((o) => {
    const d = o.createdAt?.toDate ? o.createdAt.toDate() : new Date(o.createdAt);
    return d.toDateString() === new Date().toDateString();
  });
  const todayRevenue = todayOrders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.totalAmount, 0);

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F']} style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>{isShop ? 'Shop Dashboard' : 'Restaurant Dashboard'}</Text>
            <Text style={styles.storeName}>{user?.displayName || (isShop ? 'Your Shop' : 'Your Restaurant')}</Text>
          </View>
          <View style={styles.openToggle}>
            <Text style={[styles.openLabel, { color: isOpen ? Colors.success : Colors.textMuted }]}>
              {isOpen ? 'Open' : 'Closed'}
            </Text>
            <Switch
              value={isOpen}
              onValueChange={toggleOpen}
              trackColor={{ false: Colors.border, true: Colors.success + '88' }}
              thumbColor={isOpen ? Colors.success : Colors.textMuted}
            />
          </View>
        </View>
      </LinearGradient>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.statsGrid}>
          {[
            { icon: '📦', label: "Today's Orders", value: String(todayOrders.length), color: Colors.primary },
            { icon: '💰', label: "Today's Revenue", value: formatCurrency(todayRevenue), color: Colors.success },
            { icon: '⏳', label: 'Pending', value: String(pendingOrders.length), color: Colors.warning },
            { icon: '⭐', label: 'Rating', value: '4.7', color: Colors.gold },
          ].map((stat) => (
            <View key={stat.label} style={styles.statCard}>
              <Text style={styles.statIcon}>{stat.icon}</Text>
              <Text style={[styles.statValue, { color: stat.color }]}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        {pendingOrders.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>🔴 Pending Orders</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/orders')}>
                <Text style={styles.seeAll}>See all →</Text>
              </TouchableOpacity>
            </View>
            {pendingOrders.slice(0, 3).map((order) => (
              <TouchableOpacity
                key={order.id}
                style={styles.orderCard}
                onPress={() => router.push(`/order/${order.id}` as any)}
                activeOpacity={0.85}
              >
                <View style={styles.orderTop}>
                  <Text style={styles.orderId}>Order #{order.id.substring(0, 6).toUpperCase()}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) + '22' }]}>
                    <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
                      {getStatusLabel(order.status)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.orderItems}>{order.items.length} items · {formatCurrency(order.totalAmount)}</Text>
                <Text style={styles.orderAddress} numberOfLines={1}>📍 {order.deliveryAddress}</Text>
                <Text style={styles.orderTime}>{formatDate(order.createdAt)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsGrid}>
            {[
              { icon: '➕', label: isShop ? 'Add Product' : 'Add Item', route: '/menu/add' },
              { icon: isShop ? '📦' : '📋', label: isShop ? 'Products' : 'View Menu', route: '/(tabs)/menu' },
              { icon: '📊', label: 'Analytics', route: '/(tabs)/analytics' },
              { icon: '💳', label: 'Payouts', route: null },
            ].map((action) => (
              <TouchableOpacity
                key={action.label}
                style={styles.actionCard}
                onPress={() => action.route ? router.push(action.route as any) : null}
                activeOpacity={0.8}
              >
                <Text style={styles.actionIcon}>{action.icon}</Text>
                <Text style={styles.actionLabel}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  storeName: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  openToggle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  openLabel: { ...Fonts.semibold, fontSize: 13 },
  statsGrid: {
    flexDirection: 'row', flexWrap: 'wrap', padding: Spacing.md, gap: 10,
  },
  statCard: {
    width: '47%', backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: Colors.border,
  },
  statIcon: { fontSize: 22 },
  statValue: { ...Fonts.extrabold, fontSize: 18 },
  statLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
  section: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { ...Fonts.bold, fontSize: 17, color: Colors.white },
  seeAll: { ...Fonts.medium, fontSize: 13, color: Colors.primary },
  orderCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 8, gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 10, paddingVertical: 3 },
  statusText: { ...Fonts.semibold, fontSize: 11 },
  orderItems: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  orderAddress: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  orderTime: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionCard: {
    width: '47%', backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  actionIcon: { fontSize: 28 },
  actionLabel: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
});
