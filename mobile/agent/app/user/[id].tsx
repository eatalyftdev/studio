import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { doc, getDoc, updateDoc, serverTimestamp, collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { UserProfile, Ride, FoodOrder } from '../../../shared/types';

export default function UserDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [rides, setRides] = useState<Ride[]>([]);
  const [orders, setOrders] = useState<FoodOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        const [userSnap, ridesSnap, ordersSnap] = await Promise.all([
          getDoc(doc(db, 'users', id)),
          getDocs(query(collection(db, 'rides'), where('userId', '==', id), orderBy('createdAt', 'desc'), limit(10))),
          getDocs(query(collection(db, 'food_orders'), where('userId', '==', id), orderBy('createdAt', 'desc'), limit(10))),
        ]);
        if (userSnap.exists()) setUser({ uid: userSnap.id, ...userSnap.data() } as UserProfile);
        setRides(ridesSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Ride)));
        setOrders(ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() } as FoodOrder)));
      } catch (e) {
        console.warn('[Agent] User load error:', e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const handleStatusChange = async (newStatus: string) => {
    if (!id) return;
    Alert.alert(
      'Update User Status',
      `Set user status to "${newStatus}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            setProcessing(true);
            try {
              await updateDoc(doc(db, 'users', id), { status: newStatus, updatedAt: serverTimestamp() });
              setUser((prev) => prev ? { ...prev, status: newStatus } as any : prev);
              Alert.alert('Done', `User status updated to ${newStatus}.`);
            } catch (e: any) {
              Alert.alert('Error', e.message);
            } finally {
              setProcessing(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>User not found.</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLink}>← Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const currentStatus = (user as any).status || 'active';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>User Detail</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(user.displayName || user.email || '?')[0].toUpperCase()}</Text>
          </View>
          <Text style={styles.displayName}>{user.displayName || 'No Name'}</Text>
          <Text style={styles.email}>{user.email}</Text>
          {user.phoneNumber && <Text style={styles.phone}>📞 {user.phoneNumber}</Text>}
          <View style={[styles.roleBadge, { backgroundColor: Colors.info + '22' }]}>
            <Text style={[styles.roleText, { color: Colors.info }]}>{user.role.toUpperCase()}</Text>
          </View>
          <View style={[styles.statusBadge, {
            backgroundColor: currentStatus === 'active' ? Colors.success + '22' : Colors.error + '22',
          }]}>
            <Text style={[styles.statusText, {
              color: currentStatus === 'active' ? Colors.success : Colors.error,
            }]}>
              ● {currentStatus.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Actions</Text>
          <View style={styles.actionsRow}>
            {currentStatus !== 'active' && (
              <TouchableOpacity style={styles.activateBtn} onPress={() => handleStatusChange('active')} disabled={processing}>
                {processing ? <ActivityIndicator color={Colors.white} size="small" /> : <Text style={styles.activateBtnText}>✓ Activate</Text>}
              </TouchableOpacity>
            )}
            {currentStatus !== 'suspended' && (
              <TouchableOpacity style={styles.suspendBtn} onPress={() => handleStatusChange('suspended')} disabled={processing}>
                {processing ? <ActivityIndicator color={Colors.white} size="small" /> : <Text style={styles.suspendBtnText}>⊘ Suspend</Text>}
              </TouchableOpacity>
            )}
            {currentStatus !== 'rejected' && (
              <TouchableOpacity style={styles.rejectBtn} onPress={() => handleStatusChange('rejected')} disabled={processing}>
                {processing ? <ActivityIndicator color={Colors.white} size="small" /> : <Text style={styles.rejectBtnText}>✕ Reject</Text>}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {rides.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Rides ({rides.length})</Text>
            {rides.map((ride) => (
              <View key={ride.id} style={styles.historyCard}>
                <View style={styles.historyTop}>
                  <Text style={styles.historyId}>#{ride.id.substring(0, 6).toUpperCase()}</Text>
                  <View style={[styles.historyBadge, { backgroundColor: getStatusColor(ride.status) + '22' }]}>
                    <Text style={[styles.historyBadgeText, { color: getStatusColor(ride.status) }]}>
                      {getStatusLabel(ride.status)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.historyAddr} numberOfLines={1}>{ride.pickupAddress} → {ride.dropoffAddress}</Text>
                <Text style={styles.historyMeta}>{formatCurrency(ride.fare)} · {formatDate(ride.createdAt)}</Text>
              </View>
            ))}
          </View>
        )}

        {orders.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent Orders ({orders.length})</Text>
            {orders.map((order) => (
              <View key={order.id} style={styles.historyCard}>
                <View style={styles.historyTop}>
                  <Text style={styles.historyId}>#{order.id.substring(0, 6).toUpperCase()}</Text>
                  <View style={[styles.historyBadge, { backgroundColor: getStatusColor(order.status) + '22' }]}>
                    <Text style={[styles.historyBadgeText, { color: getStatusColor(order.status) }]}>
                      {getStatusLabel(order.status)}
                    </Text>
                  </View>
                </View>
                <Text style={styles.historyAddr} numberOfLines={1}>{order.deliveryAddress}</Text>
                <Text style={styles.historyMeta}>{formatCurrency(order.totalAmount)} · {formatDate(order.createdAt)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  centered: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorText: { ...Fonts.semibold, color: Colors.textSecondary, fontSize: 16 },
  backLink: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  header: {
    paddingTop: 60, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 4,
  },
  backBtn: { marginBottom: 4 },
  backText: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  scroll: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  profileCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: Colors.border, marginBottom: Spacing.md,
  },
  avatar: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { ...Fonts.extrabold, fontSize: 32, color: Colors.primary },
  displayName: { ...Fonts.bold, fontSize: 20, color: Colors.white },
  email: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
  phone: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  roleBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 14, paddingVertical: 5 },
  roleText: { ...Fonts.bold, fontSize: 12 },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 14, paddingVertical: 5 },
  statusText: { ...Fonts.semibold, fontSize: 12 },
  section: { marginBottom: Spacing.md },
  sectionTitle: { ...Fonts.bold, fontSize: 16, color: Colors.white, marginBottom: 10 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  activateBtn: {
    flex: 1, backgroundColor: Colors.success, borderRadius: BorderRadius.xl,
    paddingVertical: 12, alignItems: 'center',
  },
  activateBtnText: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  suspendBtn: {
    flex: 1, backgroundColor: Colors.warning + '22', borderWidth: 1, borderColor: Colors.warning,
    borderRadius: BorderRadius.xl, paddingVertical: 12, alignItems: 'center',
  },
  suspendBtnText: { ...Fonts.bold, fontSize: 13, color: Colors.warning },
  rejectBtn: {
    flex: 1, borderWidth: 1, borderColor: Colors.error,
    borderRadius: BorderRadius.xl, paddingVertical: 12, alignItems: 'center',
  },
  rejectBtnText: { ...Fonts.bold, fontSize: 13, color: Colors.error },
  historyCard: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 8, gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  historyId: { ...Fonts.bold, fontSize: 13, color: Colors.white },
  historyBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 8, paddingVertical: 2 },
  historyBadgeText: { ...Fonts.semibold, fontSize: 10 },
  historyAddr: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  historyMeta: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
});
