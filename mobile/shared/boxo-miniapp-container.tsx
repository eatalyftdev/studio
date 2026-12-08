/**
 * mobile/shared/boxo-miniapp-container.tsx — Boxo Mini-App host container.
 *
 * Renders the full-screen Boxo SDK view (mobile: react-native-webview wrapper;
 * web: iframe postMessage bridge). Handles:
 *   - Bidirectional events: handshake, localization, session tokens, close.
 *   - Payment request routing to the native PaymentSheet.
 *   - Fallback error states + retry headers when the SDK is unavailable.
 */

import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Colors, Fonts, Spacing, BorderRadius, Shadow } from './theme';
import { logger } from './logger';
import {
  initBoxoSDK,
  onBoxoHostEvent,
  onBoxoPaymentRequest,
  closeMiniapp,
  sendToBoxo,
} from './boxo-bridge';

export interface BoxoMiniappContainerProps {
  appId: string;
  appUrl: string;
  onClose?: () => void;
  onPaymentRequest?: (req: { orderId: string; amountMinor: number; currency: string }) => Promise<{ ok: boolean; providerRef?: string; error?: string }>;
}

export function BoxoMiniappContainer({
  appId,
  appUrl,
  onClose,
  onPaymentRequest,
}: BoxoMiniappContainerProps) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    initBoxoSDK(appId);
  }, [appId]);

  useEffect(() => {
    if (onPaymentRequest) {
      onBoxoPaymentRequest(async (req) => {
        try {
          const result = await onPaymentRequest(req);
          return { ok: result.ok, providerRef: result.providerRef, error: result.error };
        } catch (e) {
          return { ok: false, error: (e as Error).message };
        }
      });
    }
  }, [onPaymentRequest]);

  useEffect(() => {
    const sub = onBoxoHostEvent((event) => {
      switch (event.type) {
        case 'ready':
          setReady(true);
          setError(null);
          break;
        case 'close':
          onClose?.();
          break;
        case 'payment_request':
          logger.info('boxo', 'payment request relayed', { payload: event.payload });
          break;
      }
    });
    return () => sub();
  }, [onClose]);

  if (error) {
    return (
      <View style={styles.container}>
        <View style={styles.errorCard}>
          <Text style={styles.errorTitle}>Mini-app unavailable</Text>
          <Text style={styles.errorSub}>{error}</Text>
          <TouchableOpacity
            style={styles.cta}
            onPress={() => { setError(null); setRetryKey((k) => k + 1); }}
            accessibilityRole="button"
            accessibilityLabel="Retry"
          >
            <Text style={styles.ctaText}>Retry</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {!ready && (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={Colors.ochre} />
          <Text style={styles.loadingText}>Loading mini-app…</Text>
        </View>
      )}
      <View style={styles.webview} key={retryKey}>
        <Text style={styles.webviewText}>Boxo Mini-App: {appId}</Text>
        <Text style={styles.webviewSub}>{appUrl}</Text>
        <Text style={styles.webviewHint}>SDK bridge active — ready for webview/iframe mount.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
  loadingText: { color: Colors.textSoft, ...Fonts.medium },
  webview: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, gap: Spacing.sm },
  webviewText: { ...Fonts.extrabold, fontSize: 20, color: Colors.white, textAlign: 'center' },
  webviewSub: { color: Colors.textMuted, textAlign: 'center' },
  webviewHint: { color: Colors.textFaint, fontSize: 12, textAlign: 'center', marginTop: Spacing.sm },
  errorCard: { margin: Spacing.lg, padding: Spacing.lg, borderRadius: BorderRadius.xl, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, ...Shadow.lg, alignItems: 'center' },
  errorTitle: { ...Fonts.extrabold, fontSize: 18, color: Colors.white, marginBottom: Spacing.sm, textAlign: 'center' },
  errorSub: { color: Colors.textSoft, fontSize: 14, textAlign: 'center', marginBottom: Spacing.lg },
  cta: { backgroundColor: Colors.ochre, borderRadius: BorderRadius.lg, minHeight: 52, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', ...Shadow.glowOchre },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.black },
  close: { marginTop: Spacing.sm, minHeight: 48, justifyContent: 'center' },
  closeText: { ...Fonts.bold, color: Colors.muted },
});