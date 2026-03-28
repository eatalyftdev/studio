import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { collection, query, where, getDocs, doc, updateDoc, serverTimestamp, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useRouter } from 'expo-router';
import { UserProfile } from '../../../shared/types';

const ROLES = ['all', 'user', 'driver', 'vendor', 'agent'];

export default function UsersScreen() {
  const router = useRouter();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');
  const [loaded, setLoaded] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      let q = selectedRole === 'all'
        ? query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100))
        : query(collection(db, 'users'), where('role', '==', selectedRole), orderBy('createdAt', 'desc'), limit(100));
      const snap = await getDocs(q);
      setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserProfile)));
      setLoaded(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, [selectedRole]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadUsers();
    setRefreshing(false);
  };

  const handleSuspend = async (uid: string, suspended: boolean) => {
    Alert.alert(
      suspended ? 'Unsuspend User' : 'Suspend User',
      `Are you sure you want to ${suspended ? 'unsuspend' : 'suspend'} this user?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm', style: suspended ? 'default' : 'destructive',
          onPress: async () => {
            try {
              await updateDoc(doc(db, 'users', uid), {
                suspended: !suspended, updatedAt: serverTimestamp(),
              });
              setUsers((prev) =>
                prev.map((u) => u.uid === uid ? { ...u, suspended: !suspended } as any : u)
              );
            } catch (e: any) {
              Alert.alert('Error', e.message);
            }
          },
        },
      ]
    );
  };

  const filtered = users.filter((u) =>
    !search.trim() ||
    u.displayName?.toLowerCase().includes(search.toLowerCase()) ||
    u.email?.toLowerCase().includes(search.toLowerCase()) ||
    u.phoneNumber?.includes(search)
  );

  const getRoleColor = (role: string) => {
    const map: Record<string, string> = {
      user: Colors.info, driver: Colors.success, vendor: Colors.gold,
      agent: Colors.primary, handyman: Colors.warning,
    };
    return map[role] || Colors.textSecondary;
  };

  const renderUser = ({ item }: { item: UserProfile }) => (
    <TouchableOpacity
      style={styles.userCard}
      onPress={() => router.push(`/user/${item.uid}` as any)}
      activeOpacity={0.85}
    >
      <View style={styles.userAvatar}>
        <Text style={styles.avatarText}>{(item.displayName || item.email || '?')[0].toUpperCase()}</Text>
      </View>
      <View style={styles.userInfo}>
        <Text style={styles.userName} numberOfLines={1}>{item.displayName || 'No Name'}</Text>
        <Text style={styles.userEmail} numberOfLines={1}>{item.email}</Text>
        {item.phoneNumber && <Text style={styles.userPhone}>{item.phoneNumber}</Text>}
      </View>
      <View style={styles.userRight}>
        <View style={[styles.roleBadge, { backgroundColor: getRoleColor(item.role) + '22' }]}>
          <Text style={[styles.roleText, { color: getRoleColor(item.role) }]}>{item.role}</Text>
        </View>
        <TouchableOpacity
          style={[styles.suspendBtn, (item as any).suspended && styles.unsuspendBtn]}
          onPress={() => handleSuspend(item.uid, !!(item as any).suspended)}
        >
          <Text style={styles.suspendText}>{(item as any).suspended ? 'Unsuspend' : 'Suspend'}</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>User Management</Text>
        <Text style={styles.subtitle}>Search, view, and manage all platform users</Text>
      </View>

      <View style={styles.searchBar}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, email, or phone..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Text style={styles.clearIcon}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.roleFilter}>
        {ROLES.map((role) => (
          <TouchableOpacity
            key={role}
            style={[styles.filterChip, selectedRole === role && styles.filterChipActive]}
            onPress={() => { setSelectedRole(role); setLoaded(false); }}
          >
            <Text style={[styles.filterText, selectedRole === role && styles.filterTextActive]}>
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {!loaded ? (
        <TouchableOpacity style={styles.loadBtn} onPress={loadUsers} disabled={loading}>
          {loading
            ? <ActivityIndicator color={Colors.white} />
            : <Text style={styles.loadBtnText}>Load Users</Text>
          }
        </TouchableOpacity>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.uid}
          renderItem={renderUser}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No users found.</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 60, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, marginHorizontal: Spacing.lg,
    paddingHorizontal: 14, paddingVertical: 10, marginBottom: 10,
  },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, color: Colors.white, fontSize: 14 },
  clearIcon: { color: Colors.textMuted, fontSize: 16, paddingHorizontal: 4 },
  roleFilter: { flexDirection: 'row', paddingHorizontal: Spacing.lg, gap: 8, marginBottom: 12 },
  filterChip: {
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: BorderRadius.full, borderWidth: 1, borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterText: { ...Fonts.semibold, fontSize: 12, color: Colors.textMuted },
  filterTextActive: { color: Colors.white },
  loadBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 16, alignItems: 'center', marginHorizontal: Spacing.lg, marginTop: 20,
  },
  loadBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 15 },
  list: { paddingHorizontal: Spacing.lg, paddingBottom: 100 },
  userCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 8, borderWidth: 1, borderColor: Colors.border,
  },
  userAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { ...Fonts.bold, fontSize: 18, color: Colors.primary },
  userInfo: { flex: 1, gap: 2 },
  userName: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  userEmail: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  userPhone: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  userRight: { alignItems: 'flex-end', gap: 6 },
  roleBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 10, paddingVertical: 3 },
  roleText: { ...Fonts.semibold, fontSize: 11 },
  suspendBtn: {
    backgroundColor: Colors.error + '22', borderRadius: BorderRadius.sm,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  unsuspendBtn: { backgroundColor: Colors.success + '22' },
  suspendText: { ...Fonts.semibold, fontSize: 11, color: Colors.error },
  emptyText: { ...Fonts.regular, color: Colors.textMuted, textAlign: 'center', marginTop: 40 },
});
