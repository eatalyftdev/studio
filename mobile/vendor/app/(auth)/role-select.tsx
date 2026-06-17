import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const ROLES = [
  {
    key: 'vendor',
    icon: '🍔',
    title: 'Restaurant / Food Vendor',
    subtitle: 'Sell food and beverages through EataLyft delivery',
    accent: Colors.primary,
  },
  {
    key: 'shop',
    icon: '🛒',
    title: 'Shop Owner',
    subtitle: 'Sell groceries, essentials and retail products',
    accent: '#F59E0B',
  },
];

export default function RoleSelectScreen() {
  const router = useRouter();

  const select = (role: 'vendor' | 'shop') => {
    router.push({ pathname: '/(auth)/login', params: { role } });
  };

  return (
    <LinearGradient colors={['#0A0A0A', '#1A0000', '#0A0A0A']} style={styles.container}>
      <View style={styles.header}>
        <View style={styles.logoCircle}>
          <Text style={styles.logoText}>EL</Text>
        </View>
        <Text style={styles.appName}>EataLyft</Text>
        <Text style={styles.appSubtitle}>Partner App</Text>
        <Text style={styles.description}>
          What kind of business do you run?
        </Text>
      </View>

      <View style={styles.cards}>
        {ROLES.map((r) => (
          <TouchableOpacity
            key={r.key}
            style={[styles.card, { borderColor: r.accent + '55' }]}
            onPress={() => select(r.key as 'vendor' | 'shop')}
            activeOpacity={0.8}
          >
            <View style={[styles.cardIcon, { backgroundColor: r.accent + '22' }]}>
              <Text style={styles.cardIconText}>{r.icon}</Text>
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{r.title}</Text>
              <Text style={styles.cardSub}>{r.subtitle}</Text>
            </View>
            <Text style={[styles.arrow, { color: r.accent }]}>→</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={styles.backBtn}
        onPress={() => router.back()}
        activeOpacity={0.7}
      >
        <Text style={styles.backText}>← Back</Text>
      </TouchableOpacity>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: Spacing.lg, paddingTop: 80, paddingBottom: 48, justifyContent: 'space-between' },
  header: { alignItems: 'center', gap: 10 },
  logoCircle: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
  },
  logoText: { ...Fonts.extrabold, fontSize: 28, color: Colors.white },
  appName: { ...Fonts.extrabold, fontSize: 36, color: Colors.white, letterSpacing: -1 },
  appSubtitle: { ...Fonts.semibold, fontSize: 15, color: Colors.primary },
  description: { ...Fonts.regular, fontSize: 15, color: Colors.textSecondary, textAlign: 'center', marginTop: 4 },
  cards: { gap: 14 },
  card: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    borderWidth: 1.5, padding: Spacing.md,
    flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  cardIcon: {
    width: 56, height: 56, borderRadius: 28,
    alignItems: 'center', justifyContent: 'center',
  },
  cardIconText: { fontSize: 28 },
  cardBody: { flex: 1 },
  cardTitle: { ...Fonts.bold, fontSize: 15, color: Colors.white },
  cardSub: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary, marginTop: 3 },
  arrow: { ...Fonts.bold, fontSize: 20 },
  backBtn: { alignItems: 'center', paddingVertical: 8 },
  backText: { ...Fonts.medium, fontSize: 14, color: Colors.textSecondary },
});
