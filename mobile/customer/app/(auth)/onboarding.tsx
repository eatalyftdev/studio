import { useRef, useState } from 'react';
import {
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { triggerTapFeedback } from '../../components/ui/FintechFeedback';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    id: 'bus',
    eyebrow: 'MOBILITY & INTERCITY TRAVEL',
    title: 'Book Bus Tickets &\nTravel at Ease',
    desc: 'Compare verified partner agencies, pick your exact seat on the coach map, and board with instant QR tickets.',
    icon: '🚌',
    chips: ['Live Seat Map', 'Verified Agencies', 'Instant QR Pass'],
    highlights: [
      { label: 'Douala → Yaoundé', tag: 'Express VIP • 07:30' },
      { label: 'Bamenda → Douala', tag: 'Executive • 09:00' },
    ],
  },
  {
    id: 'esim',
    eyebrow: 'GLOBAL CONNECTIVITY & REWARDS',
    title: 'Buy eSIMs &\nRedeem Gift Cards',
    desc: 'Activate instant roaming data in 190+ countries without swapping physical SIMs, or redeem top digital gift cards in seconds.',
    icon: '🌐',
    chips: ['190+ Countries', 'Instant eSIM QR', 'Gift Card Vault'],
    highlights: [
      { label: 'Global & Regional eSIM', tag: '5G High-Speed Data' },
      { label: 'Apple, Play & Retail Cards', tag: 'Instant Code Delivery' },
    ],
  },
  {
    id: 'bills',
    eyebrow: 'EATAPAY FINTECH ENGINE',
    title: 'Bill Payments &\nGlobal Transfers',
    desc: 'Never miss electricity, internet, or utility bills—and move money locally via MoMo/OM or across borders at live FX rates.',
    icon: '💸',
    chips: ['Auto Due Alerts', 'MoMo & Orange Money', 'Cross-Border FX'],
    highlights: [
      { label: 'ENEO, CamWater & Fiber', tag: 'Zero Late Fees' },
      { label: 'XAF ↔ USD / EUR / NGN', tag: 'Instant Settlement' },
    ],
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const scrollRef = useRef<any>(null);
  const [index, setIndex] = useState(0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nextIdx = Math.round(e.nativeEvent.contentOffset.x / width);
    if (nextIdx !== index && nextIdx >= 0 && nextIdx < SLIDES.length) {
      setIndex(nextIdx);
    }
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
    <View style={styles.root}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.stepCounter}>
          0{index + 1} <Text style={styles.stepTotal}>/ 0{SLIDES.length}</Text>
        </Text>
        <TouchableOpacity
          onPress={() => {
            triggerTapFeedback();
            router.replace('/(auth)/register');
          }}
          style={styles.skipPill}
        >
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Horizontal 3-Slide Pager */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        scrollEventThrottle={16}
      >
        {SLIDES.map((s) => (
          <View key={s.id} style={[styles.slide, { width }]}>
            {/* Visual Fintech Card Preview */}
            <LinearGradient
              colors={['#240709', '#141414', '#0E0E10']}
              style={styles.heroCard}
            >
              <View style={styles.iconBadge}>
                <Text style={styles.heroIcon}>{s.icon}</Text>
              </View>

              <View style={styles.chipRow}>
                {s.chips.map((c) => (
                  <View key={c} style={styles.featureChip}>
                    <Text style={styles.featureChipText}>{c}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.previewList}>
                {s.highlights.map((h) => (
                  <View key={h.label} style={styles.previewRow}>
                    <View style={styles.previewDot} />
                    <Text style={styles.previewLabel}>{h.label}</Text>
                    <View style={styles.previewTag}>
                      <Text style={styles.previewTagText}>{h.tag}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </LinearGradient>

            {/* Copy Block */}
            <View style={styles.copyBlock}>
              <Text style={styles.eyebrow}>{s.eyebrow}</Text>
              <Text style={styles.title}>{s.title}</Text>
              <Text style={styles.desc}>{s.desc}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Bottom Controls */}
      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View
              key={s.id}
              style={[styles.dot, i === index && styles.dotActive]}
            />
          ))}
        </View>

        <TouchableOpacity
          style={styles.nextBtn}
          onPress={handleNext}
          activeOpacity={0.88}
        >
          <Text style={styles.nextBtnText}>
            {index === SLIDES.length - 1 ? 'Create Account' : 'Next'}
          </Text>
          <Text style={styles.nextBtnArrow}>→</Text>
        </TouchableOpacity>

        {index === SLIDES.length - 1 && (
          <TouchableOpacity
            style={styles.loginRow}
            onPress={() => {
              triggerTapFeedback();
              router.replace('/(auth)/login');
            }}
          >
            <Text style={styles.loginRowText}>
              Already registered? <Text style={styles.loginRowRed}>Log In</Text>
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: EataTokens.colors.bg,
    paddingTop: 56,
    paddingBottom: 34,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    marginBottom: 14,
  },
  stepCounter: {
    color: EataTokens.colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
  stepTotal: {
    color: EataTokens.colors.textMuted,
    fontWeight: '600',
  },
  skipPill: {
    backgroundColor: EataTokens.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  skipText: {
    color: EataTokens.colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  slide: {
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  heroCard: {
    borderRadius: EataTokens.radius.xl,
    borderWidth: 1,
    borderColor: EataTokens.colors.primaryBorder,
    padding: 20,
    gap: 16,
  },
  iconBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: EataTokens.colors.primarySoft,
    borderWidth: 1,
    borderColor: EataTokens.colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIcon: {
    fontSize: 32,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  featureChip: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  featureChipText: {
    color: EataTokens.colors.white,
    fontSize: 11,
    fontWeight: '600',
  },
  previewList: {
    gap: 10,
    marginTop: 2,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    borderRadius: EataTokens.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 8,
  },
  previewDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: EataTokens.colors.primary,
  },
  previewLabel: {
    flex: 1,
    color: EataTokens.colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  previewTag: {
    backgroundColor: EataTokens.colors.primarySoft,
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  previewTagText: {
    color: '#FCA5A5',
    fontSize: 10,
    fontWeight: '700',
  },
  copyBlock: {
    gap: 10,
    marginTop: 18,
  },
  eyebrow: {
    color: EataTokens.colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  title: {
    color: EataTokens.colors.white,
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 34,
  },
  desc: {
    color: EataTokens.colors.textSecondary,
    fontSize: 14,
    lineHeight: 21,
  },
  footer: {
    paddingHorizontal: 24,
    gap: 14,
    marginTop: 12,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: EataTokens.colors.borderLight,
  },
  dotActive: {
    width: 26,
    backgroundColor: EataTokens.colors.primary,
  },
  nextBtn: {
    backgroundColor: EataTokens.colors.primary,
    borderRadius: EataTokens.radius.pill,
    paddingVertical: 16,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextBtnText: {
    color: EataTokens.colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  nextBtnArrow: {
    color: EataTokens.colors.white,
    fontSize: 18,
    fontWeight: '800',
  },
  loginRow: {
    alignItems: 'center',
  },
  loginRowText: {
    color: EataTokens.colors.textSecondary,
    fontSize: 13,
  },
  loginRowRed: {
    color: EataTokens.colors.primary,
    fontWeight: '800',
  },
});