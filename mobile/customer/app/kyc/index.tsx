/**
 * Customer app — Identity Verification screen (Phase 2).
 * Status → hosted check in the in-app browser → deep-link return
 * (eatalyft://kyc/return) → poll to terminal. Provider never named.
 * expo-web-browser is optional: falls back to the system browser.
 * Install: npx expo install expo-web-browser
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { kycStatus, kycStart, kycRetry, pollKycTerminal, type KycState } from '../../../shared/kyc';

function openBrowser(url: string): Promise<{ type: string }> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const WB = require('expo-web-browser') as {
      openBrowserAsync: (u: string) => Promise<{ type: string }>;
    };
    if (WB?.openBrowserAsync) return WB.openBrowserAsync(url);
  } catch {
    // module missing — system browser fallback
  }
  return Linking.openURL(url).then(() => ({ type: 'opened' }));
}

export default function KycScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const [state, setState] = useState<KycState | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const polling = useRef(false);

  const load = useCallback(async () => {
    try {
      setState(await kycStatus());
    } catch {
      // offline — keep last
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, [load]);

  // Deep-link return: eatalyft://kyc/return → poll server truth to terminal.
  useEffect(() => {
    const sub = ExpoLinking.addEventListener('url', ({ url }) => {
      if (!url.startsWith('eatalyft://kyc/return') || polling.current) return;
      polling.current = true;
      setLoading(true);
      pollKycTerminal()
        .then((s) => setState(s))
        .catch(() => {})
        .finally(() => {
          polling.current = false;
          setLoading(false);
        });
    });
    return () => sub.remove();
  }, []);

  const launch = async (retry: boolean) => {
    setWorking(true);
    try {
      const callback = 'eatalyft://kyc/return';
      const res = retry ? await kycRetry(1, callback) : await kycStart(1, callback);
      if (res.alreadyVerified) {
        await load();
        return;
      }
      if (!res.url) throw new Error('No verification URL returned.');
      await openBrowser(res.url);
      // Browser closed (or deep link missed) → refresh once.
      await load();
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Could not start verification.');
    } finally {
      setWorking(false);
    }
  };

  if (loading || !state) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>{t('loading')}</Text>
      </View>
    );
  }

  const copy = {
    NOT_STARTED: { title: t('kyc_title'), sub: t('kyc_sub') },
    PENDING: { title: t('kyc_pending'), sub: t('kyc_sub') },
    IN_REVIEW: { title: t('kyc_review'), sub: t('kyc_sub') },
    VERIFIED: { title: t('kyc_verified'), sub: t('kyc_sub') },
    REJECTED: { title: t('kyc_rejected'), sub: t('kyc_sub') },
    EXPIRED: { title: t('kyc_expired'), sub: t('kyc_sub') },
  }[state.status];
  const terminal = state.status === 'VERIFIED' || state.status === 'REJECTED' || state.status === 'EXPIRED';
  const retryMode = state.status === 'REJECTED' || state.status === 'EXPIRED';

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{copy.title}</Text>
      <Text style={styles.sub}>{copy.sub}</Text>
      {state.status === 'VERIFIED' && (
        <Text style={styles.tier}>{t('kyc_tier')} {state.tier}{state.verifiedAt ? ` · ${state.verifiedAt.slice(0, 10)}` : ''}</Text>
      )}
      {!terminal || retryMode ? (
        <TouchableOpacity
          style={styles.cta}
          onPress={() => launch(retryMode)}
          disabled={working}
          accessibilityRole="button"
          accessibilityLabel={retryMode ? t('kyc_retry') : state.status === 'PENDING' ? t('kyc_continue') : t('kyc_start')}
        >
          <Text style={styles.ctaText}>
            {working ? t('loading') : retryMode ? t('kyc_retry') : state.status === 'PENDING' ? t('kyc_continue') : t('kyc_start')}
          </Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity style={styles.back} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={t('back')}>
        <Text style={styles.backText}>{t('back')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg, justifyContent: 'center' },
  center: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center' },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.white, textAlign: 'center' },
  sub: { ...Fonts.regular, fontSize: 14, color: Colors.muted, textAlign: 'center', marginTop: 8 },
  tier: { ...Fonts.bold, fontSize: 13, color: Colors.primary, textAlign: 'center', marginTop: 12 },
  cta: {
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.lg,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  back: { alignItems: 'center', marginTop: 12, minHeight: 44, justifyContent: 'center' },
  backText: { ...Fonts.bold, fontSize: 14, color: Colors.muted },
});
