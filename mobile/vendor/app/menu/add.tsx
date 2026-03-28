import { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const CATEGORIES = ['Starters', 'Main Course', 'Sides', 'Drinks', 'Dessert', 'Special'];

export default function AddMenuItemScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('Main Course');
  const [isAvailable, setIsAvailable] = useState(true);
  const [loading, setLoading] = useState(false);

  const handleAdd = async () => {
    if (!name.trim() || !price) {
      Alert.alert('Missing fields', 'Please enter the item name and price.');
      return;
    }
    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum <= 0) {
      Alert.alert('Invalid price', 'Please enter a valid price.');
      return;
    }
    if (!user?.uid) return;

    setLoading(true);
    try {
      await addDoc(collection(db, 'menuItems'), {
        vendorId: user.uid,
        name: name.trim(),
        description: description.trim(),
        price: priceNum,
        category,
        isAvailable,
        createdAt: serverTimestamp(),
      });
      Alert.alert('Item Added!', `"${name}" has been added to your menu.`, [
        { text: 'Add Another', onPress: () => { setName(''); setDescription(''); setPrice(''); } },
        { text: 'Done', onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to add item.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Add Menu Item</Text>
          <Text style={styles.subtitle}>Add a new dish or product to your menu</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Item Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Jollof Rice with Chicken"
              placeholderTextColor={Colors.textMuted}
              value={name}
              onChangeText={setName}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.textarea]}
              placeholder="Describe your dish..."
              placeholderTextColor={Colors.textMuted}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Price (FCFA) *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 2500"
              placeholderTextColor={Colors.textMuted}
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Category</Text>
            <View style={styles.categoryGrid}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.categoryChip, category === cat && styles.categoryChipActive]}
                  onPress={() => setCategory(cat)}
                >
                  <Text style={[styles.categoryText, category === cat && styles.categoryTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.availabilityRow}>
            <View style={styles.availabilityInfo}>
              <Text style={styles.availabilityLabel}>Available Now</Text>
              <Text style={styles.availabilitySubtext}>
                {isAvailable ? 'Customers can order this item' : 'Item is hidden from customers'}
              </Text>
            </View>
            <Switch
              value={isAvailable}
              onValueChange={setIsAvailable}
              trackColor={{ false: Colors.border, true: Colors.success + '88' }}
              thumbColor={isAvailable ? Colors.success : Colors.textMuted}
            />
          </View>

          <TouchableOpacity
            style={[styles.addBtn, loading && styles.addBtnDisabled]}
            onPress={handleAdd}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.addBtnText}>Add to Menu</Text>
            }
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { flexGrow: 1, paddingHorizontal: Spacing.lg, paddingTop: 56, paddingBottom: 40 },
  header: { gap: 4, marginBottom: Spacing.xl },
  backText: { ...Fonts.medium, fontSize: 15, color: Colors.textSecondary, marginBottom: 8 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  form: { gap: Spacing.md },
  inputGroup: { gap: 8 },
  label: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary },
  input: {
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, paddingHorizontal: 14, paddingVertical: 14,
    color: Colors.white, fontSize: 15,
  },
  textarea: { height: 90, textAlignVertical: 'top' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.full,
    paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1.5, borderColor: Colors.border,
  },
  categoryChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  categoryText: { ...Fonts.medium, fontSize: 13, color: Colors.textSecondary },
  categoryTextActive: { color: Colors.white },
  availabilityRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
  },
  availabilityInfo: { flex: 1, gap: 2 },
  availabilityLabel: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  availabilitySubtext: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  addBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center', marginTop: 8,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  addBtnDisabled: { opacity: 0.7 },
  addBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
});
