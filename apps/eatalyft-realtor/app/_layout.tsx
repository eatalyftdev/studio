import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SplashScreen from 'expo-splash-screen';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useSession } from '../lib/store';
import { ErrorBoundary, initSentry } from '../lib/ErrorBoundary';

SplashScreen.preventAutoHideAsync();

initSentry(process.env.EXPO_PUBLIC_SENTRY_DSN);

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      useSession.getState().setSession(user?.uid ?? null);
      SplashScreen.hideAsync().catch(() => {});
      const inAuth = segments[0] === '(auth)';
      if (!user && !inAuth) router.replace('/(auth)/welcome' as never);
      if (user && inAuth) router.replace('/(auth)/location' as never);
    });
    return unsub;
  }, [router, segments]);

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="kyc/index" options={{ presentation: 'modal' }} />
          <Stack.Screen name="listings/new" />
          <Stack.Screen name="listings/[id]" />
        </Stack>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

