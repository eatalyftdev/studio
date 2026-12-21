import { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import * as ExpoLinking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAuthListener, useNotifications } from '@shared/hooks';
import { useAuthStore } from '@shared/store';
import { registerForPushNotifications, onNotificationTap } from '@shared/push';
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
  const { isLoading, user } = useAuthStore();
  const initCurrency = useCurrencyStore((s) => s.init);
  const initLocale = useLocaleStore((s) => s.init);

  useEffect(() => {
    initCurrency().catch(() => {});
    initLocale().catch(() => {});
  }, [initCurrency, initLocale]);

  // Register a device token only after Firebase has restored an authenticated
  // customer and the user has already granted notification permission.
  useEffect(() => {
    if (!user?.uid) return;
    registerForPushNotifications('customer').catch((error) => {
      console.warn('[push] customer token registration failed:', error);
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
          <Stack.Screen name="ride/[id]" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="food/[restaurantId]" />
          <Stack.Screen name="parcel/index" />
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
