import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { useEataTheme } from '@theme/provider';
import { SlideInBox } from '@components/ui/FintechMotion';
import { PaymentSheet } from '@shared/payment-sheet';
import {
  fetchBoxoServices,
  launchBoxoMiniApp,
  type BoxoCategory,
  type BoxoPaymentRequestInfo,
} from '@shared/boxo';

const SERVICES = [
  { id: 'esim', title: 'Boxo Travel eSIMs', desc: 'Instant QR eSIM activation for 150+ destinations', tag: 'BOXO MINI-APP', icon: 'cellular' as const, active: true, category: 'esim' as BoxoCategory },
  { id: 'gift', title: 'Digital Gift Cards', desc: 'Amazon, Apple, Steam, Netflix & PlayStation vouchers', tag: 'INSTANT CODE', icon: 'gift' as const, active: true, category: 'giftcards' as BoxoCategory },
  { id: 'games', title: 'Game Direct Top-Ups', desc: 'PUBG UC, Free Fire Diamonds, Roblox & EA FC Points', tag: '24/7 AUTO', icon: 'game-controller' as const, active: true, category: 'games' as BoxoCategory },
  { id: 'billpay', title: 'Bill Payments', desc: 'Utilities, TV & telecom bills paid in XAF', tag: 'BOXO MINI-APP', icon: 'receipt-outline' as const, active: true, category: 'billpay' as BoxoCategory },
  { id: 'handyman', title: 'Verified Handyman', desc: 'Plumbing, electrical & AC repair dispatch', tag: 'ACTIVE', icon: 'construct' as const, active: true },
  { id: 'nanny', title: 'Nanny & Housekeeping', desc: 'Background-checked home care professionals', tag: 'ACTIVE', icon: 'heart' as const, active: true },
  { id: 'hotels', title: 'Hotels & Realtor Stays', desc: 'Pending standalone Realtor app architecture launch', tag: 'COMING SOON', icon: 'bed' as const, active: false },
];

export default function ServicesTab() {
  const router = useRouter();
  const { mode } = useEataTheme();
  const [launched, setLaunched] = useState<string | null>(null);
  const [boxoAppIds, setBoxoAppIds] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState<BoxoPaymentRequestInfo | null>(null);
  const paymentResolver = useRef<((paid: boolean) => void) | null>(null);

  useEffect(() => {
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

  const openService = async (svc: typeof SERVICES[number]) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const category = 'category' in svc ? svc.category : undefined;
    if (!svc.active) {
      setLaunched(`${svc.title} is scheduled for the upcoming Realtor release.`);
      return;
    }
    if (!category) {
      setLaunched(`${svc.title} is available in the Services hub.`);
      return;
    }
    const appId = boxoAppIds[category];
    if (!appId) {
      setLaunched(`${svc.title} is being configured — check back shortly.`);
      return;
    }
    try {
      const result = await launchBoxoMiniApp({
        appId,
        category,
        themeMode: mode,
        onPaymentRequest: handlePaymentRequest,
      });
      if (result.mode === 'portal') {
        router.push(result.route as never);
      }
    } catch {
      setLaunched(`${svc.title} couldn't be opened right now. Please try again.`);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Boxo Mini-Apps & Services</Text>
      <Text style={styles.sub}>All redemptions, eSIM QR codes & receipts sync to your user vault</Text>

      {launched && (
        <View style={styles.banner}>
          <Ionicons name="checkmark-circle" size={18} color={EataTokens.colors.primaryLight} />
          <Text style={styles.bannerText}>{launched}</Text>
        </View>
      )}

      {SERVICES.map((svc, idx) => (
        <SlideInBox key={svc.id} delay={idx * 45}>
          <Pressable style={styles.card} onPress={() => void openService(svc)}>
            <View style={styles.iconBox}>
              <Ionicons name={svc.icon} size={24} color={svc.active ? EataTokens.colors.primaryLight : '#B94200'} />
            </View>
            <View style={styles.cardBody}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle}>{svc.title}</Text>
                <View style={[styles.tag, !svc.active && styles.tagPending]}>
                  <Text style={styles.tagText}>{svc.tag}</Text>
                </View>
              </View>
              <Text style={styles.cardDesc}>{svc.desc}</Text>
            </View>
          </Pressable>
        </SlideInBox>
      ))}

      <SlideInBox delay={SERVICES.length * 45}>
        <Pressable
          style={styles.card}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            router.push('/giftcards/redeem' as never);
          }}
        >
          <View style={styles.iconBox}>
            <Ionicons name="card-outline" size={24} color={EataTokens.colors.primaryLight} />
          </View>
          <View style={styles.cardBody}>
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle}>Redeem Gift Card</Text>
              <View style={styles.tag}>
                <Text style={styles.tagText}>20S FX LOCK</Text>
              </View>
            </View>
            <Text style={styles.cardDesc}>Cash in Amazon, Apple, Steam & PlayStation codes to your XAF wallet</Text>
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
  content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 14 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  sub: { color: EataTokens.colors.textSecondary, fontSize: 13, marginBottom: 4 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: EataTokens.colors.primarySoft,
    borderColor: EataTokens.colors.primaryBorder,
    borderWidth: 1,
    padding: 12,
    borderRadius: 14,
  },
  bannerText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', flex: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: EataTokens.colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: EataTokens.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 4 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', flex: 1 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: EataTokens.colors.primary },
  tagPending: { backgroundColor: EataTokens.colors.accent },
  tagText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  cardDesc: { color: EataTokens.colors.textSecondary, fontSize: 12, lineHeight: 17 },
});