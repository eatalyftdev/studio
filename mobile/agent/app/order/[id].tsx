import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator, Linking,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { doc, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore, useAgentStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { FoodOrder } from '../../../shared/types';
import { LinearGradient } from 'expo-linear-gradient';

const STEPS = [
  { key: 'out_for_delivery', label: 'Picked Up', icon: '🛺' },
  { key: 'delivered', label: 'Delivered', icon: '✅' },
];

export default function CourierOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const { setActiveDelivery, incrementTodayCount, addEarnings } = useAgentStore();
  const [order, setOrder] = useState<FoodOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    const unsub = onSnapshot(doc(db, 'food_orders', id), (snap) => {
      if (snap.exists()) setOrder({ id: snap.id, ...snap.data() } as FoodOrder);
      setLoading(false);
    }, (err) => {
      console.warn('[OrderDetail]', err);
      setLoading(false);
    });
    return () => unsub();
  }, [id]);

  const handleMarkDelivered = () => {
    Alert.alert(
      '✅ Confirm Delivery',
      'Confirm that you have delivered this order to the customer?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Delivered',
          onPress: async () => {
            setBusy(true);
            try {
              await updateDoc(doc(db, 'food_orders', id!), {
                status: 'delivered',
                deliveredAt: serverTimestamp(),
              });
              const earning = (order?.deliveryFee || 0) * 0.75;
              setActiveDelivery(null);
              incrementTodayCount();
              addEarnings(earning);
              Alert.alert('🎉 Delivery Complete!', `You earned ${formatCurrency(earning)}`, [
                { text: 'OK', onPress: () => router.replace('/(tabs)') },
              ]);
            } catch (e: any) {
              Alert.alert('Error', e.message || 'Could not mark as delivered.');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Order not found.</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLink}>← Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isDelivered = order.status === 'delivered';
  const myEarning = (order.deliveryFee || 0) * 0.75;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>🍔 Food Delivery</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) + '22' }]}>
            <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
              {getStatusLabel(order.status)}
            </Text>
          </View>
        </View>
        <Text style={styles.subId}>Order #{order.id.substring(0, 8).toUpperCase()}</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.stepsRow}>
          {STEPS.map((step, i) => {
            const done = step.key === 'out_for_delivery'
              ? ['out_for_delivery', 'delivered'].includes(order.status)
              : order.status === 'delivered';
            const active = order.status === step.key;
            return (
              <View key={step.key} style={styles.step}>
                <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                  {done && <Text style={styles.stepCheck}>✓</Text>}
                </View>
                <Text style={[styles.stepLabel, (done || active) && styles.stepLabelActive]}>{step.icon} {step.label}</Text>
              </View>
            );
          })}
        </View>

        <LinearGradient colors={[Colors.primary + '22', Colors.background]} style={styles.earningCard}>
          <Text style={styles.earningLabel}>Your Delivery Earning</Text>
          <Text style={styles.earningAmount}>{formatCurrency(myEarning)}</Text>
          <Text style={styles.earningNote}>75% of {formatCurrency(order.deliveryFee)} delivery fee</Text>
        </LinearGradient>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>📍 Delivery Address</Text>
          <Text style={styles.addressText}>{order.deliveryAddress}</Text>
          <TouchableOpacity
            style={styles.navBtn}
            onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(order.deliveryAddress)}`)}
          >
            <Text style={styles.navBtnText}>🗺️ Open in Maps</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Items ({order.items?.length || 0})</Text>
          {order.items?.map((item, i) => (
            <View key={i} style={styles.itemRow}>
              <Text style={styles.itemQtyBadge}>{item.quantity}x</Text>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemPrice}>{formatCurrency(item.price * item.quantity)}</Text>
            </View>
          ))}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Order Total</Text>
            <Text style={styles.totalValue}>{formatCurrency(order.totalAmount)}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payment Info</Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Method</Text>
            <Text style={styles.detailValue}>{order.paymentMethod || 'N/A'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Status</Text>
            <Text style={[styles.detailValue, {
              color: order.paymentStatus === 'paid' ? Colors.success : Colors.warning,
            }]}>
              {(order.paymentStatus || 'pending').toUpperCase()}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Placed At</Text>
            <Text style={styles.detailValue}>{formatDate(order.createdAt)}</Text>
          </View>
        </View>

        {!isDelivered && order.status === 'out_for_delivery' && (
          <TouchableOpacity
            style={[styles.deliverBtn, busy && styles.deliverBtnDisabled]}
            onPress={handleMarkDelivered}
            disabled={busy}
          >
            {busy
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.deliverBtnText}>✅ Mark as Delivered</Text>
            }
          </TouchableOpacity>
        )}

        {isDelivered && (
          <View style={styles.completedCard}>
            <Text style={styles.completedIcon}>🎉</Text>
            <Text style={styles.completedTitle}>Delivery Complete!</Text>
            <Text style={styles.completedEarning}>You earned {formatCurrency(myEarning)}</Text>
            <TouchableOpacity style={styles.homeBtn} onPress={() => router.replace('/(tabs)')}>
              <Text style={styles.homeBtnText}>Back to Dashboard</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 80 }} />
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
    paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 4,
  },
  backBtn: { marginBottom: 4 },
  backText: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 12, paddingVertical: 5 },
  statusText: { ...Fonts.semibold, fontSize: 12 },
  subId: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  scroll: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  stepsRow: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: Spacing.md },
  step: { alignItems: 'center', gap: 6 },
  stepDot: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: Colors.border, alignItems: 'center', justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: Colors.primary },
  stepDotDone: { backgroundColor: Colors.success },
  stepCheck: { fontSize: 13, color: Colors.white },
  stepLabel: { ...Fonts.medium, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
  stepLabelActive: { color: Colors.white },
  earningCard: {
    borderRadius: BorderRadius.xl, padding: Spacing.lg, alignItems: 'center',
    marginBottom: Spacing.md, borderWidth: 1, borderColor: Colors.primary + '33', gap: 4,
  },
  earningLabel: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  earningAmount: { ...Fonts.extrabold, fontSize: 36, color: Colors.success },
  earningNote: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.border, gap: 10,
  },
  cardTitle: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  addressText: { ...Fonts.semibold, fontSize: 14, color: Colors.white, lineHeight: 20 },
  navBtn: {
    backgroundColor: Colors.info + '22', borderRadius: BorderRadius.md,
    paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: Colors.info + '44',
  },
  navBtnText: { ...Fonts.semibold, fontSize: 13, color: Colors.info },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemQtyBadge: {
    backgroundColor: Colors.primary + '22', borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2,
    ...Fonts.bold, fontSize: 12, color: Colors.primary,
  },
  itemName: { ...Fonts.regular, fontSize: 13, color: Colors.white, flex: 1 },
  itemPrice: { ...Fonts.semibold, fontSize: 13, color: Colors.success },
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 8, marginTop: 4,
  },
  totalLabel: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  totalValue: { ...Fonts.extrabold, fontSize: 16, color: Colors.primary },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  detailLabel: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  detailValue: { ...Fonts.semibold, fontSize: 13, color: Colors.white },
  deliverBtn: {
    backgroundColor: Colors.success, borderRadius: BorderRadius.xl, paddingVertical: 18,
    alignItems: 'center', marginBottom: Spacing.md,
    shadowColor: Colors.success, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  deliverBtnDisabled: { opacity: 0.6 },
  deliverBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  completedCard: {
    backgroundColor: Colors.success + '15', borderRadius: BorderRadius.xl,
    borderWidth: 1, borderColor: Colors.success + '44',
    padding: Spacing.xl, alignItems: 'center', gap: 8, marginBottom: Spacing.md,
  },
  completedIcon: { fontSize: 48 },
  completedTitle: { ...Fonts.extrabold, fontSize: 20, color: Colors.success },
  completedEarning: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  homeBtn: {
    backgroundColor: Colors.success, borderRadius: BorderRadius.lg,
    paddingHorizontal: 24, paddingVertical: 12, marginTop: 8,
  },
  homeBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 14 },
});
