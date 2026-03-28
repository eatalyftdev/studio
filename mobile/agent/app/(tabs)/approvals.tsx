import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  Alert, ActivityIndicator, RefreshControl,
} from 'react-native';
import { collection, query, where, getDocs, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatDate } from '../../../shared/utils';
import { UserProfile } from '../../../shared/types';
import { useRouter } from 'expo-router';

interface PendingUser extends UserProfile {
  status?: string;
  vehicleType?: string;
  licenseNumber?: string;
  idDocumentUrl?: string;
  createdAt?: any;
}

export default function ApprovalsScreen() {
  const router = useRouter();
  const [pendingUsers, setPendingUsers] = useState<PendingUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processing, setProcessing] = useState<string | null>(null);

  const loadPending = async () => {
    try {
      const snap = await getDocs(
        query(collection(db, 'users'), where('status', '==', 'pending_approval'))
      );
      setPendingUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as PendingUser)));
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadPending(); }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPending();
    setRefreshing(false);
  };

  const handleDecision = async (uid: string, approved: boolean) => {
    const action = approved ? 'approve' : 'reject';
    Alert.alert(
      `${approved ? 'Approve' : 'Reject'} Registration`,
      `Are you sure you want to ${action} this registration?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: approved ? 'Approve' : 'Reject',
          style: approved ? 'default' : 'destructive',
          onPress: async () => {
            setProcessing(uid);
            try {
              await updateDoc(doc(db, 'users', uid), {
                status: approved ? 'active' : 'rejected',
                reviewedAt: serverTimestamp(),
              });
              setPendingUsers((prev) => prev.filter((u) => u.uid !== uid));
              Alert.alert('Done', `Registration ${approved ? 'approved' : 'rejected'} successfully.`);
            } catch (e: any) {
              Alert.alert('Error', e.message);
            } finally {
              setProcessing(null);
            }
          },
        },
      ]
    );
  };

  const getRoleIcon = (role: string) => {
    const map: Record<string, string> = { driver: '🚗', vendor: '🍔', handyman: '🔧', nanny: '👶' };
    return map[role] || '👤';
  };

  const renderItem = ({ item }: { item: PendingUser }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.userInfo}>
          <Text style={styles.roleIcon}>{getRoleIcon(item.role)}</Text>
          <View>
            <Text style={styles.userName}>{item.displayName || 'No Name'}</Text>
            <Text style={styles.userEmail}>{item.email}</Text>
            {item.phoneNumber && <Text style={styles.userPhone}>📞 {item.phoneNumber}</Text>}
          </View>
        </View>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>{item.role.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.detailsBox}>
        {item.vehicleType && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Vehicle</Text>
            <Text style={styles.detailValue}>{item.vehicleType}</Text>
          </View>
        )}
        {item.licenseNumber && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>License #</Text>
            <Text style={styles.detailValue}>{item.licenseNumber}</Text>
          </View>
        )}
        {item.createdAt && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Applied</Text>
            <Text style={styles.detailValue}>{formatDate(item.createdAt)}</Text>
          </View>
        )}
      </View>

      {item.idDocumentUrl && (
        <TouchableOpacity style={styles.docBtn} onPress={() => router.push(`/user/${item.uid}` as any)}>
          <Text style={styles.docBtnText}>📄 View ID Documents</Text>
        </TouchableOpacity>
      )}

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.rejectBtn}
          onPress={() => handleDecision(item.uid, false)}
          disabled={processing === item.uid}
        >
          {processing === item.uid
            ? <ActivityIndicator size="small" color={Colors.error} />
            : <Text style={styles.rejectText}>✕ Reject</Text>
          }
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.approveBtn}
          onPress={() => handleDecision(item.uid, true)}
          disabled={processing === item.uid}
        >
          {processing === item.uid
            ? <ActivityIndicator size="small" color={Colors.white} />
            : <Text style={styles.approveText}>✓ Approve</Text>
          }
        </TouchableOpacity>
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading pending approvals...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Approvals</Text>
        <Text style={styles.subtitle}>
          {pendingUsers.length > 0
            ? `${pendingUsers.length} registration${pendingUsers.length > 1 ? 's' : ''} awaiting review`
            : 'All caught up! No pending registrations.'}
        </Text>
      </View>

      <FlatList
        data={pendingUsers}
        keyExtractor={(i) => i.uid}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>✅</Text>
            <Text style={styles.emptyTitle}>All clear!</Text>
            <Text style={styles.emptyText}>No registrations pending review.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  centered: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { ...Fonts.regular, color: Colors.textSecondary },
  header: { paddingTop: 60, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  list: { paddingHorizontal: Spacing.lg, paddingBottom: 100 },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 12, gap: Spacing.md,
    borderWidth: 1, borderColor: Colors.border,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  userInfo: { flexDirection: 'row', gap: 10, alignItems: 'center', flex: 1 },
  roleIcon: { fontSize: 32 },
  userName: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  userEmail: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  userPhone: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  roleBadge: {
    backgroundColor: Colors.primary + '22', borderRadius: BorderRadius.full,
    paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: Colors.primary + '44',
  },
  roleText: { ...Fonts.bold, fontSize: 11, color: Colors.primary },
  detailsBox: {
    backgroundColor: Colors.background, borderRadius: BorderRadius.md, padding: 12, gap: 6,
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  detailLabel: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  detailValue: { ...Fonts.semibold, fontSize: 12, color: Colors.white },
  docBtn: {
    backgroundColor: Colors.info + '22', borderRadius: BorderRadius.md,
    paddingVertical: 10, alignItems: 'center',
  },
  docBtnText: { ...Fonts.semibold, fontSize: 13, color: Colors.info },
  actions: { flexDirection: 'row', gap: 10 },
  rejectBtn: {
    flex: 1, borderWidth: 1.5, borderColor: Colors.error,
    borderRadius: BorderRadius.xl, paddingVertical: 14, alignItems: 'center',
  },
  rejectText: { ...Fonts.bold, fontSize: 14, color: Colors.error },
  approveBtn: {
    flex: 2, backgroundColor: Colors.success,
    borderRadius: BorderRadius.xl, paddingVertical: 14, alignItems: 'center',
  },
  approveText: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  emptyState: { alignItems: 'center', marginTop: 80, gap: 10 },
  emptyIcon: { fontSize: 56 },
  emptyTitle: { ...Fonts.bold, fontSize: 22, color: Colors.white },
  emptyText: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
});
