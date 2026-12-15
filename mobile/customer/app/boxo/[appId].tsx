/**
 * mobile/customer/app/boxo/[appId].tsx — Stitch Mini-App Portal (Expo Go).
 *
 * Fallback surface used when the native `@appboxo/expo-boxo-sdk` module is
 * absent (Expo Go). Backed by the exact same host APIs as the native flow:
 *   1. `POST /api/boxo/connect`       — Direct Connect (Firebase token → tokens)
 *   2. `POST /api/boxo/order-intents` — host intent pre-registration
 *   3. Stitch PaymentSheet            — wallet / mobile-money collection
 *   4. `POST /api/boxo/order-payments/{id}/confirm` — settlement (when the
 *      platform created an order payment for this checkout)
 */

import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EataTokens } from '@theme/tokens';
import { BoxoMiniappContainer } from '@shared/boxo-miniapp-container';
import { PaymentSheet } from '@shared/payment-sheet';
import {
  connectBoxo,
  createBoxoOrderIntent,
  confirmBoxoOrderPayment,
} from '@shared/boxo';
import { SlideInBox } from '@components/ui/FintechMotion';

const API_BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm').replace(/\/+$/, '');

interface PortalPayment {
  orderId: string;
  amountMinor: number;
  currency: string;
}

export default function BoxoPortalScreen() {
  const params = useLocalSearchParams<{ appId: string }>();
  const appId = typeof params.appId === 'string' ? params.appId : '';

  const [connecting, setConnecting] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payment, setPayment] = useState<PortalPayment | null>(null);
  const paymentResolver = useRef<((paid: boolean) => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!appId) {
        setError('Missing mini-app id.');
        setConnecting(false);
        return;
      }
      try {
        await connectBoxo(appId);
        if (!cancelled) {
          setConnected(true);
          setConnecting(false);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Could not connect to Boxo.');
          setConnecting(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [appId]);

  const settlePayment = (paid: boolean) => {
    paymentResolver.current?.(paid);
    paymentResolver.current = null;
    setPayment(null);
  };

  const handlePaymentRequest = async (req: { orderId: string; amountMinor: number; currency: string }) => {
    const intent = await createBoxoOrderIntent({
      kind: 'boxo_payment',
      amount: req.amountMinor,
      currency: req.currency,
      miniappOrderId: req.orderId,
    }).catch(() => null);

    const paid = await new Promise<boolean>((resolve) => {
      paymentResolver.current = resolve;
      setPayment(req);
    });

    if (!paid) return { ok: false, error: 'Payment cancelled' };

    // Settle when the platform created an order payment for this checkout.
    if (intent?.miniappOrderId) {
      await confirmBoxoOrderPayment(intent.miniappOrderId, 'paid').catch(() => null);
    }
    return { ok: true, providerRef: intent?.miniappOrderId ?? req.orderId };
  };

  const appUrl = `${API_BASE}/services/app`;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <SlideInBox delay={30}>
        <Text style={styles.title}>Boxo Mini-App</Text>
        <Text style={styles.sub}>Expo Go portal — same connect, intent and payment APIs as the native SDK.</Text>
      </SlideInBox>

      <SlideInBox delay={80}>
        <View style={styles.statusCard}>
          {connecting ? (
            <>
              <ActivityIndicator size="small" color={EataTokens.colors.primaryLight} />
              <Text style={styles.statusText}>Connecting to Boxo…</Text>
            </>
          ) : error ? (
            <>
              <Ionicons name="alert-circle-outline" size={20} color={EataTokens.colors.accent} />
              <Text style={styles.statusText}>{error}</Text>
            </>
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={20} color={EataTokens.colors.primaryLight} />
              <Text style={styles.statusText}>
                Connected{appId ? ` · ${appId}` : ''}
              </Text>
            </>
          )}
        </View>
      </SlideInBox>

      {connected && appId ? (
        <SlideInBox delay={140} style={styles.portalWrap}>
          <BoxoMiniappContainer appId={appId} appUrl={appUrl} onPaymentRequest={handlePaymentRequest} />
        </SlideInBox>
      ) : null}

      <PaymentSheet
        visible={payment !== null}
        amount={payment?.amountMinor ?? 0}
        paymentRequestId={payment?.orderId ?? ''}
        onClose={() => settlePayment(false)}
        onSuccess={() => settlePayment(true)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 16 },
  title: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  sub: { color: EataTokens.colors.textSecondary, fontSize: 13, marginTop: 4, lineHeight: 18 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: EataTokens.colors.surface,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    borderRadius: 16,
    padding: 14,
  },
  statusText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', flex: 1 },
  portalWrap: { minHeight: 320 },
});
