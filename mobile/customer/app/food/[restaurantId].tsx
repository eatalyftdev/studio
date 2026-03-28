import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore, useCartStore } from '../../../shared/store';
import { foodApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency } from '../../../shared/utils';
import { Restaurant, MenuItem } from '../../../shared/types';

export default function RestaurantScreen() {
  const { restaurantId } = useLocalSearchParams<{ restaurantId: string }>();
  const router = useRouter();
  const { user } = useAuthStore();
  const { items, addItem, removeItem, updateQuantity, total, vendorId, clearCart, deliveryAddress, setDeliveryAddress } = useCartStore();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordering, setOrdering] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const vendorDoc = await getDoc(doc(db, 'vendors', restaurantId));
        if (vendorDoc.exists()) {
          const d = vendorDoc.data();
          setRestaurant({
            id: vendorDoc.id,
            name: d.displayName || d.name,
            description: d.description || '',
            logo: d.photoURL || '',
            category: d.cuisine || 'Restaurant',
            rating: d.rating || 4.5,
            totalReviews: d.totalReviews || 0,
            deliveryFee: d.deliveryFee || 500,
            minOrder: d.minOrder || 1000,
            estimatedTime: d.estimatedTime || '25-35 min',
            address: d.address || '',
            coords: d.coords || { lat: 0, lng: 0 },
            isOpen: d.isOpen !== false,
          });
        }
        const menuSnap = await getDocs(query(collection(db, 'menuItems'), where('vendorId', '==', restaurantId)));
        const menuData = menuSnap.docs.map((d) => ({ id: d.id, ...d.data() } as MenuItem));
        setMenu(menuData);
      } catch (e) {
        console.warn('Failed to fetch restaurant:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [restaurantId]);

  const cartTotal = total();
  const cartCount = items.reduce((s, i) => s + i.quantity, 0);
  const isMyVendor = vendorId === restaurantId || vendorId === null;

  const handlePlaceOrder = async () => {
    if (!user) { Alert.alert('Please log in'); return; }
    if (!deliveryAddress.trim()) { Alert.alert('Delivery Address', 'Please enter your delivery address.'); return; }
    if (items.length === 0) { Alert.alert('Empty Cart', 'Add items to your cart first.'); return; }
    setOrdering(true);
    try {
      const result = await foodApi.createOrder({
        userId: user.uid,
        vendorId: restaurantId,
        items: items.map((i) => ({ id: i.id, name: i.name, price: i.price, quantity: i.quantity })),
        totalAmount: cartTotal,
        deliveryFee: restaurant?.deliveryFee || 500,
        deliveryAddress,
      });
      clearCart();
      Alert.alert('Order Placed!', 'Your order has been placed. Track it in your orders.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert('Order Failed', e.message || 'Please try again.');
    } finally {
      setOrdering(false);
    }
  };

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  const categories = [...new Set(menu.map((m) => m.category || 'General'))];

  return (
    <View style={styles.container}>
      <View style={styles.heroSection}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>←</Text>
        </TouchableOpacity>
        <View style={styles.heroContent}>
          <Text style={styles.restaurantEmoji}>🍴</Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.infoSection}>
          <Text style={styles.restaurantName}>{restaurant?.name}</Text>
          <Text style={styles.restaurantCategory}>{restaurant?.category}</Text>
          <View style={styles.restaurantMeta}>
            <Text style={styles.metaItem}>⭐ {restaurant?.rating}</Text>
            <Text style={styles.metaDot}>·</Text>
            <Text style={styles.metaItem}>🕐 {restaurant?.estimatedTime}</Text>
            <Text style={styles.metaDot}>·</Text>
            <Text style={styles.metaItem}>🚚 {formatCurrency(restaurant?.deliveryFee || 0)}</Text>
          </View>
        </View>

        {categories.map((cat) => {
          const catItems = menu.filter((m) => (m.category || 'General') === cat);
          if (!catItems.length) return null;
          return (
            <View key={cat} style={styles.categorySection}>
              <Text style={styles.categoryTitle}>{cat}</Text>
              {catItems.map((item) => {
                const cartItem = items.find((i) => i.id === item.id);
                return (
                  <View key={item.id} style={styles.menuItem}>
                    <View style={styles.menuItemInfo}>
                      <Text style={styles.menuItemName}>{item.name}</Text>
                      {item.description && (
                        <Text style={styles.menuItemDesc} numberOfLines={2}>{item.description}</Text>
                      )}
                      <Text style={styles.menuItemPrice}>{formatCurrency(item.price)}</Text>
                    </View>
                    <View style={styles.menuItemActions}>
                      {cartItem ? (
                        <View style={styles.quantityRow}>
                          <TouchableOpacity
                            style={styles.qtyBtn}
                            onPress={() => updateQuantity(item.id, cartItem.quantity - 1)}
                          >
                            <Text style={styles.qtyBtnText}>−</Text>
                          </TouchableOpacity>
                          <Text style={styles.qtyText}>{cartItem.quantity}</Text>
                          <TouchableOpacity
                            style={styles.qtyBtn}
                            onPress={() => addItem(item, restaurantId, restaurant?.name || '')}
                          >
                            <Text style={styles.qtyBtnText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={[styles.addBtn, !isMyVendor && styles.addBtnDisabled]}
                          onPress={() => {
                            if (!isMyVendor) {
                              Alert.alert('Different Restaurant', 'Clear your cart first to order from this restaurant.', [
                                { text: 'Clear Cart', onPress: () => { clearCart(); addItem(item, restaurantId, restaurant?.name || ''); } },
                                { text: 'Cancel', style: 'cancel' },
                              ]);
                              return;
                            }
                            addItem(item, restaurantId, restaurant?.name || '');
                          }}
                        >
                          <Text style={styles.addBtnText}>+ Add</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          );
        })}
        <View style={{ height: 160 }} />
      </ScrollView>

      {cartCount > 0 && (
        <View style={styles.cartBar}>
          <View style={styles.cartBarInfo}>
            <View style={styles.cartCountBadge}>
              <Text style={styles.cartCountText}>{cartCount}</Text>
            </View>
            <Text style={styles.cartBarLabel}>View Cart · {formatCurrency(cartTotal)}</Text>
          </View>
          <TouchableOpacity
            style={[styles.orderBtn, ordering && styles.orderBtnDisabled]}
            onPress={handlePlaceOrder}
            disabled={ordering}
          >
            {ordering
              ? <ActivityIndicator color={Colors.white} size="small" />
              : <Text style={styles.orderBtnText}>Place Order</Text>
            }
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  heroSection: {
    height: 160, backgroundColor: '#1A0000',
    alignItems: 'center', justifyContent: 'center',
  },
  backBtn: {
    position: 'absolute', top: 48, left: Spacing.lg,
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center',
  },
  backBtnText: { fontSize: 20, color: Colors.white },
  heroContent: { alignItems: 'center' },
  restaurantEmoji: { fontSize: 60 },
  scroll: { flex: 1 },
  infoSection: { padding: Spacing.lg, gap: 6 },
  restaurantName: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  restaurantCategory: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  restaurantMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaItem: { ...Fonts.medium, fontSize: 12, color: Colors.textSecondary },
  metaDot: { color: Colors.textMuted },
  categorySection: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  categoryTitle: { ...Fonts.bold, fontSize: 16, color: Colors.primary, marginBottom: Spacing.sm },
  menuItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, marginBottom: 8, borderWidth: 1, borderColor: Colors.border,
  },
  menuItemInfo: { flex: 1, gap: 4, paddingRight: Spacing.md },
  menuItemName: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  menuItemDesc: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  menuItemPrice: { ...Fonts.bold, fontSize: 14, color: Colors.primary },
  menuItemActions: { alignItems: 'center' },
  addBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.md,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  addBtnDisabled: { backgroundColor: Colors.border },
  addBtnText: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  qtyBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  qtyText: { ...Fonts.bold, fontSize: 15, color: Colors.white, minWidth: 20, textAlign: 'center' },
  cartBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: Colors.surface, borderTopWidth: 1, borderTopColor: Colors.border,
    padding: Spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingBottom: 32,
  },
  cartBarInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cartCountBadge: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  cartCountText: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  cartBarLabel: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  orderBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.lg,
    paddingHorizontal: 20, paddingVertical: 12,
  },
  orderBtnDisabled: { opacity: 0.7 },
  orderBtnText: { ...Fonts.bold, fontSize: 14, color: Colors.white },
});
