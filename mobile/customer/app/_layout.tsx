import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAuthListener, useNotifications } from '@shared/hooks';
import { useAuthStore } from '@shared/store';
import { onNotificationTap, configureForegroundHandler } from '@shared/push';
import { ensurePushWithPrePrompt } from '@shared/permissions';
import { useRef } from 'react';
import { initMobileAnalytics, identifyMobileUser } from '@shared/analytics';
import { useCurrencyStore } from '@shared/fx';
import { useLocaleStore } from '@shared/locale';
import { ErrorBoundary } from '@shared/ErrorBoundary';
import { initSentry } from '@shared/sentry';
import { EataThemeProvider, useEataTheme } from '../theme/provider';

SplashScreen.preventAutoHideAsync();

initSentry(process.env.EXPO_PUBLIC_SENTRY_DSN);
export default function RootLayout() {
  return <EataThemeProvider><RootNavigator /></EataThemeProvider>;
}

function RootNavigator() {
  useAuthListener(['users']);
  useNotifications();
  const { mode } = useEataTheme();
  const router = useRouter();
  const segments = useSegments();
  const { isLoading, user } = useAuthStore();
  const initCurrency = useCurrencyStore((s) => s.init);
  const initLocale = useLocaleStore((s) => s.init);

  useEffect(() => {
    initCurrency().catch(() => {});
    initLocale().catch(() => {});
  }, [initCurrency, initLocale]);

  useEffect(() => {
    configureForegroundHandler();
    initMobileAnalytics();
  }, []);

  useEffect(() => {
    if (user?.uid) identifyMobileUser(user.uid, user.role);
  }, [user?.uid, user?.role]);

  // Ask contextually after sign-in, never during cold app startup. The
  // helper respects "Not now" and registers only after OS permission is granted.
  const pushPromptedRef = useRef(false);
  useEffect(() => {
    if (!user?.uid || pushPromptedRef.current) return;
    pushPromptedRef.current = true;
    ensurePushWithPrePrompt('customer', {
      title: 'Stay updated with EataLyft',
      body: 'Receive bus ticket updates, payment confirmations and important account alerts.',
      allowLabel: 'Enable notifications',
      laterLabel: 'Not now',
    }).catch((error) => {
      console.warn('[push] customer notification setup failed:', error);
    });
  }, [user?.uid]);

  // Notification deep links are registered once at the navigation root.
  useEffect(() => {
    const subscription = onNotificationTap({
      push: (href: string) => router.push(href as never),
    });
    return () => subscription.remove();
  }, [router]);

  // Deep-link resume: eatalyft://signup → restart at the phone step
  // (server owns the real state; the client never trusts the link).
  useEffect(() => {
    const sub = ExpoLinking.addEventListener('url', ({ url }) => {
      if (url.startsWith('eatalyft://signup')) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
        const { useSignupStore } = require('@shared/signup') as typeof import('@shared/signup');
        useSignupStore.getState().reset();
        router.push('/signup/phone' as never);
      }
    });
    return () => sub.remove();
  }, [router]);

  // Guard protected customer routes using the canonical Firebase SDK session.
  // Keep onboarding/signup available before authentication and PIN setup after signup.
  useEffect(() => {
    if (isLoading) return;
    const root = String(segments[0] || '');
    if (!user && root !== '(auth)' && root !== 'signup' && root !== 'onboarding') {
      router.replace('/(auth)/login' as never);
    } else if (user && root === '(auth)') {
      router.replace('/(tabs)' as never);
    }
  }, [isLoading, user?.uid, segments, router]);

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;

  return (
    <ErrorBoundary appName="customer">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style={mode === "light" ? "dark" : "light"} />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="stitch-preview" />
          <Stack.Screen name="signup" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="kyc/index" options={{ presentation: 'modal' }} />
          <Stack.Screen name="wallet/send" />
          <Stack.Screen name="wallet/convert" />
          <Stack.Screen name="account/delete" options={{ presentation: 'modal' }} />
          <Stack.Screen name="account/currency" options={{ presentation: 'modal' }} />
        </Stack>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
