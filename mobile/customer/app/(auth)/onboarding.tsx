import { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, NativeSyntheticEvent, NativeScrollEvent,
} from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    icon: '🚗',
    title: 'Move with EataLyft',
    desc: 'Book a ride in seconds. Cars, motos and premium tiers available across Cameroon.',
    color: '#DC2626',
  },
  {
    icon: '🍔',
    title: 'Eatz on demand',
    desc: 'Order from your favourite restaurants and track your meal in real time.',
    color: '#F59E0B',
  },
  {
    icon: '📦',
    title: 'Send anything, anywhere',
    desc: 'Parcels, bus tickets, hotels and home services — one app, every service.',
    color: '#3B82F6',
  },
];

export default function Onboarding() {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(i);
  };

  const next = () => {
    if (index < SLIDES.length - 1) {
      scrollRef.current?.scrollTo({ x: (index + 1) * width, animated: true });
    } else {
      router.replace('/(auth)/register');
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.skip} onPress={() => router.replace('/(auth)/register')}>
        <Text style={styles.skipText}>Skip</Text>
      </TouchableOpacity>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {SLIDES.map((s, i) => (
          <View key={i} style={[styles.slide, { width }]}>
            <LinearGradient colors={[s.color + '33', 'transparent']} style={styles.iconBg}>
              <Text style={styles.icon}>{s.icon}</Text>
            </LinearGradient>
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.desc}>{s.desc}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {SLIDES.map((_, i) => (
          <View key={i} style={[styles.dot, index === i && styles.dotActive]} />
        ))}
      </View>

      <TouchableOpacity style={styles.cta} onPress={next} activeOpacity={0.85}>
        <Text style={styles.ctaText}>{index === SLIDES.length - 1 ? 'Get Started' : 'Next'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, paddingTop: 60, paddingBottom: 40 },
  skip: { alignSelf: 'flex-end', paddingHorizontal: Spacing.lg, paddingVertical: 8 },
  skipText: { ...Fonts.semibold, color: Colors.textSecondary, fontSize: 14 },
  slide: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xl, gap: Spacing.md },
  iconBg: {
    width: 180, height: 180, borderRadius: 90,
    alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.lg,
  },
  icon: { fontSize: 84 },
  title: { ...Fonts.extrabold, fontSize: 28, color: Colors.white, textAlign: 'center' },
  desc: { ...Fonts.regular, fontSize: 15, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: Spacing.lg },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.border },
  dotActive: { width: 24, backgroundColor: Colors.primary },
  cta: {
    marginHorizontal: Spacing.lg, backgroundColor: Colors.primary,
    borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center',
  },
  ctaText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
});
