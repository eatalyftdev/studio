import { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { triggerTapFeedback } from '@components/ui/FintechFeedback';

export default function BrandSplashScreen() {
  const router = useRouter();
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -7, duration: 1800, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 1800, useNativeDriver: true }),
      ])
    ).start();
  }, [fadeAnim, floatAnim, scaleAnim]);

  return (
    <View style={styles.root}>
      {/* Background Dark Fintech Artwork from UI Kit */}
      <Image
        source={require('../../assets/ui-kit/gradient-dark-mode-app-template/9059721.jpg')}
        style={styles.bgArt}
        resizeMode="cover"
      />
      <LinearGradient
        colors={['rgba(10,10,10,0.72)', 'rgba(22,4,6,0.88)', '#0A0A0A']}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Floating Glass Status Badges */}
      <Animated.View style={[styles.topRow, { transform: [{ translateY: floatAnim }] }]}>
        <View style={styles.glassBadge}>
          <View style={styles.pulseDot} />
          <Text style={styles.glassBadgeText}>EataPay Core v2</Text>
        </View>
        <View style={styles.glassBadge}>
          <Text style={styles.glassBadgeText}>190+ Countries</Text>
        </View>
      </Animated.View>

      {/* Center Logo Emblem Card */}
      <Animated.View style={[styles.centerHero, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.emblemOuter}>
          <LinearGradient
            colors={[EataTokens.colors.primary, '#7F1D1D']}
            style={styles.emblemCore}
          >
            <Text style={styles.emblemLetters}>EL</Text>
          </LinearGradient>
        </View>
        <Text style={styles.brandWordmark}>
          EATA<Text style={{ color: EataTokens.colors.primary }}>LYFT</Text>
        </Text>
        <View style={styles.logoSlotPill}>
          <Text style={styles.logoSlotText}>CUSTOM LOGO SLOT • READY FOR ASSET</Text>
        </View>
      </Animated.View>

      {/* Bottom Glass Action Sheet */}
      <Animated.View style={[styles.bottomGlass, { opacity: fadeAnim }]}>
        <Text style={styles.title}>Move freely.{'\n'}Pay without borders.</Text>
        <Text style={styles.subtitle}>
          Intercity bus tickets, instant global eSIMs, digital gift cards, bill pay, and cross-border transfers.
        </Text>

        <TouchableOpacity
          style={styles.ctaPrimary}
          activeOpacity={0.9}
          onPress={() => {
            triggerTapFeedback();
            router.push('/(auth)/onboarding');
          }}
        >
          <Text style={styles.ctaPrimaryText}>Get Started</Text>
          <Text style={styles.ctaArrow}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.ctaSecondary}
          onPress={() => {
            triggerTapFeedback();
            router.push('/(auth)/login');
          }}
        >
          <Text style={styles.ctaSecondaryText}>
            Already have an account? <Text style={styles.ctaSecondaryBold}>Sign In</Text>
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0A0A', justifyContent: 'space-between', padding: 22, paddingTop: 58, paddingBottom: 34 },
  bgArt: { ...StyleSheet.absoluteFill, opacity: 0.34 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  glassBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(20,20,22,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(227,30,36,0.45)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pulseDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: EataTokens.colors.primary },
  glassBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  centerHero: { alignItems: 'center', gap: 10 },
  emblemOuter: {
    width: 112,
    height: 112,
    borderRadius: 34,
    backgroundColor: 'rgba(227,30,36,0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(227,30,36,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#E31E24',
    shadowOpacity: 0.45,
    shadowRadius: 24,
  },
  emblemCore: { width: 84, height: 84, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  emblemLetters: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: 1 },
  brandWordmark: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: 2.5, marginTop: 4 },
  logoSlotPill: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  logoSlotText: { color: '#A1A1AA', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  bottomGlass: {
    backgroundColor: 'rgba(18,18,20,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: 28,
    padding: 22,
    gap: 12,
  },
  title: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', lineHeight: 34 },
  subtitle: { color: '#A1A1AA', fontSize: 13.5, lineHeight: 20 },
  ctaPrimary: {
    marginTop: 4,
    backgroundColor: EataTokens.colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaPrimaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  ctaArrow: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  ctaSecondary: { alignItems: 'center', paddingTop: 4 },
  ctaSecondaryText: { color: '#A1A1AA', fontSize: 13 },
  ctaSecondaryBold: { color: '#FFFFFF', fontWeight: '800' },
});