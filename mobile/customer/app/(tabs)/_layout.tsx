import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EataTokens } from '@theme/tokens';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: EataTokens.colors.surface,
          borderTopColor: EataTokens.colors.border,
          borderTopWidth: 1,
          height: 68,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarActiveTintColor: EataTokens.colors.primaryLight,
        tabBarInactiveTintColor: EataTokens.colors.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'grid' : 'grid-outline'}
              size={22}
              color={focused ? EataTokens.colors.primaryLight : EataTokens.colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="bus"
        options={{
          title: 'Bus',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'bus' : 'bus-outline'}
              size={22}
              color={focused ? EataTokens.colors.primaryLight : EataTokens.colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="services"
        options={{
          title: 'Boxo Apps',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'apps' : 'apps-outline'}
              size={22}
              color={focused ? EataTokens.colors.primaryLight : EataTokens.colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'wallet' : 'wallet-outline'}
              size={22}
              color={focused ? EataTokens.colors.primaryLight : EataTokens.colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={22}
              color={focused ? EataTokens.colors.primaryLight : EataTokens.colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen name="food" options={{ href: null }} />
      <Tabs.Screen name="rides" options={{ href: null }} />
    </Tabs>
  );
}