import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { auth } from '../../../shared/firebase';
import { useAuthStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { getInitials } from '../../../shared/utils';

export default function VendorProfileScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const isShop = user?.role === 'shop';

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive',
        onPress: async () => {
          await signOut(auth);
          router.replace('/(auth)');
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{isShop ? 'My Shop' : 'My Restaurant'}</Text>
      </View>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.storeCard}>
          <View style={styles.storeIcon}>
            <Text style={styles.storeIconText}>{getInitials(user?.displayName || 'R')}</Text>
          </View>
          <Text style={styles.storeName}>{user?.displayName || (isShop ? 'Your Shop' : 'Your Restaurant')}</Text>
          <Text style={styles.storeEmail}>{user?.email}</Text>
          <View style={styles.storeBadge}>
            <Text style={styles.storeBadgeText}>✅ Verified Partner</Text>
          </View>
        </View>

        <View style={styles.statsGrid}>
          {[
            { icon: '🍽️', label: 'Total Orders', value: '1,240' },
            { icon: '⭐', label: 'Rating', value: '4.7' },
            { icon: '💰', label: 'Total Revenue', value: '3.2M FCFA' },
            { icon: '👥', label: 'Customers', value: '890+' },
          ].map((s) => (
            <View key={s.label} style={styles.statCard}>
              <Text style={styles.statIcon}>{s.icon}</Text>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.menuSection}>
          {[
            { icon: '🏪', label: 'Store Settings' },
            { icon: '🕐', label: 'Opening Hours' },
            { icon: '💳', label: 'Payout Account' },
            { icon: '🔔', label: 'Notifications' },
            { icon: '❓', label: 'Help & Support' },
          ].map((item, i, arr) => (
            <TouchableOpacity
              key={item.label}
              style={[styles.menuRow, i === arr.length - 1 && styles.menuRowLast]}
              activeOpacity={0.7}
            >
              <Text style={styles.menuIcon}>{item.icon}</Text>
              <Text style={styles.menuLabel}>{item.label}</Text>
              <Text style={styles.menuArrow}>›</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={styles.version}>EataLyft {isShop ? 'Shop' : 'Vendor'} v2.0.4</Text>
        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  storeCard: { alignItems: 'center', padding: Spacing.lg, gap: 8 },
  storeIcon: {
    width: 84, height: 84, borderRadius: 42,
    backgroundColor: Colors.warning, alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.warning, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 4,
  },
  storeIconText: { ...Fonts.extrabold, fontSize: 30, color: Colors.white },
  storeName: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  storeEmail: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  storeBadge: {
    backgroundColor: Colors.success + '22', borderRadius: BorderRadius.full,
    paddingHorizontal: 14, paddingVertical: 5,
  },
  storeBadgeText: { ...Fonts.semibold, fontSize: 13, color: Colors.success },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Spacing.lg, gap: 10, marginBottom: Spacing.lg },
  statCard: {
    width: '47%', backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: Colors.border,
  },
  statIcon: { fontSize: 22 },
  statValue: { ...Fonts.extrabold, fontSize: 18, color: Colors.primary },
  statLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
  menuSection: {
    marginHorizontal: Spacing.lg, backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md,
  },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  menuRowLast: { borderBottomWidth: 0 },
  menuIcon: { fontSize: 20, width: 28 },
  menuLabel: { ...Fonts.medium, fontSize: 14, color: Colors.white, flex: 1 },
  menuArrow: { fontSize: 20, color: Colors.textMuted },
  logoutBtn: {
    marginHorizontal: Spacing.lg, backgroundColor: Colors.error + '22',
    borderRadius: BorderRadius.lg, paddingVertical: 16, alignItems: 'center',
    borderWidth: 1, borderColor: Colors.error + '44', marginBottom: Spacing.md,
  },
  logoutText: { ...Fonts.bold, fontSize: 15, color: Colors.error },
  version: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
});
