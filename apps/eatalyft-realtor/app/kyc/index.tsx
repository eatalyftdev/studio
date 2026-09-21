import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { S, Cta } from '../lib/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/store';

type Status = 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';

function openBrowser(url: string): Promise<unknown> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const WB = require('expo-web-browser') as { openBrowserAsync: (u: string) => Promise<unknown> };
    if (WB?.openBrowserAsync) return WB.openBrowserAsync(url);
  } catch {
    // fallback below
  }
  return Linking.openURL(url);
}

export default function RealtorKycScreen() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('NOT_STARTED');
  const [tier, setTier] = useState(0);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const polling = useRef(false);

  const load = useCallback(async () => {
    try {
      const j = await api.get<{ status: Status; tier: number }>('/api/kyc/status');
      setStatus(j.status);
      setTier(j.tier);
      useSession.getState().setKyc(j.status, j.tier);
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => setLoading(false));
  }, [load]);

  useEffect(() => {
    const sub = ExpoLinking.addEventListener('url', ({ url }) => {
      if (!url.startsWith('eatalyft-realtor://kyc/return') || polling.current) return;
      polling.current = true;
      (async () => {
        for (let i = 0; i < 24; i++) {
          await new Promise((r) => setTimeout(r, 5000));
          try {
            const j = await api.get<{ status: Status; tier: number }>('/api/kyc/status');
            setStatus(j.status);
            setTier(j.tier);
            if (j.status === 'VERIFIED' || j.status === 'REJECTED' || j.status === 'EXPIRED') break;
          } catch {
            // keep polling
          }
        }
        polling.current = false;
      })().catch(() => {
        polling.current = false;
      });
    });
    return () => sub.remove();
  }, []);

  const launch = async (retry: boolean) => {
    setWorking(true);
    setError(null);
    try {
      const res = retry
        ? await api.post<{ alreadyVerified: boolean; url: string | null }>('/api/kyc/retry', { tier: 1, callback: 'eatalyft-realtor://kyc/return' })
        : await api.post<{ alreadyVerified: boolean; url: string | null }>('/api/kyc/start', { tier: 1, callback: 'eatalyft-realtor://kyc/return' });
      if (res.alreadyVerified) {
        await load();
        router.replace('/(tabs)/dashboard' as never);
        return;
      }
      if (!res.url) throw new Error('No verification URL returned.');
      await openBrowser(res.url);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start verification.');
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <View style={S.container}>
        <Text style={S.sub}>Loading…</Text>
      </View>
    );
  }

  const verified = status === 'VERIFIED';

  return (
    <View style={S.container}>
      <Text style={S.title}>Identity verification</Text>
      <Text style={S.sub}>
        {verified
          ? `Verified · Tier ${tier}. You can publish listings.`
          : 'Mandatory before publishing. Browse freely until then — your dashboard unlocks fully once verified.'}
      </Text>
      {error && <Text style={S.error} accessibilityRole="alert">{error}</Text>}
      {!verified && (
        <Cta
          title={working ? 'Opening…' : status === 'NOT_STARTED' ? 'Start verification' : 'Retry verification'}
          onPress={() => launch(status === 'REJECTED' || status === 'EXPIRED')}
          disabled={working}
        />
      )}
      {verified && <Cta title="Go to dashboard" onPress={() => router.replace('/(tabs)/dashboard' as never)} />}
    </View>
  );
}
