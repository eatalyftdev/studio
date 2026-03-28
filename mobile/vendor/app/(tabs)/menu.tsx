import { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  Alert, ActivityIndicator, Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { useRealtimeCollection } from '../../../shared/hooks';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency } from '../../../shared/utils';
import { MenuItem } from '../../../shared/types';

export default function VendorMenuScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [filter, setFilter] = useState('All');
  const [updating, setUpdating] = useState<string | null>(null);

  const { data: menuItems, loading } = useRealtimeCollection<MenuItem>(
    'menuItems',
    [{ field: 'vendorId', op: '==', value: user?.uid || '' }],
    undefined,
    100
  );

  const categories = ['All', ...new Set(menuItems.map((m) => m.category || 'General'))];
  const filtered = filter === 'All' ? menuItems : menuItems.filter((m) => (m.category || 'General') === filter);

  const toggleAvailability = async (item: MenuItem) => {
    setUpdating(item.id);
    try {
      await updateDoc(doc(db, 'menuItems', item.id), { isAvailable: !item.isAvailable });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setUpdating(null);
    }
  };

  const handleDelete = (item: MenuItem) => {
    Alert.alert('Delete Item', `Remove "${item.name}" from your menu?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(doc(db, 'menuItems', item.id));
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);
  };

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Menu</Text>
            <Text style={styles.subtitle}>{menuItems.length} items</Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => router.push('/menu/add')} activeOpacity={0.85}>
            <Text style={styles.addBtnText}>+ Add Item</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        horizontal
        data={categories}
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        style={styles.catScroll}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.catChip, filter === item && styles.catChipActive]}
            onPress={() => setFilter(item)}
          >
            <Text style={[styles.catText, filter === item && styles.catTextActive]}>{item}</Text>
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
            <Text style={styles.emptyText}>No menu items yet</Text>
            <TouchableOpacity style={styles.emptyAddBtn} onPress={() => router.push('/menu/add')}>
              <Text style={styles.emptyAddText}>Add Your First Item</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <View style={[styles.menuCard, !item.isAvailable && styles.menuCardDisabled]}>
            <View style={styles.menuCardLeft}>
              <View style={styles.menuEmoji}>
                <Text style={styles.menuEmojiText}>🍽️</Text>
              </View>
              <View style={styles.menuInfo}>
                <Text style={styles.menuName}>{item.name}</Text>
                {item.description && (
                  <Text style={styles.menuDesc} numberOfLines={1}>{item.description}</Text>
                )}
                <Text style={styles.menuCategory}>{item.category || 'General'}</Text>
                <Text style={styles.menuPrice}>{formatCurrency(item.price)}</Text>
              </View>
            </View>
            <View style={styles.menuCardRight}>
              {updating === item.id ? (
                <ActivityIndicator color={Colors.primary} size="small" />
              ) : (
                <Switch
                  value={item.isAvailable}
                  onValueChange={() => toggleAvailability(item)}
                  trackColor={{ false: Colors.border, true: Colors.success + '88' }}
                  thumbColor={item.isAvailable ? Colors.success : Colors.textMuted}
                />
              )}
              <TouchableOpacity onPress={() => handleDelete(item)} style={styles.deleteBtn}>
                <Text style={styles.deleteText}>🗑️</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  addBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.lg,
    paddingHorizontal: 16, paddingVertical: 10,
  },
  addBtnText: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  catScroll: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.sm, flexGrow: 0 },
  catChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    paddingHorizontal: 14, paddingVertical: 8, marginRight: 8, borderWidth: 1, borderColor: Colors.border,
  },
  catChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  catText: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  catTextActive: { color: Colors.white },
  list: { paddingHorizontal: Spacing.lg, gap: 10, paddingBottom: 100 },
  menuCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
  },
  menuCardDisabled: { opacity: 0.5 },
  menuCardLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  menuEmoji: {
    width: 48, height: 48, borderRadius: 12,
    backgroundColor: Colors.surfaceLight, alignItems: 'center', justifyContent: 'center',
  },
  menuEmojiText: { fontSize: 24 },
  menuInfo: { flex: 1, gap: 2 },
  menuName: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  menuDesc: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  menuCategory: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  menuPrice: { ...Fonts.extrabold, fontSize: 14, color: Colors.primary },
  menuCardRight: { alignItems: 'center', gap: 8 },
  deleteBtn: { padding: 4 },
  deleteText: { fontSize: 18 },
  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyIcon: { fontSize: 56 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  emptyAddBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.lg,
    paddingHorizontal: 24, paddingVertical: 12,
  },
  emptyAddText: { ...Fonts.bold, fontSize: 14, color: Colors.white },
});
