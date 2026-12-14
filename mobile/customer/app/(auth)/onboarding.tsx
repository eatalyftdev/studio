import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions, FlatList, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '@theme/tokens';
import { SlideInBox } from '@components/ui/FintechMotion';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    id: '1',
    badge: 'INTERCITY BUS & AGENCIES',
    title: 'Book Verified Bus Seats in Seconds',
    subtitle: 'Pick your exact seat, apply agency or sub-agent codes, and board with an instant QR digital pass.',
    icon: 'bus' as const,
  },
  {
    id: '2',
    badge: 'BOXO MINI-APPS & DIGITAL',
    title: 'Global eSIMs, Gift Cards & Game Top-Ups',
    subtitle: 'Instant eSIM QR activation across 150+ countries, digital gift cards, and gaming credits stored in your vault.',
    icon: 'globe' as const,
  },
  {
    id: '3',
    badge: 'EATAPAY SUPER WALLET',
    title: 'Multi-Currency FX, Bills & Hotels (Coming Soon)',
    subtitle: 'Send XAF, USD, EUR & NGN with 256-bit Safe PIN protection. Realtor & Hotel stays launching soon.',
    icon: 'wallet' as const,
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (index < SLIDES.length - 1) {
      listRef.current?.scrollToIndex({ index: index + 1, animated: true });
      setIndex(index + 1);
    } else {
      router.replace('/(auth)/register');
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View style={styles.logoMark}>
            <Ionicons name="flash" size={16} color="#101414" />
          </View>
          <Text style={styles.brandText}>EataLyft</Text>
        </View>
        <Pressable onPress={() => router.replace('/(auth)/login')}>
          <Text style={styles.skipText}>Sign In</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        onMomentumScrollEnd={(e) => {
          const next = Math.round(e.nativeEvent.contentOffset.x / width);
          setIndex(next);
        }}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <SlideInBox delay={60}>
              <LinearGradient
                colors={['rgba(15,118,110,0.28)', 'rgba(24,28,28,0.95)']}
                style={styles.heroCard}
              >
                <View style={styles.iconRing}>
                  <Ionicons name={item.icon} size={46} color={EataTokens.colors.primaryLight} />
                </View>
                <View style={styles.pillBadge}>
                  <Text style={styles.pillText}>{item.badge}</Text>
                </View>
              </LinearGradient>
            </SlideInBox>

            <SlideInBox delay={140} style={styles.copyBlock}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.subtitle}>{item.subtitle}</Text>
            </SlideInBox>
          </View>
        )}
      />

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View key={s.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>

        <Pressable style={styles.primaryBtn} onPress={handleNext}>
          <LinearGradient
            colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.primaryBtnInner}
          >
            <Text style={styles.primaryBtnText}>
              {index === SLIDES.length - 1 ? 'Create EataPay Account' : 'Continue'}
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg, paddingTop: 52, paddingBottom: 32 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoMark: { width: 28, height: 28, borderRadius: 8, backgroundColor: EataTokens.colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  skipText: { color: EataTokens.colors.primaryLight, fontSize: 14, fontWeight: '700' },
  slide: { paddingHorizontal: 24, justifyContent: 'center', gap: 28 },
  heroCard: {
    height: 260,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: EataTokens.colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  iconRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(15,118,110,0.22)',
    borderWidth: 1.5,
    borderColor: EataTokens.colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBadge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(16,20,20,0.75)',
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
  },
  pillText: { color: EataTokens.colors.primaryLight, fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  copyBlock: { gap: 10 },
  title: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.6, lineHeight: 34 },
  subtitle: { color: EataTokens.colors.textSecondary, fontSize: 15, lineHeight: 22 },
  footer: { paddingHorizontal: 24, gap: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: EataTokens.colors.border },
  dotActive: { width: 26, backgroundColor: EataTokens.colors.primaryLight },
  primaryBtn: { borderRadius: 999, overflow: 'hidden' },
  primaryBtnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});