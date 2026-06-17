import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAuthListener, useNotifications } from '../../shared/hooks';
import { useAuthStore } from '../../shared/store';

// Register the background location task BEFORE any navigation renders.
// The module-level TaskManager.defineTask call inside this import is what
// registers it — it must run at app startup, not inside a component.
import '../../shared/backgroundLocation';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useAuthListener(['delivery_agents']);
  useNotifications();
  const { isLoading } = useAuthStore();

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="order/[id]" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="parcel/[id]" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="notifications" />
      </Stack>
    </GestureHandlerRootView>
  );
}
