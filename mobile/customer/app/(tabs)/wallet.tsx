import { useSafeAreaInsets } from 'react-native-safe-area-context';
/**
 * EataLyft Customer App — Wallet Screen (Fintech UI Kit Design)
 * Based on Wallet.png from Fintech App UI Kit (Community)
 * Uses EataTokens, FintechInput, ErrorBanner, Skeleton, HapticButton, LinearGradient
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  Image,
  SafeAreaView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { doc, onSnapshot, collection, addDoc, serverTimestamp, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '@shared/firebase';
import { useAuthStore, useWalletStore } from '@shared/store';
import { paymentApi, ApiError } from '@shared/api';
import { EataTokens } from '@theme/tokens';
import { formatCurrency, formatDate, getStatusColor } from '@shared/utils';
import { Transaction } from '@shared/types';
import { FintechInput, ErrorBanner, triggerErrorFeedback, triggerTapFeedback } from '../../../components/ui/FintechFeedback';
import { Skeleton, SkeletonRow } from '@shared/components/Skeleton';
import { HapticButton } from '@shared/components/HapticButton';
import { EmptyState } from '@shared/components/EmptyState';

const QUICK_AMOUNTS = [1000, 2000, 5000, 10000, 20000, 50000];
const MOBILE_SERVICES = ['MTN', 'ORANGE'] as const;

export default function WalletScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { wallet, setWallet } = useWalletStore();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [topupModal, setTopupModal] = useState(false);
  const [topupAmount, setTopupAmount] = useState('');
  const [topupAmountError, setTopupAmountError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [mobileService, setMobileService] = useState<'MTN' | 'ORANGE'>('MTN');
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupError, setTopupError] = useState<string | null>(null);
  const topupUnsubRef = useRef<(() => void) | null>(null);
  const firstName = user?.displayName?.split(' ')[0] || 'User';

  const loadData = useCallback(async () => {
    if (!user?.uid) return;
    try {
      setLoading(true);
      const walletUnsub = onSnapshot(doc(db, 'wallets', user.uid), (snap) => {
        if (snap.exists()) setWallet({ userId: user.uid, ...snap.data() } as any);
      });
      const q = query(
        collection(db, 'transactions'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(30)
      );
      const txUnsub = onSnapshot(q, (snap) => {
        setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Transaction)));
        setLoading(false);
        setRefreshing(false);
      });
      return () => {
        walletUnsub();
        txUnsub();
      };
    } catch {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.uid]);

  useEffect(() => {
    const cleanup = loadData();
    return () => { (cleanup as any)?.(); topupUnsubRef.current?.(); };
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const validateTopup = (): boolean => {
    let valid = true;
    const amount = parseInt(topupAmount);
    if (!amount || amount < 100) {
      setTopupAmountError('Minimum top-up is 100 FCFA');
      valid = false;
    } else {
      setTopupAmountError(null);
    }
    if (!phone.trim()) {
      setPhoneError('Enter your mobile money number');
      valid = false;
    } else if (!/^\+?237\s?[0-9]{9}$/.test(phone.replace(/\s/g, ''))) {
      setPhoneError('Invalid Cameroon phone format');
      valid = false;
    } else {
      setPhoneError(null);
    }
    return valid;
  };

  const handleTopUp = async () => {
    if (!validateTopup()) {
      triggerErrorFeedback();
      return;
    }
    triggerTapFeedback();
    setTopupLoading(true);
    setTopupError(null);
    try {
      const amount = parseInt(topupAmount);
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

      setTopupModal(false);
      setTopupAmount('');
      setPhone('');
      setTopupAmountError(null);
      setPhoneError(null);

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
      triggerErrorFeedback();
      const code = e instanceof ApiError ? e.code : undefined;
      const title =
        code === 'INSUFFICIENT_FUNDS' ? 'Insufficient Balance'
        : code === 'INVALID_PHONE' ? 'Invalid Phone Number'
        : 'Top-up Failed';
      setTopupError(e.message || 'Please try again.');
      Alert.alert(title, e.message || 'Please try again.');
    } finally {
      setTopupLoading(false);
    }
  };

  const handleQuickAmount = (amount: number) => {
    triggerTapFeedback();
    setTopupAmount(String(amount));
    setTopupAmountError(null);
  };

  const renderTransaction = ({ item: t }: { item: Transaction }) => (
    <TouchableOpacity
      style={styles.transactionRow}
      onPress={() => router.push(`/wallet/transaction/${t.id}` as never)}
      activeOpacity={0.85}
    >
      <View style={[
        styles.txIcon,
        { backgroundColor: t.type === 'credit' ? EataTokens.colors.success + '22' : EataTokens.colors.error + '22' }
      ]}>
        <Text style={styles.txIconText}>{t.type === 'credit' ? '↓' : '↑'}</Text>
      </View>
      <View style={styles.txInfo}>
        <Text style={styles.txDescription}>{t.description}</Text>
        <Text style={styles.txDate}>{formatDate(t.createdAt)}</Text>
      </View>
      <View style={styles.txRight}>
        <Text style={[styles.txAmount, { color: t.type === 'credit' ? EataTokens.colors.success : EataTokens.colors.error }]}>
          {t.type === 'credit' ? '+' : '-'}{formatCurrency(t.amount)}
        </Text>
        <Text style={[styles.txStatus, { color: getStatusColor(t.status) }]}>{t.status}</Text>
      </View>
    </TouchableOpacity>
  );

  const renderTransactionSkeleton = () => (
    <View style={styles.transactionRow}>
      <Skeleton width={40} height={40} radius={20} />
      <View style={{ flex: 1, gap: 4 }}>
        <Skeleton width="60%" height={16} />
        <Skeleton width="40%" height={12} />
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Skeleton width="30%" height={18} />
        <Skeleton width="25%" height={12} />
      </View>
    </View>
  );

  const headerHeight = 280;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[EataTokens.colors.primary]} />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        {/* ── Hero Balance Card ── */}
        <View style={styles.heroCardWrapper}>
          <LinearGradient
            colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
            style={styles.heroCard}
            locations={[0, 0.5, 1]}
          >
            <View style={styles.heroTop}>
              <View>
                <Text style={styles.greeting}>Good {new Date().getHours() < 12 ? 'Morning' : new Date().getHours() < 17 ? 'Afternoon' : 'Evening'},</Text>
                <Text style={styles.userName}>{firstName}</Text>
              </View>
              <TouchableOpacity
                style={styles.notificationBtn}
                onPress={() => router.push('/notifications' as never)}
              >
                <Text style={{ fontSize: 22 }}>🔔</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.balanceSection}>
              <Text style={styles.balanceLabel}>Available Balance</Text>
              <Text style={styles.balanceAmount}>{formatCurrency(wallet?.balance || 0)}</Text>
              <Text style={styles.balanceCurrency}>XAF</Text>
            </View>

            <View style={styles.quickActions}>
              {[
                { icon: '➕', label: 'Top Up', route: 'topup', gradient: [EataTokens.colors.primary, EataTokens.colors.primaryDark] },
                { icon: '↑', label: 'Send', route: '/wallet/send' as never, gradient: [EataTokens.colors.surfaceElevated, EataTokens.colors.surfaceInput] },
                { icon: '↓', label: 'Receive', route: '/wallet/receive' as never, gradient: [EataTokens.colors.surfaceElevated, EataTokens.colors.surfaceInput] },
                { icon: '🔄', label: 'Convert', route: '/wallet/convert' as never, gradient: [EataTokens.colors.surfaceElevated, EataTokens.colors.surfaceInput] },
              ].map((action, i) => (
                <HapticButton
                  key={action.label}
                  haptic="selection"
                  style={[
                    styles.quickAction,
                    action.route === 'topup' ? styles.quickActionPrimary : styles.quickActionSecondary,
                  ]}
                  onPress={() => action.route === 'topup' ? setTopupModal(true) : router.push(action.route)}
                >
                  <Text style={[
                    styles.quickActionIcon,
                    action.route === 'topup' ? styles.quickActionIconPrimary : styles.quickActionIconSecondary,
                  ]}>{action.icon}</Text>
                  <Text style={[
                    styles.quickActionLabel,
                    action.route === 'topup' ? styles.quickActionLabelPrimary : styles.quickActionLabelSecondary,
                  ]}>{action.label}</Text>
                </HapticButton>
              ))}
            </View>
          </LinearGradient>
        </View>

        {/* ── Transaction History ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            <TouchableOpacity onPress={() => router.push('/history' as never)}>
              <Text style={styles.seeAll}>See All</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <SkeletonRow count={3} />
          ) : transactions.length === 0 ? (
            <EmptyState
              icon="💳"
              title="No transactions yet"
              subtitle="Your transaction history will appear here"
            />
          ) : (
            <FlatList
              data={transactions}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              renderItem={renderTransaction}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              ListFooterComponent={() => <View style={{ height: 20 }} />}
            />
          )}
        </View>
      </ScrollView>

      {/* ── Top Up Modal ── */}
      <Modal
        visible={topupModal}
        animationType="slide"
        transparent
        onRequestClose={() => { setTopupModal(false); setTopupAmount(''); setPhone(''); setTopupAmountError(null); setPhoneError(null); setTopupError(null); }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity onPress={() => { setTopupModal(false); setTopupAmount(''); setPhone(''); setTopupAmountError(null); setPhoneError(null); setTopupError(null); }} style={{ flex: 1 }} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Top Up Wallet</Text>
            <Text style={styles.modalSubtitle}>Add funds via Mobile Money</Text>

            <ErrorBanner message={topupError} onDismiss={() => setTopupError(null)} />

            <FintechInput
              label="Amount (FCFA)"
              value={topupAmount}
              onChangeText={setTopupAmount}
              onBlur={() => {
                if (topupAmount) {
                  const amount = parseInt(topupAmount);
                  if (amount < 100) setTopupAmountError('Minimum top-up is 100 FCFA');
                }
              }}
              hasError={!!topupAmountError}
              errorMessage={topupAmountError}
              placeholder="Enter amount"
              keyboardType="numeric"
              rightElement={
                <View style={styles.quickAmounts}>
                  {QUICK_AMOUNTS.map((a) => (
                    <TouchableOpacity
                      key={a}
                      style={[styles.quickChip, topupAmount === String(a) && styles.quickChipActive]}
                      onPress={() => handleQuickAmount(a)}
                    >
                      <Text style={[styles.quickChipText, topupAmount === String(a) && styles.quickChipTextActive]}>
                        {formatCurrency(a)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              }
            />

            <View style={styles.serviceLabel}>
              <Text style={styles.label}>Service</Text>
            </View>
            <View style={styles.serviceRow}>
              {MOBILE_SERVICES.map((s) => (
                <HapticButton
                  key={s}
                  haptic="selection"
                  style={[
                    styles.serviceChip,
                    mobileService === s && styles.serviceChipActive,
                  ]}
                  onPress={() => { triggerTapFeedback(); setMobileService(s); }}
                >
                  <Text style={styles.serviceChipText}>
                    {s === 'MTN' ? '📱 MTN MoMo' : '🟠 Orange Money'}
                  </Text>
                </HapticButton>
              ))}
            </View>

            <FintechInput
              label="Mobile Money Number"
              value={phone}
              onChangeText={(val) => {
                setPhone(val);
                if (phoneError) setPhoneError(null);
              }}
              hasError={!!phoneError}
              errorMessage={phoneError}
              placeholder="+237 6XX XXX XXX"
              keyboardType="phone-pad"
              autoComplete="tel"
            />

            <HapticButton
              haptic="heavy"
              style={[
                styles.topupBtn,
                topupLoading && styles.topupBtnDisabled,
              ]}
              onPress={handleTopUp}
              disabled={topupLoading}
            >
              {topupLoading ? (
                <ActivityIndicator color={EataTokens.colors.white} size="small" />
              ) : (
                <Text style={styles.topupBtnText}>Proceed to Pay</Text>
              )}
            </HapticButton>

            <HapticButton
              haptic="light"
              style={styles.cancelBtn}
              onPress={() => {
                triggerTapFeedback();
                setTopupModal(false);
                setTopupAmount('');
                setPhone('');
                setTopupAmountError(null);
                setPhoneError(null);
                setTopupError(null);
              }}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </HapticButton>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EataTokens.colors.bg },
  scrollView: { flex: 1 },
  heroCardWrapper: { marginHorizontal: EataTokens.spacing.md, marginTop: EataTokens.spacing.md, borderRadius: EataTokens.radius.xl, overflow: 'hidden' },
  heroCard: { padding: EataTokens.spacing.lg, gap: EataTokens.spacing.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  greeting: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '500' },
  userName: { color: EataTokens.colors.white, fontSize: 24, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  notificationBtn: { padding: 8 },
  balanceSection: { gap: 4 },
  balanceLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase' },
  balanceAmount: { color: EataTokens.colors.white, fontSize: 42, fontWeight: '800', letterSpacing: -1, lineHeight: 48 },
  balanceCurrency: { color: 'rgba(255,255,255,0.5)', fontSize: 14, fontWeight: '600', marginTop: -4 },
  quickActions: { flexDirection: 'row', gap: EataTokens.spacing.sm, marginTop: EataTokens.spacing.sm },
  quickAction: { flex: 1, flexDirection: 'column', alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: EataTokens.radius.md },
  quickActionPrimary: { backgroundColor: 'rgba(255,255,255,0.15)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)' },
  quickActionSecondary: { backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  quickActionIcon: { fontSize: 22 },
  quickActionIconPrimary: {},
  quickActionIconSecondary: { opacity: 0.8 },
  quickActionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  quickActionLabelPrimary: { color: EataTokens.colors.white },
  quickActionLabelSecondary: { color: 'rgba(255,255,255,0.8)' },

  section: { paddingHorizontal: EataTokens.spacing.lg, marginTop: EataTokens.spacing.lg },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: EataTokens.spacing.md },
  sectionTitle: { color: EataTokens.colors.white, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  seeAll: { color: EataTokens.colors.primary, fontSize: 13, fontWeight: '700' },
  separator: { height: 1, backgroundColor: EataTokens.colors.border, marginHorizontal: EataTokens.spacing.lg },
  transactionRow: { flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.md, paddingVertical: EataTokens.spacing.sm },
  txIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  txIconText: { fontSize: 20 },
  txInfo: { flex: 1, gap: 2 },
  txDescription: { color: EataTokens.colors.white, fontSize: 15, fontWeight: '600' },
  txDate: { color: EataTokens.colors.textMuted, fontSize: 12, fontWeight: '400' },
  txRight: { alignItems: 'flex-end', gap: 2 },
  txAmount: { fontSize: 15, fontWeight: '700' },
  txStatus: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: EataTokens.colors.surface,
    borderTopLeftRadius: EataTokens.radius.xl,
    borderTopRightRadius: EataTokens.radius.xl,
    padding: EataTokens.spacing.lg,
    gap: EataTokens.spacing.md,
    paddingBottom: 40,
    maxHeight: '85%',
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: EataTokens.colors.border, alignSelf: 'center', marginBottom: EataTokens.spacing.sm },
  modalTitle: { color: EataTokens.colors.white, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  modalSubtitle: { color: EataTokens.colors.textSecondary, fontSize: 14, textAlign: 'center', marginTop: -6 },
  modalLabel: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase', marginBottom: 4 },
  serviceLabel: { marginTop: EataTokens.spacing.sm },
  label: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '700', letterSpacing: 0.3, textTransform: 'uppercase' },
  serviceRow: { flexDirection: 'row', gap: EataTokens.spacing.sm },
  serviceChip: { flex: 1, paddingVertical: 14, borderRadius: EataTokens.radius.md, alignItems: 'center', borderWidth: 1.5, borderColor: EataTokens.colors.border, backgroundColor: EataTokens.colors.surfaceInput },
  serviceChipActive: { borderColor: EataTokens.colors.primary, backgroundColor: EataTokens.colors.primarySoft },
  serviceChipText: { color: EataTokens.colors.white, fontSize: 13, fontWeight: '700' },
  quickAmounts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: EataTokens.spacing.sm },
  quickChip: { backgroundColor: EataTokens.colors.surfaceInput, borderRadius: EataTokens.radius.md, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1.5, borderColor: EataTokens.colors.border },
  quickChipActive: { backgroundColor: EataTokens.colors.primarySoft, borderColor: EataTokens.colors.primary },
  quickChipText: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '700' },
  quickChipTextActive: { color: EataTokens.colors.primary },
  topupBtn: { backgroundColor: EataTokens.colors.primary, borderRadius: EataTokens.radius.xl, paddingVertical: 16, alignItems: 'center', marginTop: EataTokens.spacing.sm },
  topupBtnDisabled: { opacity: 0.7 },
  topupBtnText: { color: EataTokens.colors.white, fontSize: 15, fontWeight: '800' },
  cancelBtn: { alignItems: 'center', paddingVertical: EataTokens.spacing.sm },
  cancelText: { color: EataTokens.colors.textSecondary, fontSize: 15, fontWeight: '700' },
});