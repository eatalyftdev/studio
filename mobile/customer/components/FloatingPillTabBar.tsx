import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEataTheme } from '../theme/provider';

const ITEMS = [
  { route: 'index', label: 'Home', icon: 'home-outline' as const, activeIcon: 'home' as const },
  { route: 'wallet', label: 'Wallet', icon: 'wallet-outline' as const, activeIcon: 'wallet' as const },
  { route: 'activity', label: 'Activity', icon: 'receipt-outline' as const, activeIcon: 'receipt' as const },
  { route: 'profile', label: 'Profile', icon: 'person-outline' as const, activeIcon: 'person' as const },
];

export default function FloatingPillTabBar({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const { colors } = useEataTheme();
  const widths = useRef(ITEMS.map((_, index) => new Animated.Value(index === state.index ? 94 : 42))).current;

  useEffect(() => {
    ITEMS.forEach((_, index) => {
      Animated.spring(widths[index], {
        toValue: index === state.index ? 94 : 42,
        stiffness: 260,
        damping: 24,
        mass: 0.8,
        useNativeDriver: false,
      }).start();
    });
  }, [state.index, widths]);

  return (
    <View pointerEvents="box-none" style={[styles.host, { bottom: Math.max(insets.bottom, 10) + 12 }]}>
      <View style={[styles.pill, { backgroundColor: colors.inverseSurface || '#252B29', borderColor: colors.outlineVariant }]}>
        {ITEMS.map((item, index) => {
          const selected = state.routes[state.index]?.name === item.route;
          const route = state.routes.find((candidate: any) => candidate.name === item.route);
          if (!route) return null;
          return (
            <Pressable
              key={item.route}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected }}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!selected && !event.defaultPrevented) navigation.navigate(item.route);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              style={styles.tabTouch}
            >
              <Animated.View
                style={[
                  styles.tab,
                  {
                    width: widths[index],
                    backgroundColor: selected ? (colors.surfaceContainerLowest || '#FFFFFF') : 'transparent',
                  },
                ]}
              >
                <Ionicons
                  name={selected ? item.activeIcon : item.icon}
                  size={20}
                  color={selected ? (colors.onSurface || '#181C1C') : (colors.inverseOnSurface || '#E0E3E1')}
                />
                {selected ? (
                  <Animated.Text numberOfLines={1} style={[styles.label, { color: colors.onSurface || '#181C1C' }]}>
                    {item.label}
                  </Animated.Text>
                ) : null}
              </Animated.View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 100 },
  pill: {
    minHeight: 50,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 12,
  },
  tabTouch: { minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  tab: { height: 40, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, overflow: 'hidden' },
  label: { fontSize: 11, fontWeight: '800' },
});
