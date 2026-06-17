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
  const isShop = user?.role === 'shop';

  useEffect(() => {
    if (!isAuthenticated) { router.replace('/(auth)'); return; }
    if (user?.uid) registerFcmToken(user.uid);
  }, [isAuthenticated, user]);

  const accentColor = isShop ? '#F59E0B' : Colors.primary;
  const ordersIcon = isShop ? '🛍️' : '🍽️';
  const menuLabel  = isShop ? 'Products' : 'Menu';
  const menuIcon   = isShop ? '📦' : '📋';
  const profileLabel = isShop ? 'Shop' : 'Profile';
  const profileIcon  = isShop ? '🛒' : '🏪';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: accentColor,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: ({ focused }) => <TabIcon icon="📊" focused={focused} /> }} />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          tabBarIcon: ({ focused }) => <TabIcon icon={ordersIcon} focused={focused} />,
          tabBarBadge: pendingOrders.length > 0 ? pendingOrders.length : undefined,
        }}
      />
      <Tabs.Screen name="menu" options={{ title: menuLabel, tabBarIcon: ({ focused }) => <TabIcon icon={menuIcon} focused={focused} /> }} />
      <Tabs.Screen name="analytics" options={{ title: 'Analytics', tabBarIcon: ({ focused }) => <TabIcon icon="📈" focused={focused} /> }} />
      <Tabs.Screen name="profile" options={{ title: profileLabel, tabBarIcon: ({ focused }) => <TabIcon icon={profileIcon} focused={focused} /> }} />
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
