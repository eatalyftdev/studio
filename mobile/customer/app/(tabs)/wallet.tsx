import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { EataTokens } from '@theme/tokens';
import { walletApi, type MobileLedgerItem, type MobileWallet } from '@shared/api';
import { useAuthStore } from '@shared/store';
import { useRouter } from 'expo-router';

function money(amountMinor: number | undefined, currency = 'XAF'): string {
  const raw = Number(amountMinor || 0);
  const amount = currency === 'XAF' ? raw : raw / 100;
  return `${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`;
}

function dateLabel(value: MobileLedgerItem['createdAt']): string {
  if (!value) return 'Recent';
  const date = typeof value === 'string'
    ? new Date(value)
    : new Date(Number(value._seconds || 0) * 1000);
  return Number.isNaN(date.getTime()) ? 'Recent' : date.toLocaleDateString();
}

export default function WalletScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const [wallet, setWallet] = useState<MobileWallet | null>(null);
  const [transactions, setTransactions] = useState<MobileLedgerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [walletResult, historyResult] = await Promise.all([
        walletApi.getWallet(),
        walletApi.getHistory({ limit: 8 }),
      ]);
      setWallet(walletResult.wallet || null);
      setTransactions(historyResult.items || []);
    } catch (err: any) {
      setError(err?.message || 'Wallet information could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const walletId = wallet?.walletId || (user?.uid ? `WLT-EL-${user.uid.slice(0, 6).toUpperCase()}` : '—');
  const currency = wallet?.currency || 'XAF';
  const balanceMinor = Number(wallet?.availableBalanceMinor ?? wallet?.balanceMinor ?? 0);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={EataTokens.colors.primaryLight} />}
    >
      <LinearGradient colors={['#0F766E', '#181C1C']} style={styles.hero}>
        <Text style={styles.heroTag}>EATAPAY WALLET</Text>
        {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.heroAmount}>{money(balanceMinor, currency)}</Text>}
        <Text style={styles.heroId}>Wallet ID: {walletId}</Text>
        {wallet?.status ? <Text style={styles.walletStatus}>Account status · {wallet.status}</Text> : null}
      </LinearGradient>

      {error ? (
        <View style={styles.errorCard}>
          <Ionicons name="alert-circle-outline" size={20} color={EataTokens.colors.error} />
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => load()}><Text style={styles.retry}>Retry</Text></Pressable>
        </View>
      ) : null}

      <Pressable
        style={styles.redeemBtn}
        onPress={() => router.push('/giftcards/redeem' as never)}
      >
        <Ionicons name="gift-outline" size={18} color="#FFFFFF" />
        <Text style={styles.redeemBtnText}>Redeem Gift Card</Text>
      </Pressable>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent transactions</Text>
        <Pressable onPress={() => router.push('/history' as never)}>
          <Text style={styles.viewAll}>View all</Text>
        </Pressable>
      </View>

      {loading && transactions.length === 0 ? (
        <ActivityIndicator color={EataTokens.colors.primaryLight} />
      ) : transactions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="receipt-outline" size={26} color={EataTokens.colors.textMuted} />
          <Text style={styles.emptyTitle}>No transactions yet</Text>
          <Text style={styles.emptyText}>Your completed wallet activity will appear here.</Text>
        </View>
      ) : transactions.map((item) => {
        const incoming = item.direction === 'credit' || item.type?.includes('_in') || item.type === 'deposit';
        return (
          <View key={item.id} style={styles.transaction}>
            <View style={styles.transactionIcon}>
              <Ionicons name={incoming ? 'arrow-down' : 'arrow-up'} size={18} color={incoming ? EataTokens.colors.success : EataTokens.colors.primaryLight} />
            </View>
            <View style={styles.transactionInfo}>
              <Text style={styles.transactionTitle} numberOfLines={1}>{item.description || item.type || 'Wallet transaction'}</Text>
              <Text style={styles.transactionDate}>{dateLabel(item.createdAt)} · {item.status || 'recorded'}</Text>
            </View>
            <Text style={[styles.transactionAmount, incoming ? styles.credit : styles.debit]}>
              {incoming ? '+' : '−'}{money(item.amountMinor, item.currency || currency)}
            </Text>
          </View>
        );
      })}

      <View style={styles.notice}>
        <Ionicons name="shield-checkmark-outline" size={18} color={EataTokens.colors.primaryLight} />
        <Text style={styles.noticeText}>Balances and transaction records are retrieved from the secured EataLyft backend. Financial changes are never calculated or confirmed by this screen.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 48, paddingBottom: 40, gap: 18 },
  hero: { borderRadius: 24, padding: 22, gap: 8, borderWidth: 1, borderColor: EataTokens.colors.primaryBorder },
  heroTag: { color: '#A3FAEF', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  heroAmount: { color: '#FFFFFF', fontSize: 32, fontWeight: '900' },
  heroId: { color: '#BDC9C6', fontSize: 12, fontWeight: '600' },
  walletStatus: { color: '#A3FAEF', fontSize: 11, fontWeight: '700' },
  redeemBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: EataTokens.colors.primary, borderRadius: 999, paddingVertical: 14 },
  redeemBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  viewAll: { color: EataTokens.colors.primaryLight, fontSize: 12, fontWeight: '800' },
  emptyCard: { alignItems: 'center', gap: 7, padding: 22, backgroundColor: EataTokens.colors.surface, borderRadius: 18, borderWidth: 1, borderColor: EataTokens.colors.border },
  emptyTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  emptyText: { color: EataTokens.colors.textSecondary, fontSize: 12, textAlign: 'center' },
  transaction: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: EataTokens.colors.border },
  transactionIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: EataTokens.colors.surface, alignItems: 'center', justifyContent: 'center' },
  transactionInfo: { flex: 1, gap: 3 },
  transactionTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  transactionDate: { color: EataTokens.colors.textSecondary, fontSize: 10 },
  transactionAmount: { fontSize: 12, fontWeight: '800' },
  credit: { color: EataTokens.colors.success },
  debit: { color: '#FFFFFF' },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: EataTokens.colors.error, backgroundColor: EataTokens.colors.surface },
  errorText: { color: '#FFFFFF', flex: 1, fontSize: 12 },
  retry: { color: EataTokens.colors.primaryLight, fontWeight: '800' },
  notice: { flexDirection: 'row', gap: 8, padding: 12, borderRadius: 14, backgroundColor: EataTokens.colors.surface },
  noticeText: { flex: 1, color: EataTokens.colors.textSecondary, fontSize: 11, lineHeight: 16 },
});
