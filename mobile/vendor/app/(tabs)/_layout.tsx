import { useEffect } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { Colors } from '../../../shared/theme';
import { useAuthStore, useOrderStore } from '../../../shared/store';
import { registerFcmToken } from '../../../shared/hooks';

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{icon}</Text>;
}

export default function VendorTabsLayout() {
  const { user, isAuthenticated } = useAuthStore();
  const { pendingOrders } = useOrderStore();
  const router = useRouter();

  useEffect(() => {
    if (!isAuthenticated) { router.replace('/(auth)'); return; }
    if (user?.uid) registerFcmToken(user.uid);
  }, [isAuthenticated, user]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: ({ focused }) => <TabIcon icon="📊" focused={focused} /> }} />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarIcon: ({ focused }) => <TabIcon icon="🍽️" focused={focused} />,
          tabBarBadge: pendingOrders.length > 0 ? pendingOrders.length : undefined,
        }}
      />
      <Tabs.Screen name="menu" options={{ title: 'Menu', tabBarIcon: ({ focused }) => <TabIcon icon="📋" focused={focused} /> }} />
      <Tabs.Screen name="analytics" options={{ title: 'Analytics', tabBarIcon: ({ focused }) => <TabIcon icon="📈" focused={focused} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ focused }) => <TabIcon icon="🏪" focused={focused} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#111111', borderTopColor: '#2D2D2D',
    borderTopWidth: 1, height: 80, paddingBottom: 16, paddingTop: 8,
  },
  tabLabel: { fontSize: 10, fontWeight: '600' },
});
