import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '@theme/tokens';
import { useEataTheme } from '@theme/provider';
import { SlideInBox } from '@components/ui/FintechMotion';
import { getRestSession } from '@shared/restAuth';
import { walletApi } from '@shared/api';
import { PaymentSheet } from '@shared/payment-sheet';
import {
  fetchBoxoServices,
  launchBoxoMiniApp,
  type BoxoCategory,
  type BoxoPaymentRequestInfo,
} from '@shared/boxo';

const BOXO_SHORTCUTS = [
  { id: 'bus', label: 'Bus Tickets', icon: 'bus' as const, route: '/(tabs)/bus', badge: 'LIVE' },
  { id: 'esim', label: 'Travel eSIM', icon: 'cellular' as const, route: '/(tabs)/services', badge: 'BOXO', category: 'esim' as BoxoCategory },
  { id: 'gift', label: 'Gift Cards', icon: 'gift' as const, route: '/(tabs)/services', badge: 'INSTANT', category: 'giftcards' as BoxoCategory },
  { id: 'games', label: 'Game Top-Up', icon: 'game-controller' as const, route: '/(tabs)/services', badge: '24/7', category: 'games' as BoxoCategory },
  { id: 'handyman', label: 'Handyman', icon: 'construct' as const, route: '/(tabs)/services', badge: '' },
  { id: 'nanny', label: 'Nanny Care', icon: 'heart' as const, route: '/(tabs)/services', badge: '' },
  { id: 'hotel', label: 'Hotels', icon: 'bed' as const, route: '/(tabs)/services', badge: 'SOON' },
  { id: 'convert', label: 'FX Convert', icon: 'swap-horizontal' as const, route: '/(tabs)/wallet', badge: '' },
];

export default function DashboardScreen() {
  const router = useRouter();
  const { mode } = useEataTheme();
  const [name, setName] = useState('EataLyft Member');
  const [walletId, setWalletId] = useState('—');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [hideBalance, setHideBalance] = useState(false);
  const [copied, setCopied] = useState(false);
  const [boxoAppIds, setBoxoAppIds] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState<BoxoPaymentRequestInfo | null>(null);
  const paymentResolver = useRef<((paid: boolean) => void) | null>(null);

  useEffect(() => {
    getRestSession().then((s) => {
      if (s?.displayName) setName(s.displayName);
      if (s?.uid) setWalletId('WLT-EL-' + s.uid.slice(0, 6).toUpperCase());
    });
    walletApi.getWallet()
      .then(({ wallet }) => {
        setWalletBalance(Number(wallet?.availableBalanceMinor ?? wallet?.balanceMinor ?? wallet?.balance ?? 0));
        if (wallet?.walletId) setWalletId(wallet.walletId);
      })
      .catch((error) => console.warn('[home] wallet summary unavailable:', error?.message));
    fetchBoxoServices()
      .then((services) => {
        const map: Record<string, string> = {};
        for (const s of services) map[s.category] = s.appId;
        setBoxoAppIds(map);
      })
      .catch(() => setBoxoAppIds({}));
  }, []);

  const handlePaymentRequest = (info: BoxoPaymentRequestInfo) =>
    new Promise<boolean>((resolve) => {
      paymentResolver.current = resolve;
      setPayment(info);
    });

  const settlePayment = (paid: boolean) => {
    paymentResolver.current?.(paid);
    paymentResolver.current = null;
    setPayment(null);
  };

  const openShortcut = async (item: (typeof BOXO_SHORTCUTS)[number]) => {
    const category = 'category' in item ? item.category : undefined;
    if (!category) {
      router.push(item.route as never);
      return;
    }
    const appId = boxoAppIds[category];
    if (!appId) {
      router.push(item.route as never);
      return;
    }
    try {
      const result = await launchBoxoMiniApp({
        appId,
        themeMode: mode,
        onPaymentRequest: handlePaymentRequest,
      });
      if (result.mode === 'portal') {
        router.push(result.route as never);
      }
    } catch {
      router.push(item.route as never);
    }
  };

  const copyWalletId = async () => {
    await Clipboard.setStringAsync(walletId).catch(() => {});
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <SlideInBox delay={30} style={styles.header}>
        <View>
          <Text style={styles.greetingSub}>Welcome back,</Text>
          <Text style={styles.greetingName}>{name}</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable style={styles.iconBtn} onPress={() => router.push('/activity')}>
            <Ionicons name="receipt-outline" size={20} color="#FFFFFF" />
          </Pressable>
          <Pressable style={styles.iconBtn} onPress={() => router.push('/(tabs)/profile')}>
            <Ionicons name="shield-checkmark-outline" size={20} color={EataTokens.colors.primaryLight} />
          </Pressable>
        </View>
      </SlideInBox>

      <SlideInBox delay={80}>
        <LinearGradient
          colors={['#0F766E', '#115E59', '#101414']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.walletCard}
        >
          <View style={styles.walletTop}>
            <View style={styles.currencyPill}>
              <Text style={styles.currencyText}>XAF • PRIMARY VAULT</Text>
            </View>
            <Pressable onPress={() => setHideBalance(!hideBalance)}>
              <Ionicons name={hideBalance ? 'eye-off' : 'eye'} size={20} color="#E0E3E1" />
            </Pressable>
          </View>

          <Text style={styles.balanceText}>
            {hideBalance ? '•••••••• XAF' : walletBalance === null ? '— XAF' : `${walletBalance.toLocaleString()} XAF`}
          </Text>

          <Pressable style={styles.walletIdRow} onPress={copyWalletId}>
            <Text style={styles.walletIdLabel}>Wallet ID: {walletId}</Text>
            <Ionicons name={copied ? 'checkmark-circle' : 'copy-outline'} size={15} color="#A3FAEF" />
          </Pressable>

          <View style={styles.quickRow}>
            {[
              { label: 'Top Up', icon: 'add-circle' as const, route: '/(tabs)/wallet' },
              { label: 'Send P2P', icon: 'arrow-up-circle' as const, route: '/wallet/send' },
              { label: 'Convert', icon: 'swap-horizontal' as const, route: '/wallet/convert' },
              { label: 'Contacts', icon: 'people' as const, route: '/contacts' },
            ].map((act) => (
              <Pressable key={act.label} style={styles.quickBtn} onPress={() => router.push(act.route as never)}>
                <View style={styles.quickIconWrap}>
                  <Ionicons name={act.icon} size={20} color="#A3FAEF" />
                </View>
                <Text style={styles.quickLabel}>{act.label}</Text>
              </Pressable>
            ))}
          </View>
        </LinearGradient>
      </SlideInBox>

      <SlideInBox delay={140} style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Super App & Boxo Services</Text>
          <Pressable onPress={() => router.push('/(tabs)/services')}>
            <Text style={styles.seeAll}>Explore All</Text>
          </Pressable>
        </View>

        <View style={styles.grid}>
          {BOXO_SHORTCUTS.map((item) => (
            <Pressable
              key={item.id}
              style={styles.gridCard}
              onPress={() => void openShortcut(item)}
            >
              {item.badge ? (
                <View style={[styles.miniBadge, item.badge === 'SOON' && styles.soonBadge]}>
                  <Text style={styles.miniBadgeText}>{item.badge}</Text>
                </View>
              ) : null}
              <View style={styles.serviceIcon}>
                <Ionicons name={item.icon} size={22} color={EataTokens.colors.primaryLight} />
              </View>
              <Text style={styles.serviceLabel}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      </SlideInBox>

      <SlideInBox delay={200}>
        <Pressable style={styles.busBanner} onPress={() => router.push('/(tabs)/bus')}>
          <View style={styles.busBannerLeft}>
            <Text style={styles.busBannerTag}>INTERCITY EXPRESS</Text>
            <Text style={styles.busBannerTitle}>Douala ↔ Yaoundé ↔ Bamenda</Text>
            <Text style={styles.busBannerSub}>Select your seat live • Instant QR Boarding Pass</Text>
          </View>
          <View style={styles.busBannerIcon}>
            <Ionicons name="bus" size={28} color="#101414" />
          </View>
        </Pressable>
      </SlideInBox>

      <PaymentSheet
        visible={payment !== null}
        amount={payment?.amount ?? 0}
        paymentRequestId={payment?.orderPaymentId ?? payment?.miniappOrderId ?? ''}
        onClose={() => settlePayment(false)}
        onSuccess={() => settlePayment(true)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 22 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greetingSub: { color: EataTokens.colors.textSecondary, fontSize: 13 },
  greetingName: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  headerActions: { flexDirection: 'row', gap: 10 },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: EataTokens.colors.surface,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletCard: {
    borderRadius: 26,
    padding: 22,
    borderWidth: 1,
    borderColor: EataTokens.colors.primaryBorder,
    gap: 14,
  },
  walletTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  currencyPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(16,20,20,0.45)' },
  currencyText: { color: '#A3FAEF', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  balanceText: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -1 },
  walletIdRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  walletIdLabel: { color: '#E0E3E1', fontSize: 12, fontWeight: '600' },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  quickBtn: { alignItems: 'center', gap: 6, flex: 1 },
  quickIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: 'rgba(16,20,20,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(163,250,239,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  section: { gap: 14 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  seeAll: { color: EataTokens.colors.primaryLight, fontSize: 13, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCard: {
    width: '23%',
    backgroundColor: EataTokens.colors.surface,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
  },
  miniBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: EataTokens.colors.primary,
  },
  soonBadge: { backgroundColor: EataTokens.colors.accent },
  miniBadgeText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900' },
  serviceIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: EataTokens.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceLabel: { color: '#E0E3E1', fontSize: 11, fontWeight: '700', textAlign: 'center' },
  busBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: EataTokens.colors.surface,
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: EataTokens.colors.primaryBorder,
  },
  busBannerLeft: { flex: 1, gap: 4 },
  busBannerTag: { color: EataTokens.colors.primaryLight, fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  busBannerTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  busBannerSub: { color: EataTokens.colors.textSecondary, fontSize: 12 },
  busBannerIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: EataTokens.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});