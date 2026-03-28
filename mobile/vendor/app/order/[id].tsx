import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRealtimeDoc } from '../../../shared/hooks';
import { foodApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { FoodOrder } from '../../../shared/types';
import { useState } from 'react';

export default function VendorOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: order, loading } = useRealtimeDoc<FoodOrder>('food_orders', id);
  const [busy, setBusy] = useState(false);

  const handleMarkReady = async () => {
    setBusy(true);
    try {
      await foodApi.vendorReady(id);
      Alert.alert('Order Ready', 'The order is ready for pickup by the delivery agent.');
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  if (!order) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={styles.errorText}>Order not found</Text>
      <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
        <Text style={styles.backBtnText}>Go Back</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Order Details</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <View style={styles.orderHeader}>
          <Text style={styles.orderId}>Order #{order.id.substring(0, 8).toUpperCase()}</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) + '22' }]}>
            <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
              {getStatusLabel(order.status)}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Order Items</Text>
        <View style={styles.itemsCard}>
          {order.items.map((item, i) => (
            <View key={i} style={[styles.itemRow, i < order.items.length - 1 && styles.itemRowBorder]}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemQty}>Qty: {item.quantity}</Text>
              </View>
              <Text style={styles.itemPrice}>{formatCurrency(item.price * item.quantity)}</Text>
            </View>
          ))}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Subtotal</Text>
            <Text style={styles.totalAmount}>{formatCurrency(order.totalAmount)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Delivery Fee</Text>
            <Text style={styles.totalAmount}>{formatCurrency(order.deliveryFee)}</Text>
          </View>
          <View style={[styles.totalRow, styles.grandTotalRow]}>
            <Text style={styles.grandLabel}>Grand Total</Text>
            <Text style={styles.grandAmount}>{formatCurrency(order.totalAmount + order.deliveryFee)}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Delivery Details</Text>
        <View style={styles.deliveryCard}>
          <View style={styles.deliveryRow}>
            <Text style={styles.deliveryIcon}>📍</Text>
            <Text style={styles.deliveryText}>{order.deliveryAddress}</Text>
          </View>
          {order.agentId && (
            <View style={styles.deliveryRow}>
              <Text style={styles.deliveryIcon}>🛵</Text>
              <Text style={styles.deliveryText}>Agent assigned</Text>
            </View>
          )}
          <View style={styles.deliveryRow}>
            <Text style={styles.deliveryIcon}>🕐</Text>
            <Text style={styles.deliveryText}>{formatDate(order.createdAt)}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Your Earnings</Text>
        <View style={styles.earningsCard}>
          <View style={styles.earningsRow}>
            <Text style={styles.earningsLabel}>Order Total</Text>
            <Text style={styles.earningsValue}>{formatCurrency(order.totalAmount)}</Text>
          </View>
          <View style={styles.earningsRow}>
            <Text style={styles.earningsLabel}>Platform Fee (25%)</Text>
            <Text style={[styles.earningsValue, { color: Colors.error }]}>- {formatCurrency(Math.round(order.totalAmount * 0.25))}</Text>
          </View>
          <View style={[styles.earningsRow, styles.earningsTotal]}>
            <Text style={styles.earningsTotalLabel}>Your Payout</Text>
            <Text style={styles.earningsTotalValue}>{formatCurrency(Math.round(order.totalAmount * 0.75))}</Text>
          </View>
        </View>

        {order.status === 'preparing' && (
          <TouchableOpacity
            style={[styles.readyBtn, busy && styles.readyBtnDisabled]}
            onPress={handleMarkReady}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.readyBtnText}>✓ Mark Order as Ready</Text>
            }
          </TouchableOpacity>
        )}

        <View style={{ height: 80 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 8 },
  backText: { ...Fonts.medium, fontSize: 15, color: Colors.textSecondary },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  scroll: { flex: 1, paddingHorizontal: Spacing.lg },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  orderId: { ...Fonts.extrabold, fontSize: 18, color: Colors.white },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 12, paddingVertical: 5 },
  statusText: { ...Fonts.semibold, fontSize: 13 },
  sectionTitle: { ...Fonts.bold, fontSize: 16, color: Colors.primary, marginBottom: 8, marginTop: 4 },
  itemsCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md, overflow: 'hidden',
  },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.md },
  itemRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.border },
  itemInfo: { flex: 1, gap: 2 },
  itemName: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  itemQty: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  itemPrice: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Spacing.md, paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.border },
  totalLabel: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  totalAmount: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
  grandTotalRow: { borderTopWidth: 2, borderTopColor: Colors.primary + '44' },
  grandLabel: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  grandAmount: { ...Fonts.extrabold, fontSize: 17, color: Colors.primary },
  deliveryCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
    gap: 8, marginBottom: Spacing.md,
  },
  deliveryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  deliveryIcon: { fontSize: 16 },
  deliveryText: { ...Fonts.medium, fontSize: 13, color: Colors.white, flex: 1 },
  earningsCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
    gap: 8, marginBottom: Spacing.md,
  },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  earningsLabel: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  earningsValue: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
  earningsTotal: { borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 8, marginTop: 4 },
  earningsTotalLabel: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  earningsTotalValue: { ...Fonts.extrabold, fontSize: 18, color: Colors.success },
  readyBtn: {
    backgroundColor: Colors.success, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginBottom: Spacing.md,
    shadowColor: Colors.success, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  readyBtnDisabled: { opacity: 0.7 },
  readyBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  errorText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary, marginBottom: 20 },
  backBtn: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, paddingHorizontal: 24, paddingVertical: 12 },
  backBtnText: { ...Fonts.bold, color: Colors.white },
});
