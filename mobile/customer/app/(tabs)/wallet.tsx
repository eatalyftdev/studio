import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  TextInput, Alert, ActivityIndicator, Modal, ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { doc, onSnapshot, collection, addDoc, serverTimestamp, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '../../../shared/firebase';
import { useAuthStore, useWalletStore } from '../../../shared/store';
import { paymentApi, ApiError } from '../../../shared/api';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { formatCurrency, formatDate, getStatusColor } from '../../../shared/utils';
import { Transaction } from '../../../shared/types';

const QUICK_AMOUNTS = [1000, 2000, 5000, 10000, 20000, 50000];

export default function WalletScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { wallet, setWallet } = useWalletStore();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [topupModal, setTopupModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [mobileService, setMobileService] = useState<'MTN' | 'ORANGE'>('MTN');
  const [topupLoading, setTopupLoading] = useState(false);
  const topupUnsubRef = useRef<(() => void) | null>(null);

  useEffect(() => () => { topupUnsubRef.current?.(); }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = onSnapshot(doc(db, 'wallets', user.uid), (snap) => {
      if (snap.exists()) setWallet({ userId: user.uid, ...snap.data() } as any);
      setLoading(false);
    });
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(q, (snap) => {
      setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Transaction)));
    });
    return () => unsub();
  }, [user?.uid]);

  const handleTopUp = async () => {
    const amount = parseInt(topupAmount);
    if (!amount || amount < 100) { Alert.alert('Invalid Amount', 'Minimum top-up is 100 FCFA.'); return; }
    if (!phone.trim()) { Alert.alert('Phone Required', 'Enter your mobile money number.'); return; }
    setTopupLoading(true);
    try {
      // The initiate endpoint resolves the payment manifest from Firestore, so
      // the payment_requests doc must exist first (mirrors the web settle and
      // checkout flows) — a fabricated id would 404 'Payment manifest not found'.
      const requestRef = await addDoc(collection(db, 'payment_requests'), {
        userId: user!.uid,
        amount,
        type: 'TOPUP',
        status: 'PENDING',
        details: 'Wallet Top-Up',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const res = await paymentApi.initiate({
        paymentRequestId: requestRef.id,
        phoneNumber: phone.trim(),
        service: mobileService,
      });
      Alert.alert('Success', 'Top-up initiated. Check your phone to confirm.');
      setTopupModal(false);
      setTopupAmount('');
      setPhone('');

      // Listen for the final SUCCESS/FAILED status from the webhook (parity
      // with the web settle/checkout flows). The live microservice path updates
      // transactions/{trxID}; the main-app webhook also writes
      // payment_requests/{id}. Dedupe so the first final status wins.
      const txId = res.trxID || res.reference;
      let resolved = false;
      const finish = (ok: boolean, reason?: string) => {
        if (resolved) return;
        resolved = true;
        topupUnsubRef.current?.();
        if (ok) {
          Alert.alert('Top-up Successful', 'Your wallet has been credited.');
        } else {
          Alert.alert('Top-up Failed', reason || 'The payment was not completed. Please try again.');
        }
      };
      const unsubs: Array<() => void> = [];
      if (txId) {
        unsubs.push(onSnapshot(doc(db, 'transactions', txId), (snap) => {
          const s = snap.data()?.status;
          if (s === 'success') finish(true);
          else if (s === 'failed') finish(false, snap.data()?.message);
        }));
      }
      unsubs.push(onSnapshot(doc(db, 'payment_requests', requestRef.id), (snap) => {
        const st = snap.data()?.status;
        if (st === 'SUCCESS') finish(true);
        else if (st === 'FAILED') finish(false, snap.data()?.failureReason);
      }));
      topupUnsubRef.current = () => unsubs.forEach((u) => u());
    } catch (e: any) {
      // ApiError carries the backend code plus a friendly message — surface the
      // specific reason (INSUFFICIENT_FUNDS, USER_CANCELLED, TIMEOUT, …) instead
      // of a generic failure. Keep the modal open so the user can retry.
      const code = e instanceof ApiError ? e.code : undefined;
      const title =
        code === 'INSUFFICIENT_FUNDS' ? 'Insufficient Balance'
        : code === 'INVALID_PHONE' ? 'Invalid Phone Number'
        : 'Top-up Failed';
      Alert.alert(title, e.message || 'Please try again.');
    } finally {
      setTopupLoading(false);
    }
  };

  if (loading) return (
    <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={Colors.primary} size="large" />
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>EataPay Wallet</Text>
        <Text style={styles.subtitle}>Your digital money</Text>
      </View>

      <LinearGradient colors={['#DC2626', '#991B1B']} style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Available Balance</Text>
        <Text style={styles.balanceAmount}>{formatCurrency(wallet?.balance || 0)}</Text>
        <View style={styles.balanceActions}>
          <TouchableOpacity style={styles.balanceAction} onPress={() => setTopupModal(true)}>
            <Text style={styles.balanceActionIcon}>➕</Text>
            <Text style={styles.balanceActionText}>Top Up</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.balanceAction} onPress={() => router.push('/wallet/send' as never)}>
            <Text style={styles.balanceActionIcon}>↑</Text>
            <Text style={styles.balanceActionText}>Send</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.balanceAction} onPress={() => router.push('/history/' as never)}>
            <Text style={styles.balanceActionIcon}>📋</Text>
            <Text style={styles.balanceActionText}>History</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.balanceAction} onPress={() => router.push('/wallet/convert' as never)}>
            <Text style={styles.balanceActionIcon}>💱</Text>
            <Text style={styles.balanceActionText}>Convert</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <View style={styles.transactionsSection}>
        <Text style={styles.transactionsTitle}>Recent Transactions</Text>
        {transactions.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>💳</Text>
            <Text style={styles.emptyText}>No transactions yet</Text>
          </View>
        ) : (
          <FlatList
            data={transactions}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            renderItem={({ item: t }) => (
              <View style={styles.transactionRow}>
                <View style={[styles.txIcon, { backgroundColor: t.type === 'credit' ? Colors.success + '22' : Colors.error + '22' }]}>
                  <Text style={styles.txIconText}>{t.type === 'credit' ? '↓' : '↑'}</Text>
                </View>
                <View style={styles.txInfo}>
                  <Text style={styles.txDescription}>{t.description}</Text>
                  <Text style={styles.txDate}>{formatDate(t.createdAt)}</Text>
                </View>
                <View style={styles.txRight}>
                  <Text style={[styles.txAmount, { color: t.type === 'credit' ? Colors.success : Colors.error }]}>
                    {t.type === 'credit' ? '+' : '-'}{formatCurrency(t.amount)}
                  </Text>
                  <Text style={[styles.txStatus, { color: getStatusColor(t.status) }]}>{t.status}</Text>
                </View>
              </View>
            )}
          />
        )}
      </View>

      <Modal visible={topupModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Top Up Wallet</Text>
            <Text style={styles.modalSubtitle}>Add funds via Mobile Money</Text>

            <Text style={styles.modalLabel}>Amount (FCFA)</Text>
            <View style={styles.quickAmounts}>
              {QUICK_AMOUNTS.map((a) => (
                <TouchableOpacity
                  key={a}
                  style={[styles.quickChip, topupAmount === String(a) && styles.quickChipActive]}
                  onPress={() => setTopupAmount(String(a))}
                >
                  <Text style={[styles.quickChipText, topupAmount === String(a) && styles.quickChipTextActive]}>
                    {formatCurrency(a)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="Or enter custom amount"
              placeholderTextColor={Colors.textMuted}
              value={topupAmount}
              onChangeText={setTopupAmount}
              keyboardType="numeric"
            />

            <Text style={styles.modalLabel}>Service</Text>
            <View style={styles.serviceRow}>
              {(['MTN', 'ORANGE'] as const).map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.serviceChip, mobileService === s && styles.serviceChipActive]}
                  onPress={() => setMobileService(s)}
                >
                  <Text style={styles.serviceChipText}>{s === 'MTN' ? '📱 MTN MoMo' : '🟠 Orange Money'}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.modalLabel}>Mobile Money Number</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="+237 6XX XXX XXX"
              placeholderTextColor={Colors.textMuted}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            <TouchableOpacity
              style={[styles.topupBtn, topupLoading && styles.topupBtnDisabled]}
              onPress={handleTopUp}
              disabled={topupLoading}
            >
              {topupLoading
                ? <ActivityIndicator color={Colors.white} />
                : <Text style={styles.topupBtnText}>Proceed to Pay</Text>
              }
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelBtn} onPress={() => setTopupModal(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 4 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  subtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary },
  balanceCard: {
    marginHorizontal: Spacing.lg, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, gap: 4, marginBottom: Spacing.md,
  },
  balanceLabel: { ...Fonts.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  balanceAmount: { ...Fonts.extrabold, fontSize: 36, color: Colors.white },
  balanceActions: { flexDirection: 'row', gap: Spacing.lg, marginTop: Spacing.md },
  balanceAction: { alignItems: 'center', gap: 4 },
  balanceActionIcon: { fontSize: 20, color: Colors.white },
  balanceActionText: { ...Fonts.medium, fontSize: 11, color: 'rgba(255,255,255,0.9)' },
  transactionsSection: { flex: 1, paddingHorizontal: Spacing.lg },
  transactionsTitle: { ...Fonts.bold, fontSize: 17, color: Colors.white, marginBottom: Spacing.md },
  emptyState: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyIcon: { fontSize: 48 },
  emptyText: { ...Fonts.semibold, fontSize: 15, color: Colors.textSecondary },
  transactionRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  txIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  txIconText: { fontSize: 18 },
  txInfo: { flex: 1, gap: 2 },
  txDescription: { ...Fonts.medium, fontSize: 13, color: Colors.white },
  txDate: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  txRight: { alignItems: 'flex-end', gap: 2 },
  txAmount: { ...Fonts.bold, fontSize: 14 },
  txStatus: { ...Fonts.regular, fontSize: 11 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: Colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: Spacing.lg, gap: Spacing.md, paddingBottom: 40,
  },
  modalTitle: { ...Fonts.extrabold, fontSize: 22, color: Colors.white },
  modalSubtitle: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary, marginTop: -8 },
  modalLabel: { ...Fonts.semibold, fontSize: 13, color: Colors.textSecondary, marginBottom: -4 },
  quickAmounts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    backgroundColor: Colors.surfaceLight, borderRadius: BorderRadius.md,
    paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: Colors.border,
  },
  quickChipActive: { backgroundColor: Colors.primary + '22', borderColor: Colors.primary },
  quickChipText: { ...Fonts.medium, fontSize: 12, color: Colors.textSecondary },
  quickChipTextActive: { color: Colors.primary },
  modalInput: {
    backgroundColor: Colors.background, borderWidth: 1, borderColor: Colors.border,
    borderRadius: BorderRadius.md, paddingHorizontal: 14, paddingVertical: 12,
    color: Colors.white, fontSize: 15,
  },
  serviceRow: { flexDirection: 'row', gap: 10 },
  serviceChip: {
    flex: 1, backgroundColor: Colors.surfaceLight, borderRadius: BorderRadius.md,
    paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: Colors.border,
  },
  serviceChipActive: { borderColor: Colors.primary, backgroundColor: Colors.primary + '15' },
  serviceChipText: { ...Fonts.medium, fontSize: 13, color: Colors.white },
  topupBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 16, alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  topupBtnDisabled: { opacity: 0.7 },
  topupBtnText: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  cancelBtn: { alignItems: 'center', paddingVertical: 8 },
  cancelText: { ...Fonts.medium, fontSize: 15, color: Colors.textSecondary },
});
