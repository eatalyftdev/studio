/**
 * Customer app — Identity Verification screen (Phase 2).
 * Status → Didit session (POST /api/kyc/didit/session) → in-app browser → poll /api/kyc/didit/status → Account Verified.
 * expo-web-browser is optional: falls back to the system browser.
 * Install: npx expo install expo-web-browser
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Linking, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { Colors, Fonts, Spacing, BorderRadius } from '@shared/theme';
import { useLocaleStore } from '@shared/locale';
import { api, ApiError } from '@shared/api';

type DiditStatus = 'Approved' | 'Declined' | 'In Review';

interface KycState {
  status: 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  tier: number;
  attempts: number;
  verifiedAt: string | null;
  rejectedReasonCode: string | null;
  currentSession: { providerSessionId: string; providerStatus: string | null; tierTarget: number } | null;
}

interface DiditSessionResponse {
  sessionId: string;
  url: string;
  status: DiditStatus;
  uid: string;
  createdAt: number;
}

interface DiditStatusResponse {
  sessionId: string;
  status: DiditStatus;
  uid?: string;
  createdAt?: number;
}

function mapDiditStatus(status: DiditStatus): KycState['status'] {
  switch (status) {
    case 'Approved':
      return 'VERIFIED';
    case 'Declined':
      return 'REJECTED';
    case 'In Review':
      return 'IN_REVIEW';
  }
}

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
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const polling = useRef(false);

  const load = useCallback(async () => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get<DiditStatusResponse>(`/api/kyc/didit/status?sessionId=${encodeURIComponent(sessionId)}`);
      const mapped: KycState = {
        status: mapDiditStatus(res.status),
        tier: state?.tier ?? 1,
        attempts: state?.attempts ?? 0,
        verifiedAt: res.status === 'Approved' ? new Date().toISOString() : state?.verifiedAt ?? null,
        rejectedReasonCode: res.status === 'Declined' ? 'declined' : null,
        currentSession: {
          providerSessionId: res.sessionId,
          providerStatus: res.status,
          tierTarget: state?.currentSession?.tierTarget ?? 1,
        },
      };
      setState(mapped);
    } catch {
      // offline — keep last
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, [load]);

  // Deep-link return: eatalyft://kyc/return → poll server truth to terminal.
  useEffect(() => {
    const sub = ExpoLinking.addEventListener('url', ({ url }) => {
      if (!url.startsWith('eatalyft://kyc/return') || polling.current) return;
      polling.current = true;
      setLoading(true);
      load()
        .catch(() => {})
        .finally(() => {
          polling.current = false;
          setLoading(false);
        });
    });
    return () => sub.remove();
  }, [load]);

  const launch = async (retry: boolean) => {
    setWorking(true);
    try {
      const body: { kind?: string } = {};
      const res = await api.post<DiditSessionResponse>('/api/kyc/didit/session', body);
      setSessionId(res.sessionId);
      if (!res.url) throw new Error('No verification URL returned.');
      await openBrowser(res.url);
      // Browser closed (or deep link missed) → refresh once.
      await load();
    } catch (e: unknown) {
      Alert.alert('Error', e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Could not start verification.');
    } finally {
      setWorking(false);
    }
  };

  if (loading || (!state && !sessionId)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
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
  }[state?.status ?? 'NOT_STARTED'];
  const terminal = state?.status === 'VERIFIED' || state?.status === 'REJECTED' || state?.status === 'EXPIRED';
  const retryMode = state?.status === 'REJECTED' || state?.status === 'EXPIRED';
  const verified = state?.status === 'VERIFIED';

  return (
    <View style={styles.container}>
      {verified ? (
        <View style={styles.verifiedCard}>
          <View style={styles.verifiedIcon}>âœ…</View>
          <Text style={styles.verifiedTitle}>{t('account_verified')}</Text>
          <Text style={styles.verifiedSub}>{t('account_verified_sub')}</Text>
          <TouchableOpacity
            style={styles.verifiedCta}
            onPress={() => router.replace('/(tabs)' as never)}
            accessibilityRole="button"
            accessibilityLabel={t('back_to_dashboard')}
          >
            <Text style={styles.verifiedCtaText}>{t('back_to_dashboard')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.sub}>{copy.sub}</Text>
          {!terminal || retryMode ? (
            <TouchableOpacity
              style={styles.cta}
              onPress={() => launch(retryMode)}
              disabled={working}
              accessibilityRole="button"
              accessibilityLabel={retryMode ? t('kyc_retry') : state?.status === 'PENDING' ? t('kyc_continue') : t('kyc_start')}
            >
              <Text style={styles.ctaText}>
                {working ? t('loading') : retryMode ? t('kyc_retry') : state?.status === 'PENDING' ? t('kyc_continue') : t('kyc_start')}
              </Text>
            </TouchableOpacity>
          ) : null}
        </>
      )}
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
  verifiedCard: { alignItems: 'center', padding: Spacing.lg },
  verifiedIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: `${Colors.success}18`, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
  verifiedTitle: { ...Fonts.extrabold, fontSize: 24, color: Colors.white, textAlign: 'center', marginBottom: 8 },
  verifiedSub: { ...Fonts.regular, fontSize: 14, color: Colors.muted, textAlign: 'center', marginBottom: 24, paddingHorizontal: 16 },
  verifiedCta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center', width: '100%' },
  verifiedCtaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
});
