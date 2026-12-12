import { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '@theme/tokens';

function AnimatedTabIcon({
  name,
  label,
  focused,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  focused: boolean;
}) {
  const scale = useRef(new Animated.Value(focused ? 1.08 : 1)).current;
  const translateY = useRef(new Animated.Value(focused ? -2 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: focused ? 1.08 : 1,
        friction: 6,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: focused ? -2 : 0,
        friction: 6,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();
  }, [focused, scale, translateY]);

  return (
    <Animated.View style={[styles.tabItem, { transform: [{ scale }, { translateY }] }]}>
      <View style={[styles.pill, focused && styles.pillActive]}>
        <Ionicons
          name={name}
          size={20}
          color={focused ? EataTokens.colors.white : EataTokens.colors.textMuted}
        />
      </View>
      <Text style={[styles.label, focused && styles.labelActive]} numberOfLines={1}>
        {label}
      </Text>
    </Animated.View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'shift',
        tabBarShowLabel: false,
        tabBarStyle: styles.tabBar,
      }}
      screenListeners={{
        tabPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon name={focused ? 'home' : 'home-outline'} label="Home" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="rides"
        options={{
          title: 'Travel',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon name={focused ? 'bus' : 'bus-outline'} label="Travel" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="food"
        options={{
          title: 'Explore',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon name={focused ? 'sparkles' : 'sparkles-outline'} label="Explore" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon name={focused ? 'wallet' : 'wallet-outline'} label="Wallet" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon name={focused ? 'person' : 'person-outline'} label="Profile" focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#0E0E10',
    borderTopWidth: 1,
    borderTopColor: EataTokens.colors.border,
    height: Platform.OS === 'ios' ? 86 : 70,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 62,
    gap: 3,
  },
  pill: {
    width: 42,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: EataTokens.colors.primary,
  },
  label: {
    color: EataTokens.colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  labelActive: {
    color: EataTokens.colors.white,
  },
});