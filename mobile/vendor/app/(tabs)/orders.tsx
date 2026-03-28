import { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  Alert, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { foodApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { FoodOrder } from '../../../shared/types';

const FILTERS = ['All', 'Pending', 'Preparing', 'Ready', 'Delivered', 'Cancelled'];

export default function VendorOrdersScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [filter, setFilter] = useState('All');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const { data: orders, loading } = useRealtimeCollection<FoodOrder>(
    'food_orders',
    [{ field: 'vendorId', op: '==', value: user?.uid || '' }],
    'createdAt',
    100
  );

  const filtered = orders.filter((o) => {
    if (filter === 'All') return true;
    return o.status.toLowerCase() === filter.toLowerCase();
  });

  const handleMarkReady = async (orderId: string) => {
    setActionLoading(orderId);
    try {
      await foodApi.vendorReady(orderId);
      Alert.alert('Order Ready', 'Order marked as ready for pickup.');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to update order.');
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Orders</Text>
        <Text style={styles.subtitle}>{orders.length} total orders</Text>
      </View>

      <FlatList
        horizontal
        data={FILTERS}
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.filterChip, filter === item && styles.filterChipActive]}
            onPress={() => setFilter(item)}
          >
            <Text style={[styles.filterText, filter === item && styles.filterTextActive]}>{item}</Text>
          </TouchableOpacity>
        )}
      />

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🍽️</Text>
            <Text style={styles.emptyText}>No {filter.toLowerCase()} orders</Text>
          </View>
        }
        renderItem={({ item: order }) => (
          <TouchableOpacity
            style={styles.orderCard}
            onPress={() => router.push(`/order/${order.id}` as any)}
            activeOpacity={0.85}
          >
            <View style={styles.orderTop}>
              <Text style={styles.orderId}>#{order.id.substring(0, 6).toUpperCase()}</Text>
              <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) + '22' }]}>
                <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
                  {getStatusLabel(order.status)}
                </Text>
              </View>
            </View>

            <View style={styles.itemsList}>
              {order.items.slice(0, 3).map((item, i) => (
                <Text key={i} style={styles.itemText}>• {item.quantity}x {item.name}</Text>
              ))}
              {order.items.length > 3 && (
                <Text style={styles.moreItems}>+{order.items.length - 3} more items</Text>
              )}
            </View>

            <View style={styles.orderBottom}>
              <Text style={styles.orderTotal}>{formatCurrency(order.totalAmount)}</Text>
              <Text style={styles.orderTime}>{formatDate(order.createdAt)}</Text>
            </View>

            {order.status === 'preparing' && (
              <TouchableOpacity
                style={[styles.readyBtn, actionLoading === order.id && styles.readyBtnDisabled]}
                onPress={() => handleMarkReady(order.id)}
                disabled={actionLoading === order.id}
              >
                {actionLoading === order.id
                  ? <ActivityIndicator color={Colors.white} size="small" />
                  : <Text style={styles.readyBtnText}>✓ Mark as Ready</Text>
                }
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  filterScroll: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.sm, flexGrow: 0 },
  filterChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    paddingHorizontal: 14, paddingVertical: 8, marginRight: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterText: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  filterTextActive: { color: Colors.white },
  list: { paddingHorizontal: Spacing.lg, gap: 10, paddingBottom: 100 },
  orderCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, gap: 8,
  },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { ...Fonts.extrabold, fontSize: 16, color: Colors.white },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 10, paddingVertical: 3 },
  statusText: { ...Fonts.semibold, fontSize: 11 },
  itemsList: { gap: 2 },
  itemText: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  moreItems: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  orderBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderTotal: { ...Fonts.extrabold, fontSize: 16, color: Colors.primary },
  orderTime: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  readyBtn: {
    backgroundColor: Colors.success, borderRadius: BorderRadius.lg,
    paddingVertical: 10, alignItems: 'center',
  },
  readyBtnDisabled: { opacity: 0.7 },
  readyBtnText: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  empty: { alignItems: 'center', paddingTop: 80, gap: 10 },
  emptyIcon: { fontSize: 48 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
});
