import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAuthListener, useNotifications } from '../../shared/hooks';
import { useAuthStore } from '../../shared/store';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useAuthListener(['users']);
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
        <Stack.Screen name="ride/[id]" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="food/[restaurantId]" />
        <Stack.Screen name="parcel/index" />
        <Stack.Screen name="notifications" />
      </Stack>
    </GestureHandlerRootView>
  );
}
