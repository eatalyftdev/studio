import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { signOut } from 'firebase/auth';
import { auth } from '../../../shared/firebase';
import { useAuthStore, useAgentStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useRouter } from 'expo-router';
import { formatCurrency } from '../../../shared/utils';

export default function AgentProfileScreen() {
  const { user, logout } = useAuthStore();
  const { todayCount, todayEarnings } = useAgentStore();
  const router = useRouter();

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive',
        onPress: async () => {
          await signOut(auth);
          logout();
          router.replace('/(auth)');
        },
      },
    ]);
  };

  const menuItems = [
    { icon: '📦', label: 'Active Deliveries', route: '/(tabs)/deliveries' },
    { icon: '📋', label: 'Delivery History', route: '/(tabs)/history' },
    { icon: '🔔', label: 'Notifications', route: '/notifications' },
    { icon: '🛺', label: 'Dashboard', route: '/(tabs)/' },
  ];

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F']} style={styles.header}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.displayName || user?.email || 'A')[0].toUpperCase()}
            </Text>
          </View>
        </View>
        <Text style={styles.name}>{user?.displayName || 'Courier'}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>🛺 COURIER AGENT</Text>
        </View>
      </LinearGradient>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{todayCount}</Text>
            <Text style={styles.statLabel}>Today's Deliveries</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{formatCurrency(todayEarnings)}</Text>
            <Text style={styles.statLabel}>Today's Earnings</Text>
          </View>
        </View>

        <View style={styles.infoSection}>
          <View style={styles.infoCard}>
            {[
              { label: 'Full Name', value: user?.displayName || 'Not set' },
              { label: 'Email', value: user?.email || 'Not set' },
              { label: 'Phone', value: user?.phoneNumber || 'Not set' },
              { label: 'Role', value: 'Courier Agent' },
            ].map((item) => (
              <View key={item.label} style={styles.infoRow}>
                <Text style={styles.infoLabel}>{item.label}</Text>
                <Text style={styles.infoValue}>{item.value}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.menuSection}>
          <Text style={styles.menuTitle}>Quick Links</Text>
          {menuItems.map((item) => (
            <TouchableOpacity
              key={item.label}
              style={styles.menuItem}
              onPress={() => router.push(item.route as any)}
              activeOpacity={0.8}
            >
              <Text style={styles.menuIcon}>{item.icon}</Text>
              <Text style={styles.menuLabel}>{item.label}</Text>
              <Text style={styles.menuChevron}>›</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.logoutSection}>
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
          <Text style={styles.version}>EataLyft Courier v1.0.0</Text>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 60, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl, alignItems: 'center', gap: 8 },
  avatarWrap: { marginBottom: 4 },
  avatar: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: Colors.primary,
  },
  avatarText: { ...Fonts.extrabold, fontSize: 36, color: Colors.primary },
  name: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  email: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  roleBadge: {
    backgroundColor: Colors.primary + '22', borderWidth: 1, borderColor: Colors.primary + '55',
    borderRadius: BorderRadius.full, paddingHorizontal: 16, paddingVertical: 6,
  },
  roleText: { ...Fonts.bold, fontSize: 12, color: Colors.primary, letterSpacing: 1 },
  statsRow: { flexDirection: 'row', gap: 10, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  statCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  statValue: { ...Fonts.extrabold, fontSize: 18, color: Colors.white },
  statLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
  infoSection: { padding: Spacing.lg },
  infoCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    borderWidth: 1, borderColor: Colors.border, overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', padding: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  infoLabel: { ...Fonts.regular, fontSize: 14, color: Colors.textMuted },
  infoValue: { ...Fonts.semibold, fontSize: 14, color: Colors.white, maxWidth: '60%', textAlign: 'right' },
  menuSection: { paddingHorizontal: Spacing.lg, marginBottom: Spacing.md },
  menuTitle: { ...Fonts.bold, fontSize: 16, color: Colors.white, marginBottom: 10 },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  menuIcon: { fontSize: 20, width: 28, textAlign: 'center' },
  menuLabel: { ...Fonts.semibold, fontSize: 14, color: Colors.white, flex: 1 },
  menuChevron: { ...Fonts.bold, fontSize: 20, color: Colors.textMuted },
  logoutSection: { paddingHorizontal: Spacing.lg, alignItems: 'center', gap: 12 },
  logoutBtn: {
    width: '100%', borderWidth: 1.5, borderColor: Colors.error,
    borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  logoutText: { ...Fonts.bold, color: Colors.error, fontSize: 15 },
  version: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
});
