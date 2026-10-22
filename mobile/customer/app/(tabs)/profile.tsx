import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { auth } from '../../../shared/firebase';
import { useAuthStore, useNotificationStore } from '../../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { getInitials } from '../../../shared/utils';
import { logoutBoxo } from '../../lib/boxo';
import { useState } from 'react';

const MENU_ITEMS = [
  { icon: '👤', label: 'Edit Profile', route: null },
  { icon: '🪪', label: 'Identity Verification', route: '/kyc/' },
  { icon: '💱', label: 'Currency', route: '/account/currency' },
  { icon: '📍', label: 'Saved Addresses', route: null },
  { icon: '🗂', label: 'My Activity', route: '/history/' },
  { icon: '🏠', label: 'Homes & Rentals', route: '/listings/' },
  { icon: '🏨', label: 'Browse Hotels', route: '/hotel/' },
  { icon: '🔔', label: 'Notifications', route: '/notifications' },
  { icon: '🔐', label: 'Security', route: null },
  { icon: '❓', label: 'Help & Support', route: null },
  { icon: '⭐', label: 'Rate the App', route: null },
  { icon: '📄', label: 'Terms & Privacy', route: null },
  { icon: '🗑', label: 'Delete Account', route: '/account/delete' },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { notifications } = useNotificationStore();
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive',
        onPress: async () => {
          await logoutBoxo();
          await signOut(auth);
          router.replace('/(auth)');
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={styles.profileCard}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{getInitials(user?.displayName || 'U')}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{user?.displayName || 'Customer'}</Text>
            <Text style={styles.profileEmail}>{user?.email}</Text>
            <View style={styles.profileBadge}>
              <Text style={styles.profileBadgeText}>⭐ Premium Member</Text>
            </View>
          </View>
        </View>

        <View style={styles.statsRow}>
          {[
            { label: 'Total Rides', value: '12' },
            { label: 'Orders', value: '8' },
            { label: 'Rating', value: '4.9' },
          ].map((stat) => (
            <View key={stat.label} style={styles.statCard}>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.menuSection}>
          {MENU_ITEMS.map((item, i) => (
            <TouchableOpacity
              key={item.label}
              style={[styles.menuRow, i === MENU_ITEMS.length - 1 && styles.menuRowLast]}
              onPress={() => item.route ? router.push(item.route as any) : null}
              activeOpacity={0.7}
            >
              <Text style={styles.menuIcon}>{item.icon}</Text>
              <Text style={styles.menuLabel}>{item.label}</Text>
              {item.label === 'Notifications' ? (
                <Switch
                  value={notificationsEnabled}
                  onValueChange={setNotificationsEnabled}
                  trackColor={{ false: Colors.border, true: Colors.primary }}
                  thumbColor={Colors.white}
                />
              ) : (
                <Text style={styles.menuArrow}>›</Text>
              )}
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={styles.version}>EataLyft v2.0.4 — EATALYFT PROTOCOL</Text>
        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  profileCard: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg,
  },
  avatarCircle: {
    width: 70, height: 70, borderRadius: 35,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 8, elevation: 4,
  },
  avatarText: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  profileInfo: { flex: 1, gap: 4 },
  profileName: { ...Fonts.bold, fontSize: 20, color: Colors.white },
  profileEmail: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  profileBadge: {
    backgroundColor: Colors.gold + '22', borderRadius: BorderRadius.full,
    paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start',
  },
  profileBadgeText: { ...Fonts.semibold, fontSize: 11, color: Colors.gold },
  statsRow: {
    flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: 10, marginBottom: Spacing.lg,
  },
  statCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, alignItems: 'center', borderWidth: 1, borderColor: Colors.border,
  },
  statValue: { ...Fonts.extrabold, fontSize: 22, color: Colors.primary },
  statLabel: { ...Fonts.regular, fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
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
  menuArrow: { ...Fonts.regular, fontSize: 20, color: Colors.textMuted },
  logoutBtn: {
    marginHorizontal: Spacing.lg, backgroundColor: Colors.error + '22',
    borderRadius: BorderRadius.lg, paddingVertical: 16, alignItems: 'center',
    borderWidth: 1, borderColor: Colors.error + '44', marginBottom: Spacing.md,
  },
  logoutText: { ...Fonts.bold, fontSize: 15, color: Colors.error },
  version: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center' },
});
