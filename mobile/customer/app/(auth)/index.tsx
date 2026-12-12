import { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { triggerTapFeedback } from '../../components/ui/FintechFeedback';

export default function BrandSplashScreen() {
  const router = useRouter();
  const scaleAnim = useRef(new Animated.Value(0.88)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, friction: 6, tension: 65, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 550, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, scaleAnim]);

  const continueToOnboarding = () => {
    triggerTapFeedback();
    router.push('/(auth)/onboarding');
  };

  return (
    <LinearGradient
      colors={['#1A0506', EataTokens.colors.bg, '#050505']}
      locations={[0, 0.48, 1]}
      style={styles.container}
    >
      {/* Floating Fintech Glass Pills inspired by dark splash reference */}
      <View style={styles.topBadgesRow}>
        <View style={styles.glassPill}>
          <View style={styles.liveDot} />
          <Text style={styles.glassPillText}>Fintech & Mobility</Text>
        </View>
        <View style={styles.glassPill}>
          <Text style={styles.glassPillText}>190+ Countries</Text>
        </View>
      </View>

      {/* Center Logo Placeholder (Ready for redesigned EataLyft emblem) */}
      <Animated.View
        style={[
          styles.logoCluster,
          { opacity: fadeAnim, transform: [{ scale: scaleAnim }] },
        ]}
      >
        <View style={styles.outerGlowRing}>
          <LinearGradient
            colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
            style={styles.logoMarkBox}
          >
            <Text style={styles.logoInitials}>EL</Text>
          </LinearGradient>
        </View>

        <Text style={styles.brandTitle}>
          EATA<Text style={styles.brandTitleRed}>LYFT</Text>
        </Text>
        <Text style={styles.logoSlotNote}>BRAND EMBLEM PLACEHOLDER</Text>
      </Animated.View>

      {/* Bottom Headline & CTA */}
      <Animated.View style={[styles.bottomBlock, { opacity: fadeAnim }]}>
        <Text style={styles.headline}>
          Move freely.{'\n'}Pay without borders.
        </Text>
        <Text style={styles.subtitle}>
          Bus tickets, global eSIMs, gift cards, bills, and instant transfers in one unified super-app.
        </Text>

        <TouchableOpacity
          style={styles.primaryCta}
          onPress={continueToOnboarding}
          activeOpacity={0.88}
        >
          <Text style={styles.primaryCtaText}>Explore EataLyft</Text>
          <Text style={styles.primaryCtaArrow}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryLink}
          onPress={() => {
            triggerTapFeedback();
            router.push('/(auth)/login');
          }}
        >
          <Text style={styles.secondaryLinkText}>
            Already have an account? <Text style={styles.secondaryLinkBold}>Sign In</Text>
          </Text>
        </TouchableOpacity>
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 62,
    paddingBottom: 42,
    justifyContent: 'space-between',
  },
  topBadgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  glassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(227,30,36,0.35)',
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    gap: 7,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: EataTokens.colors.primary,
  },
  glassPillText: {
    color: EataTokens.colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  logoCluster: {
    alignItems: 'center',
  },
  outerGlowRing: {
    width: 118,
    height: 118,
    borderRadius: 36,
    backgroundColor: 'rgba(227,30,36,0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(227,30,36,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  logoMarkBox: {
    width: 88,
    height: 88,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoInitials: {
    color: EataTokens.colors.white,
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: 1,
  },
  brandTitle: {
    color: EataTokens.colors.white,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 2,
  },
  brandTitleRed: {
    color: EataTokens.colors.primary,
  },
  logoSlotNote: {
    marginTop: 8,
    color: EataTokens.colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  bottomBlock: {
    gap: 14,
  },
  headline: {
    color: EataTokens.colors.white,
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 36,
  },
  subtitle: {
    color: EataTokens.colors.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  primaryCta: {
    marginTop: 6,
    backgroundColor: EataTokens.colors.primary,
    borderRadius: EataTokens.radius.pill,
    paddingVertical: 17,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primaryCtaText: {
    color: EataTokens.colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  primaryCtaArrow: {
    color: EataTokens.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  secondaryLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  secondaryLinkText: {
    color: EataTokens.colors.textSecondary,
    fontSize: 13,
  },
  secondaryLinkBold: {
    color: EataTokens.colors.white,
    fontWeight: '700',
  },
});