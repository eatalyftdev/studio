import { useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { triggerTapFeedback } from '@components/ui/FintechFeedback';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    id: 'bus',
    step: '01',
    eyebrow: 'MOBILITY & COACH TICKETING',
    title: 'Book Bus Tickets &\nTravel at Ease',
    desc: 'Compare verified partner agencies, pick your exact coach seat, and board with an instant QR pass.',
    icon: 'bus' as const,
    cardTitle: 'Douala → Yaoundé',
    cardSub: 'VIP Executive Coach • Seat 04A',
    cardBadge: 'CONFIRMED',
    pillA: 'Live Seat Selection',
    pillB: 'Instant QR Boarding',
  },
  {
    id: 'esim',
    step: '02',
    eyebrow: 'GLOBAL CONNECTIVITY & VAULT',
    title: 'Buy Global eSIMs &\nRedeem Gift Cards',
    desc: 'Activate high-speed 5G roaming data across 190+ countries or redeem digital gift cards in seconds.',
    icon: 'globe-outline' as const,
    cardTitle: 'Global 5G Travel eSIM',
    cardSub: '190+ Countries • Instant QR Activation',
    cardBadge: 'ACTIVE 5G',
    pillA: 'Zero Roaming Fees',
    pillB: 'Gift Card Vault',
  },
  {
    id: 'bills',
    step: '03',
    eyebrow: 'EATAPAY FINTECH ENGINE',
    title: 'Bill Payments &\nGlobal Transfers',
    desc: 'Stay ahead of utility due dates and move money locally via MoMo/OM or cross-border at live FX rates.',
    icon: 'swap-horizontal' as const,
    cardTitle: 'XAF → USD / EUR / NGN',
    cardSub: 'Instant Settlement • Zero Hidden Fees',
    cardBadge: 'LIVE FX',
    pillA: 'Smart Bill Alerts',
    pillB: 'Cross-Border Pay',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const scrollRef = useRef<any>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(0);

  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next !== index && next >= 0 && next < SLIDES.length) setIndex(next);
  };

  const handleNext = () => {
    triggerTapFeedback();
    if (index < SLIDES.length - 1) {
      scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
      setIndex(index + 1);
    } else {
      router.replace('/(auth)/register');
    }
  };

  return (
    <LinearGradient colors={['#190507', '#0A0A0A', '#070708']} style={styles.root}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <Text style={styles.brandMini}>
          EATA<Text style={{ color: EataTokens.colors.primary }}>LYFT</Text>
        </Text>
        <TouchableOpacity
          style={styles.skipBtn}
          onPress={() => {
            triggerTapFeedback();
            router.replace('/(auth)/register');
          }}
        >
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Smooth Animated Pager */}
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumEnd}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
          useNativeDriver: false,
        })}
        scrollEventThrottle={16}
      >
        {SLIDES.map((s, idx) => {
          const inputRange = [(idx - 1) * width, idx * width, (idx + 1) * width];
          const scale = scrollX.interpolate({
            inputRange,
            outputRange: [0.92, 1, 0.92],
            extrapolate: 'clamp',
          });
          const opacity = scrollX.interpolate({
            inputRange,
            outputRange: [0.55, 1, 0.55],
            extrapolate: 'clamp',
          });

          return (
            <Animated.View key={s.id} style={[styles.slide, { width, opacity, transform: [{ scale }] }]}>
              {/* Layered Fintech Visual Illustration */}
              <LinearGradient
                colors={['#2A080C', '#151518', '#0E0E10']}
                style={styles.visualStage}
              >
                <View style={styles.glowOrb} />

                <View style={styles.stageTop}>
                  <View style={styles.iconRing}>
                    <Ionicons name={s.icon} size={30} color="#FFFFFF" />
                  </View>
                  <View style={styles.stepPill}>
                    <Text style={styles.stepPillText}>{s.step} / 03</Text>
                  </View>
                </View>

                {/* Glassmorphic Live Fintech Widget */}
                <View style={styles.glassWidget}>
                  <View style={styles.widgetHeader}>
                    <Text style={styles.widgetTitle}>{s.cardTitle}</Text>
                    <View style={styles.liveTag}>
                      <Text style={styles.liveTagText}>{s.cardBadge}</Text>
                    </View>
                  </View>
                  <Text style={styles.widgetSub}>{s.cardSub}</Text>
                </View>

                <View style={styles.floatingPills}>
                  <View style={styles.pill}><Text style={styles.pillText}>{s.pillA}</Text></View>
                  <View style={[styles.pill, styles.pillRed]}><Text style={styles.pillText}>{s.pillB}</Text></View>
                </View>
              </LinearGradient>

              {/* Editorial Copy */}
              <View style={styles.copyCard}>
                <Text style={styles.eyebrow}>{s.eyebrow}</Text>
                <Text style={styles.title}>{s.title}</Text>
                <Text style={styles.desc}>{s.desc}</Text>
              </View>
            </Animated.View>
          );
        })}
      </Animated.ScrollView>

      {/* Footer Controls */}
      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View key={s.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>

        <TouchableOpacity style={styles.nextBtn} onPress={handleNext} activeOpacity={0.9}>
          <Text style={styles.nextBtnText}>
            {index === SLIDES.length - 1 ? 'Sign Up' : 'Continue'}
          </Text>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingTop: 54, paddingBottom: 32 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, marginBottom: 14 },
  brandMini: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: 1.5 },
  skipBtn: { backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: '#27272A', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  skipText: { color: '#D4D4D8', fontSize: 12, fontWeight: '700' },
  slide: { paddingHorizontal: 22, justifyContent: 'space-between' },
  visualStage: {
    height: 300,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(227,30,36,0.45)',
    padding: 20,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  glowOrb: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(227,30,36,0.22)',
  },
  stageTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconRing: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: EataTokens.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  stepPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  glassWidget: {
    backgroundColor: 'rgba(10,10,12,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 18,
    padding: 15,
    gap: 5,
  },
  widgetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  widgetTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  liveTag: { backgroundColor: 'rgba(16,185,129,0.16)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  liveTagText: { color: '#34D399', fontSize: 10, fontWeight: '800' },
  widgetSub: { color: '#A1A1AA', fontSize: 12 },
  floatingPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillRed: { backgroundColor: 'rgba(227,30,36,0.25)', borderWidth: 1, borderColor: 'rgba(227,30,36,0.45)' },
  pillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  copyCard: { gap: 8, marginTop: 16 },
  eyebrow: { color: EataTokens.colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', lineHeight: 34 },
  desc: { color: '#A1A1AA', fontSize: 14, lineHeight: 20 },
  footer: { paddingHorizontal: 22, gap: 16, marginTop: 14 },
  dots: { flexDirection: 'row', gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3F3F46' },
  dotActive: { width: 28, backgroundColor: EataTokens.colors.primary },
  nextBtn: {
    backgroundColor: EataTokens.colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});