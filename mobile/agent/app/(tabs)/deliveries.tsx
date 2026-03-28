import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  collection, query, where, getDocs, orderBy,
} from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate } from '../../../shared/utils';
import { FoodOrder, Parcel } from '../../../shared/types';

type DeliveryItem =
  | { kind: 'food'; data: FoodOrder }
  | { kind: 'parcel'; data: Parcel };

const FOOD_ACTIVE = ['out_for_delivery'];
const PARCEL_ACTIVE = ['assigned', 'picked_up', 'in_transit'];

export default function DeliveriesScreen() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [items, setItems] = useState<DeliveryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'food' | 'parcel'>('all');

  const loadDeliveries = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const [foodSnap, parcelSnap] = await Promise.all([
        getDocs(query(
          collection(db, 'food_orders'),
          where('agentId', '==', user.uid),
          where('status', 'in', FOOD_ACTIVE),
          orderBy('createdAt', 'desc')
        )),
        getDocs(query(
          collection(db, 'parcels'),
          where('agentId', '==', user.uid),
          where('status', 'in', PARCEL_ACTIVE),
          orderBy('createdAt', 'desc')
        )),
      ]);
      const food: DeliveryItem[] = foodSnap.docs.map(d => ({ kind: 'food', data: { id: d.id, ...d.data() } as FoodOrder }));
      const parcels: DeliveryItem[] = parcelSnap.docs.map(d => ({ kind: 'parcel', data: { id: d.id, ...d.data() } as Parcel }));
      const all = [...food, ...parcels].sort((a, b) => {
        const tA = a.kind === 'food' ? a.data.createdAt?.toMillis?.() ?? 0 : a.data.createdAt?.toMillis?.() ?? 0;
        const tB = b.kind === 'food' ? b.data.createdAt?.toMillis?.() ?? 0 : b.data.createdAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      setItems(all);
    } catch (e) {
      console.warn('[Deliveries] load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.uid]);

  useEffect(() => { loadDeliveries(); }, []);

  const filtered = items.filter(i => filter === 'all' || i.kind === filter);

  const renderItem = ({ item }: { item: DeliveryItem }) => {
    const isFood = item.kind === 'food';
    const data = item.data;
    const id = data.id.substring(0, 6).toUpperCase();
    const status = data.status;
    const addr = isFood ? (data as FoodOrder).deliveryAddress : (data as Parcel).dropoffAddress;
    const fee = isFood ? (data as FoodOrder).deliveryFee : (data as Parcel).fee;
    const route = isFood ? `/order/${data.id}` : `/parcel/${data.id}`;

    const statusMeta: Record<string, { label: string; color: string }> = {
      out_for_delivery: { label: 'Out for Delivery', color: Colors.primary },
      assigned: { label: 'Assigned', color: Colors.warning },
      picked_up: { label: 'Picked Up', color: Colors.success },
    };
    const meta = statusMeta[status] ?? { label: status, color: Colors.textMuted };

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => router.push(route as any)}
        activeOpacity={0.85}
      >
        <View style={styles.cardLeft}>
          <Text style={styles.cardIcon}>{isFood ? '🍔' : '📦'}</Text>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardRow}>
            <Text style={styles.cardId}>{isFood ? 'Order' : 'Parcel'} #{id}</Text>
            <View style={[styles.statusBadge, { backgroundColor: meta.color + '22' }]}>
              <Text style={[styles.statusText, { color: meta.color }]}>{meta.label}</Text>
            </View>
          </View>
          <Text style={styles.cardAddr} numberOfLines={1}>📍 {addr}</Text>
          <View style={styles.cardRow}>
            <Text style={styles.cardFee}>💰 {formatCurrency(fee)} fee</Text>
            <Text style={styles.cardDate}>{formatDate(data.createdAt)}</Text>
          </View>
        </View>
        <Text style={styles.chevron}>›</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Active Deliveries</Text>
        <View style={styles.filters}>
          {(['all', 'food', 'parcel'] as const).map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                {f === 'all' ? 'All' : f === 'food' ? '🍔 Food' : '📦 Parcel'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={i => `${i.kind}-${i.data.id}`}
          renderItem={renderItem}
          contentContainerStyle={filtered.length === 0 ? styles.centered : { padding: Spacing.md, gap: 10, paddingBottom: 100 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); loadDeliveries(); }}
              tintColor={Colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📭</Text>
              <Text style={styles.emptyTitle}>No active deliveries</Text>
              <Text style={styles.emptySubtitle}>
                {filter === 'all'
                  ? 'Go online on the Dashboard to start receiving delivery requests'
                  : `No active ${filter} deliveries`}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.sm, gap: 12 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  filters: { flexDirection: 'row', gap: 8 },
  filterBtn: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
  },
  filterBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterText: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  filterTextActive: { color: Colors.white },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, gap: 12,
  },
  cardLeft: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center',
  },
  cardIcon: { fontSize: 22 },
  cardBody: { flex: 1, gap: 4 },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardId: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  cardAddr: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  cardFee: { ...Fonts.semibold, fontSize: 12, color: Colors.success },
  cardDate: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  statusBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { ...Fonts.bold, fontSize: 10 },
  chevron: { ...Fonts.bold, fontSize: 22, color: Colors.textMuted },
  emptyState: { alignItems: 'center', gap: 10, padding: Spacing.xl },
  emptyIcon: { fontSize: 48 },
  emptyTitle: { ...Fonts.bold, fontSize: 18, color: Colors.white },
  emptySubtitle: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
});
