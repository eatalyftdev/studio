import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, TextInput, Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { foodApi } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor, getStatusLabel } from '../../../shared/utils';
import { FoodOrder, UserProfile } from '../../../shared/types';

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<FoodOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [agents, setAgents] = useState<UserProfile[]>([]);
  const [agentSearch, setAgentSearch] = useState('');

  useEffect(() => {
    if (!id) return;
    getDoc(doc(db, 'food_orders', id))
      .then((snap) => {
        if (snap.exists()) setOrder({ id: snap.id, ...snap.data() } as FoodOrder);
      })
      .catch(console.warn)
      .finally(() => setLoading(false));
  }, [id]);

  const loadAgents = async () => {
    const snap = await getDocs(query(collection(db, 'users'), where('role', '==', 'agent')));
    setAgents(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserProfile)));
    setAssignModal(true);
  };

  const handleAssign = async (agentId: string, agentName: string) => {
    Alert.alert('Assign Agent', `Assign ${agentName} to this order?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Assign',
        onPress: async () => {
          setAssignModal(false);
          setProcessing(true);
          try {
            await foodApi.adminAssign(id!, agentId);
            setOrder((prev) => prev ? { ...prev, agentId, status: 'out_for_delivery' } : prev);
            Alert.alert('Done', `Order assigned to ${agentName}.`);
          } catch (e: any) {
            Alert.alert('Error', e.message);
          } finally {
            setProcessing(false);
          }
        },
      },
    ]);
  };

  const filteredAgents = agents.filter((a) =>
    !agentSearch.trim() ||
    a.displayName?.toLowerCase().includes(agentSearch.toLowerCase()) ||
    a.email?.toLowerCase().includes(agentSearch.toLowerCase())
  );

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={Colors.primary} /></View>;
  }

  if (!order) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Order not found.</Text>
        <TouchableOpacity onPress={() => router.back()}><Text style={styles.backLink}>← Go back</Text></TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Order Detail</Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(order.status) + '22' }]}>
            <Text style={[styles.statusText, { color: getStatusColor(order.status) }]}>
              {getStatusLabel(order.status)}
            </Text>
          </View>
        </View>
        <Text style={styles.orderId}>#{order.id.substring(0, 8).toUpperCase()}</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delivery Info</Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Delivery Address</Text>
            <Text style={styles.detailValue} numberOfLines={2}>{order.deliveryAddress}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Total Amount</Text>
            <Text style={[styles.detailValue, { color: Colors.success }]}>{formatCurrency(order.totalAmount)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Delivery Fee</Text>
            <Text style={styles.detailValue}>{formatCurrency(order.deliveryFee)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Payment</Text>
            <Text style={[styles.detailValue, {
              color: order.paymentStatus === 'paid' ? Colors.success : Colors.warning,
            }]}>
              {order.paymentStatus.toUpperCase()}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Agent</Text>
            <Text style={styles.detailValue}>{order.agentId ? order.agentId.substring(0, 10) + '...' : 'Not assigned'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Placed At</Text>
            <Text style={styles.detailValue}>{formatDate(order.createdAt)}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Items ({order.items?.length || 0})</Text>
          {order.items?.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.itemQty}>x{item.quantity}</Text>
              <Text style={styles.itemPrice}>{formatCurrency(item.price * item.quantity)}</Text>
            </View>
          ))}
        </View>

        {order.status === 'ready' && !order.agentId && (
          <TouchableOpacity style={styles.assignBtn} onPress={loadAgents} disabled={processing}>
            {processing
              ? <ActivityIndicator color={Colors.white} />
              : <Text style={styles.assignBtnText}>👤 Assign Delivery Agent</Text>
            }
          </TouchableOpacity>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>

      <Modal visible={assignModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Select Agent</Text>
            <TextInput
              style={styles.agentSearch}
              placeholder="Search agent..."
              placeholderTextColor={Colors.textMuted}
              value={agentSearch}
              onChangeText={setAgentSearch}
            />
            <ScrollView>
              {filteredAgents.map((agent) => (
                <TouchableOpacity
                  key={agent.uid}
                  style={styles.agentItem}
                  onPress={() => handleAssign(agent.uid, agent.displayName || agent.email || 'Agent')}
                >
                  <View style={styles.agentAvatar}>
                    <Text style={styles.agentAvatarText}>{(agent.displayName || agent.email || 'A')[0].toUpperCase()}</Text>
                  </View>
                  <View>
                    <Text style={styles.agentName}>{agent.displayName || 'No Name'}</Text>
                    <Text style={styles.agentEmail}>{agent.email}</Text>
                  </View>
                </TouchableOpacity>
              ))}
              {filteredAgents.length === 0 && (
                <Text style={styles.noAgentText}>No agents found.</Text>
              )}
            </ScrollView>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setAssignModal(false)}>
              <Text style={styles.modalCloseBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white },
  statusBadge: { borderRadius: BorderRadius.full, paddingHorizontal: 12, paddingVertical: 5 },
  statusText: { ...Fonts.semibold, fontSize: 12 },
  orderId: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  scroll: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: Colors.border, gap: 10,
  },
  cardTitle: { ...Fonts.bold, fontSize: 16, color: Colors.white, marginBottom: 4 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  detailLabel: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  detailValue: { ...Fonts.semibold, fontSize: 13, color: Colors.white, maxWidth: '60%', textAlign: 'right' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemName: { ...Fonts.regular, fontSize: 13, color: Colors.white, flex: 1 },
  itemQty: { ...Fonts.semibold, fontSize: 12, color: Colors.textMuted },
  itemPrice: { ...Fonts.semibold, fontSize: 13, color: Colors.success },
  assignBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 16, alignItems: 'center',
  },
  assignBtnText: { ...Fonts.bold, color: Colors.white, fontSize: 15 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: Spacing.lg, maxHeight: '70%',
  },
  modalTitle: { ...Fonts.extrabold, fontSize: 20, color: Colors.white, marginBottom: Spacing.md },
  agentSearch: {
    backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, paddingHorizontal: 14, paddingVertical: 10,
    color: Colors.white, fontSize: 14, marginBottom: 10,
  },
  agentItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: Spacing.md, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  agentAvatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center',
  },
  agentAvatarText: { ...Fonts.bold, fontSize: 18, color: Colors.primary },
  agentName: { ...Fonts.semibold, fontSize: 14, color: Colors.white },
  agentEmail: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted },
  noAgentText: { ...Fonts.regular, color: Colors.textMuted, textAlign: 'center', marginTop: 24 },
  modalCloseBtn: {
    marginTop: Spacing.md, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.xl, paddingVertical: 14, alignItems: 'center',
  },
  modalCloseBtnText: { ...Fonts.semibold, color: Colors.textSecondary, fontSize: 15 },
});
