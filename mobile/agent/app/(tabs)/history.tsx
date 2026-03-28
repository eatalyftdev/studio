import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate } from '../../../shared/utils';
import { FoodOrder, Parcel } from '../../../shared/types';

type HistoryItem =
  | { kind: 'food'; data: FoodOrder }
  | { kind: 'parcel'; data: Parcel };

export default function HistoryScreen() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [totalEarnings, setTotalEarnings] = useState(0);

  const loadHistory = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const [foodSnap, parcelSnap] = await Promise.all([
        getDocs(query(
          collection(db, 'food_orders'),
          where('agentId', '==', user.uid),
          where('status', '==', 'delivered'),
          orderBy('createdAt', 'desc'),
          limit(50)
        )),
        getDocs(query(
          collection(db, 'parcels'),
          where('agentId', '==', user.uid),
          where('status', '==', 'delivered'),
          orderBy('createdAt', 'desc'),
          limit(50)
        )),
      ]);
      const food: HistoryItem[] = foodSnap.docs.map(d => ({ kind: 'food', data: { id: d.id, ...d.data() } as FoodOrder }));
      const parcels: HistoryItem[] = parcelSnap.docs.map(d => ({ kind: 'parcel', data: { id: d.id, ...d.data() } as Parcel }));
      const all = [...food, ...parcels].sort((a, b) => {
        const tA = a.data.createdAt?.toMillis?.() ?? 0;
        const tB = b.data.createdAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      setItems(all);
      const earned = all.reduce((sum, i) => {
        const fee = i.kind === 'food' ? (i.data as FoodOrder).deliveryFee : (i.data as Parcel).fee;
        return sum + (fee || 0);
      }, 0);
      setTotalEarnings(earned * 0.75);
    } catch (e) {
      console.warn('[History] load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.uid]);

  useEffect(() => { loadHistory(); }, []);

  const renderItem = ({ item }: { item: HistoryItem }) => {
    const isFood = item.kind === 'food';
    const data = item.data;
    const id = data.id.substring(0, 6).toUpperCase();
    const addr = isFood ? (data as FoodOrder).deliveryAddress : (data as Parcel).dropoffAddress;
    const fee = isFood ? (data as FoodOrder).deliveryFee : (data as Parcel).fee;
    const agentEarning = (fee || 0) * 0.75;

    return (
      <View style={styles.card}>
        <View style={styles.cardLeft}>
          <Text style={styles.cardIcon}>{isFood ? '🍔' : '📦'}</Text>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardRow}>
            <Text style={styles.cardId}>{isFood ? 'Order' : 'Parcel'} #{id}</Text>
            <View style={styles.completedBadge}>
              <Text style={styles.completedText}>✓ Delivered</Text>
            </View>
          </View>
          <Text style={styles.cardAddr} numberOfLines={1}>📍 {addr}</Text>
          <View style={styles.cardRow}>
            <Text style={styles.cardFee}>💰 Earned {formatCurrency(agentEarning)}</Text>
            <Text style={styles.cardDate}>{formatDate(data.createdAt)}</Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Delivery History</Text>
        {!loading && items.length > 0 && (
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryValue}>{items.length}</Text>
              <Text style={styles.summaryLabel}>Total Deliveries</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryValue}>{formatCurrency(totalEarnings)}</Text>
              <Text style={styles.summaryLabel}>Total Earned (75%)</Text>
            </View>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={i => `${i.kind}-${i.data.id}`}
          renderItem={renderItem}
          contentContainerStyle={items.length === 0 ? styles.centered : { padding: Spacing.md, gap: 10, paddingBottom: 100 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); loadHistory(); }}
              tintColor={Colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📋</Text>
              <Text style={styles.emptyTitle}>No deliveries yet</Text>
              <Text style={styles.emptySubtitle}>
                Completed deliveries will appear here with your earnings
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
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  summaryValue: { ...Fonts.extrabold, fontSize: 20, color: Colors.white },
  summaryLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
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
  completedBadge: { backgroundColor: Colors.success + '22', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  completedText: { ...Fonts.bold, fontSize: 10, color: Colors.success },
  emptyState: { alignItems: 'center', gap: 10, padding: Spacing.xl },
  emptyIcon: { fontSize: 48 },
  emptyTitle: { ...Fonts.bold, fontSize: 18, color: Colors.white },
  emptySubtitle: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
});
