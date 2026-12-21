import { useEffect, useRef } from 'react';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAuthListener, useNotifications } from '@shared/hooks';
import { useAuthStore } from '@shared/store';
import { onNotificationTap, configureForegroundHandler } from '@shared/push';
import { ensurePushWithPrePrompt } from '@shared/permissions';
import { initMobileAnalytics, identifyMobileUser } from '@shared/analytics';
import { useCurrencyStore } from '@shared/fx';
import { useLocaleStore } from '@shared/locale';
import { ErrorBoundary } from '@shared/ErrorBoundary';
import { initSentry } from '@shared/sentry';
import { EataThemeProvider, useEataTheme } from '../theme/provider';

SplashScreen.preventAutoHideAsync();

initSentry(process.env.EXPO_PUBLIC_SENTRY_DSN);

export default function RootLayout() {
  return (
    <EataThemeProvider>
      <RootNavigator />
    </EataThemeProvider>
  );
}

function RootNavigator() {
  useAuthListener(['users']);
  useNotifications();

  const { mode } = useEataTheme();
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const { isLoading, user } = useAuthStore();
  const initCurrency = useCurrencyStore((state) => state.init);
  const initLocale = useLocaleStore((state) => state.init);
  const pendingProtectedRoute = useRef<string | null>(null);
  const pushPromptedRef = useRef(false);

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

  // Ask contextually after sign-in, never during cold app startup.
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

  useEffect(() => {
    const subscription = onNotificationTap({
      push: (href: string) => router.push(href as never),
    });
    return () => subscription.remove();
  }, [router]);

  // Signup deep links restart the server-controlled phone verification flow.
  useEffect(() => {
    const subscription = ExpoLinking.addEventListener('url', ({ url }) => {
      if (url.startsWith('eatalyft://signup')) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
        const { useSignupStore } = require('@shared/signup') as typeof import('@shared/signup');
        useSignupStore.getState().reset();
        router.push('/signup/phone' as never);
      }
    });
    return () => subscription.remove();
  }, [router]);

  // Keep the originally requested protected route while the user signs in.
  // The Firebase auth state, not this navigation guard, remains authoritative.
  useEffect(() => {
    if (isLoading) return;

    const root = String(segments[0] || '');
    const isPublicRoute = root === '(auth)' || root === 'signup' || root === 'onboarding';

    if (!user && !isPublicRoute) {
      if (pathname && pathname !== '/') {
        pendingProtectedRoute.current = pathname;
      }
      router.replace('/(auth)/login' as never);
      return;
    }

    if (user && root === '(auth)') {
      const destination = pendingProtectedRoute.current;
      pendingProtectedRoute.current = null;
      router.replace((destination || '/(tabs)') as never);
    }
  }, [isLoading, user?.uid, segments, pathname, router]);

  useEffect(() => {
    if (!isLoading) void SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;

  return (
    <ErrorBoundary appName="customer">
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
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
