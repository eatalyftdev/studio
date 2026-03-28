import { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  FlatList, Image, ScrollView, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius, Shadow } from '../../../shared/theme';
import { useCartStore } from '../../../shared/store';
import { formatCurrency } from '../../../shared/utils';
import { Restaurant } from '../../../shared/types';
import { useEffect } from 'react';

const CATEGORIES = ['All', 'Fast Food', 'Pizza', 'Chicken', 'African', 'Drinks', 'Dessert'];

export default function FoodScreen() {
  const router = useRouter();
  const { items } = useCartStore();
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  useEffect(() => {
    const fetchRestaurants = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'vendors'), where('isActive', '==', true)));
        const data = snap.docs.map((d) => ({
          id: d.id,
          name: d.data().displayName || d.data().name || 'Restaurant',
          description: d.data().description || '',
          logo: d.data().photoURL || '',
          category: d.data().cuisine || 'Fast Food',
          rating: d.data().rating || 4.5,
          totalReviews: d.data().totalReviews || 0,
          deliveryFee: d.data().deliveryFee || 500,
          minOrder: d.data().minOrder || 1000,
          estimatedTime: d.data().estimatedTime || '25-35 min',
          address: d.data().address || '',
          coords: d.data().coords || { lat: 0, lng: 0 },
          isOpen: d.data().isOpen !== false,
        } as Restaurant));
        setRestaurants(data);
      } catch (e) {
        console.warn('Failed to fetch restaurants:', e);
        setRestaurants([]);
      } finally {
        setLoading(false);
      }
    };
    fetchRestaurants();
  }, []);

  const filtered = restaurants.filter((r) => {
    const matchSearch = r.name.toLowerCase().includes(search.toLowerCase());
    const matchCat = category === 'All' || r.category === category;
    return matchSearch && matchCat;
  });

  const cartCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Eatz 🍔</Text>
            <Text style={styles.subtitle}>Order from the best restaurants</Text>
          </View>
          {cartCount > 0 && (
            <TouchableOpacity style={styles.cartBtn} onPress={() => router.push('/food/checkout' as any)}>
              <Text style={styles.cartIcon}>🛒</Text>
              <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cartCount}</Text></View>
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.searchBar}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search restaurants or dishes..."
            placeholderTextColor={Colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[styles.categoryChip, category === cat && styles.categoryChipActive]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.categoryText, category === cat && styles.categoryTextActive]}>{cat}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>🍽️</Text>
              <Text style={styles.emptyText}>No restaurants found</Text>
              <Text style={styles.emptySubtext}>Try a different search or category</Text>
            </View>
          }
          renderItem={({ item: r }) => (
            <TouchableOpacity
              style={styles.restaurantCard}
              onPress={() => router.push(`/food/${r.id}` as any)}
              activeOpacity={0.85}
            >
              <View style={styles.restaurantImagePlaceholder}>
                <Text style={styles.restaurantImageEmoji}>🍴</Text>
              </View>
              <View style={styles.restaurantInfo}>
                <View style={styles.restaurantTop}>
                  <Text style={styles.restaurantName}>{r.name}</Text>
                  {!r.isOpen && (
                    <View style={styles.closedBadge}><Text style={styles.closedText}>Closed</Text></View>
                  )}
                </View>
                <Text style={styles.restaurantCategory}>{r.category}</Text>
                <View style={styles.restaurantMeta}>
                  <Text style={styles.metaItem}>⭐ {r.rating}</Text>
                  <Text style={styles.metaDot}>·</Text>
                  <Text style={styles.metaItem}>🕐 {r.estimatedTime}</Text>
                  <Text style={styles.metaDot}>·</Text>
                  <Text style={styles.metaItem}>🚚 {formatCurrency(r.deliveryFee)}</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: Spacing.md },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  cartBtn: { position: 'relative', padding: 8 },
  cartIcon: { fontSize: 24 },
  cartBadge: {
    position: 'absolute', top: 2, right: 2,
    backgroundColor: Colors.primary, borderRadius: 10,
    width: 18, height: 18, alignItems: 'center', justifyContent: 'center',
  },
  cartBadgeText: { ...Fonts.bold, fontSize: 10, color: Colors.white },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    paddingHorizontal: 14, borderWidth: 1, borderColor: Colors.border,
  },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, paddingVertical: 12, ...Fonts.regular, color: Colors.white, fontSize: 14 },
  categoryScroll: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.sm, flexGrow: 0 },
  categoryChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    paddingHorizontal: 16, paddingVertical: 8, marginRight: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  categoryChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  categoryText: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  categoryTextActive: { color: Colors.white },
  list: { paddingHorizontal: Spacing.lg, gap: 12, paddingBottom: 100 },
  restaurantCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    borderWidth: 1, borderColor: Colors.border, overflow: 'hidden',
  },
  restaurantImagePlaceholder: {
    height: 120, backgroundColor: Colors.surfaceLight,
    alignItems: 'center', justifyContent: 'center',
  },
  restaurantImageEmoji: { fontSize: 48 },
  restaurantInfo: { padding: Spacing.md, gap: 4 },
  restaurantTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  restaurantName: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  closedBadge: { backgroundColor: Colors.error + '33', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  closedText: { ...Fonts.semibold, fontSize: 11, color: Colors.error },
  restaurantCategory: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  restaurantMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  metaItem: { ...Fonts.medium, fontSize: 12, color: Colors.textSecondary },
  metaDot: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  emptyState: { alignItems: 'center', paddingTop: 60, gap: 8 },
  emptyIcon: { fontSize: 48 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  emptySubtext: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
});
