import { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Alert, ActivityIndicator, Switch,
} from 'react-native';
import { useRouter } from 'expo-router';
import { signOut } from 'firebase/auth';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../../../shared/firebase';
import { useAuthStore, useAgentStore } from '../../../shared/store';
import { disconnectSocket } from '../../../shared/socket';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { HapticButton } from '../../../shared/components';

function formatCurrency(amount: number) {
  return `${Math.round(amount).toLocaleString()} XAF`;
}

export default function AgentProfileScreen() {
  const { user } = useAuthStore();
  const { isOnline, setOnline, todayCount, todayEarnings } = useAgentStore();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const toggleOnline = async (value: boolean) => {
    if (!user?.uid) return;
    setOnline(value);
    await updateDoc(doc(db, 'delivery_agents', user.uid), {
      isOnline: value,
      lastSeen: serverTimestamp(),
    });
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          setSigningOut(true);
          try {
            if (user?.uid) {
              await updateDoc(doc(db, 'delivery_agents', user.uid), {
                isOnline: false,
                lastSeen: serverTimestamp(),
              });
            }
            disconnectSocket();
            await signOut(auth);
            router.replace('/(auth)' as any);
          } catch (e: any) {
            Alert.alert('Error', e.message || 'Sign out failed.');
          } finally {
            setSigningOut(false);
          }
        },
      },
    ]);
  };

  const avatarLetter = (user?.displayName || user?.email || 'A').charAt(0).toUpperCase();
  const agentEarnings = Math.round(todayEarnings * 0.75);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

      {/* Avatar + Identity */}
      <View style={styles.avatarSection}>
        <View style={styles.avatar}>
          <Text style={styles.avatarLetter}>{avatarLetter}</Text>
        </View>
        <Text style={styles.name}>{user?.displayName || 'Courier Agent'}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={styles.rolePill}>
          <Text style={styles.rolePillText}>🛺 Courier Agent</Text>
        </View>
      </View>

      {/* Online / Offline Toggle */}
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <View style={styles.cardLeft}>
            <Text style={styles.cardTitle}>Availability</Text>
            <Text style={[styles.cardSubtitle, { color: isOnline ? Colors.success : Colors.textMuted }]}>
              {isOnline ? '● Online — receiving deliveries' : '● Offline — not receiving deliveries'}
            </Text>
          </View>
          <Switch
            value={isOnline}
            onValueChange={toggleOnline}
            trackColor={{ false: Colors.border, true: Colors.success + '99' }}
            thumbColor={isOnline ? Colors.success : Colors.textMuted}
          />
        </View>
      </View>

      {/* Today's Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statIcon}>📦</Text>
          <Text style={styles.statValue}>{todayCount}</Text>
          <Text style={styles.statLabel}>Today's Deliveries</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statIcon}>💰</Text>
          <Text style={styles.statValue}>{formatCurrency(agentEarnings)}</Text>
          <Text style={styles.statLabel}>Today's Earnings (75%)</Text>
        </View>
      </View>

      {/* Navigation Menu */}
      <View style={styles.menuSection}>
        <Text style={styles.sectionLabel}>QUICK LINKS</Text>
        {[
          { icon: '📦', label: 'Active Deliveries', route: '/(tabs)/deliveries' },
          { icon: '📋', label: 'Delivery History', route: '/(tabs)/history' },
          { icon: '🔔', label: 'Notifications', route: '/notifications' },
        ].map((item) => (
          <TouchableOpacity
            key={item.label}
            style={styles.menuRow}
            onPress={() => router.push(item.route as any)}
            activeOpacity={0.75}
          >
            <Text style={styles.menuIcon}>{item.icon}</Text>
            <Text style={styles.menuLabel}>{item.label}</Text>
            <Text style={styles.menuChevron}>›</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Account Info */}
      <View style={styles.menuSection}>
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        {[
          { label: 'Full Name', value: user?.displayName || '—' },
          { label: 'Email', value: user?.email || '—' },
          { label: 'Phone', value: user?.phoneNumber || '—' },
          { label: 'Role', value: 'Courier Agent' },
          { label: 'Account ID', value: user?.uid ? `${user.uid.substring(0, 12)}…` : '—' },
        ].map((item) => (
          <View key={item.label} style={styles.infoRow}>
            <Text style={styles.infoLabel}>{item.label}</Text>
            <Text style={styles.infoValue} numberOfLines={1}>{item.value}</Text>
          </View>
        ))}
      </View>

      <HapticButton
        haptic="medium"
        style={{ marginHorizontal: Spacing.lg, marginTop: Spacing.md, backgroundColor: Colors.success, borderRadius: BorderRadius.xl, paddingVertical: 14, alignItems: 'center' } as any}
        onPress={() => router.push('/payout' as any)}
      >
        <Text style={{ ...Fonts.bold, color: Colors.white, fontSize: 15 }}>💸 Request payout</Text>
      </HapticButton>

      {/* Sign Out */}
      <TouchableOpacity
        style={[styles.signOutBtn, signingOut && styles.signOutBtnDisabled]}
        onPress={handleSignOut}
        disabled={signingOut}
        activeOpacity={0.8}
      >
        {signingOut
          ? <ActivityIndicator color={Colors.error} size="small" />
          : <Text style={styles.signOutText}>Sign Out</Text>
        }
      </TouchableOpacity>

      <Text style={styles.version}>EataLyft Courier v1.0.0</Text>

      <View style={{ height: 60 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: 40 },

  avatarSection: { alignItems: 'center', gap: 8, marginBottom: Spacing.lg },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: Colors.primary + '22',
    borderWidth: 3, borderColor: Colors.primary + '55',
    alignItems: 'center', justifyContent: 'center',
  },
  avatarLetter: { ...Fonts.extrabold, fontSize: 38, color: Colors.primary },
  name: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  email: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  rolePill: {
    backgroundColor: Colors.primary + '18',
    borderWidth: 1, borderColor: Colors.primary + '44',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5,
  },
  rolePillText: { ...Fonts.semibold, fontSize: 13, color: Colors.primary },

  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.md, marginBottom: Spacing.md,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardLeft: { flex: 1, gap: 4, marginRight: 12 },
  cardTitle: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  cardSubtitle: { ...Fonts.regular, fontSize: 13 },

  statsRow: { flexDirection: 'row', gap: 10, marginBottom: Spacing.md },
  statCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    borderWidth: 1, borderColor: Colors.border,
    padding: Spacing.md, alignItems: 'center', gap: 4,
  },
  statIcon: { fontSize: 22 },
  statValue: { ...Fonts.extrabold, fontSize: 18, color: Colors.white },
  statLabel: { ...Fonts.regular, fontSize: 10, color: Colors.textMuted, textAlign: 'center' },

  menuSection: { marginBottom: Spacing.md, gap: 4 },
  sectionLabel: {
    ...Fonts.bold, fontSize: 11, color: Colors.textMuted,
    letterSpacing: 1.4, marginBottom: 6,
  },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
  },
  menuIcon: { fontSize: 20, width: 28, textAlign: 'center' },
  menuLabel: { ...Fonts.semibold, fontSize: 15, color: Colors.white, flex: 1 },
  menuChevron: { ...Fonts.bold, fontSize: 22, color: Colors.textMuted },

  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
  },
  infoLabel: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  infoValue: { ...Fonts.semibold, fontSize: 13, color: Colors.white, maxWidth: '55%', textAlign: 'right' },

  signOutBtn: {
    borderWidth: 1.5, borderColor: Colors.error,
    borderRadius: BorderRadius.xl, paddingVertical: 16,
    alignItems: 'center', marginTop: Spacing.md,
  },
  signOutBtnDisabled: { opacity: 0.6 },
  signOutText: { ...Fonts.bold, fontSize: 15, color: Colors.error },

  version: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted, textAlign: 'center', marginTop: 16 },
});
