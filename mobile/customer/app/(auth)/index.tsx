import { View, Text, StyleSheet, TouchableOpacity, Image, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const { width, height } = Dimensions.get('window');

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <LinearGradient colors={['#0A0A0A', '#1A0000', '#0A0A0A']} style={styles.container}>
      <View style={styles.logoSection}>
        <View style={styles.logoCircle}>
          <Text style={styles.logoText}>EL</Text>
        </View>
        <Text style={styles.appName}>EataLyft</Text>
        <Text style={styles.tagline}>One App. Every Service.</Text>
      </View>

      <View style={styles.servicesRow}>
        {[
          { icon: '🚗', label: 'Rides' },
          { icon: '🍔', label: 'Food' },
          { icon: '📦', label: 'Parcels' },
          { icon: '💳', label: 'Wallet' },
        ].map((s) => (
          <View key={s.label} style={styles.serviceChip}>
            <Text style={styles.serviceIcon}>{s.icon}</Text>
            <Text style={styles.serviceLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.bottomSection}>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.push('/(auth)/onboarding')}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryBtnText}>Get Started</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => router.push('/signup/phone' as never)}
          activeOpacity={0.85}
        >
          <Text style={styles.secondaryBtnText}>Sign up with WhatsApp</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => router.push('/(auth)/login')}
          activeOpacity={0.85}
        >
          <Text style={styles.secondaryBtnText}>I already have an account</Text>
        </TouchableOpacity>

        <Text style={styles.terms}>
          By continuing you agree to our Terms of Service and Privacy Policy
        </Text>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 80 },
  logoSection: { alignItems: 'center', gap: 12 },
  logoCircle: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
  },
  logoText: { ...Fonts.extrabold, fontSize: 36, color: Colors.white },
  appName: { ...Fonts.extrabold, fontSize: 40, color: Colors.white, letterSpacing: -1 },
  tagline: { ...Fonts.regular, fontSize: 16, color: Colors.textSecondary },
  servicesRow: { flexDirection: 'row', gap: 12 },
  serviceChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  serviceIcon: { fontSize: 24 },
  serviceLabel: { ...Fonts.medium, fontSize: 12, color: Colors.textSecondary },
  bottomSection: { width: '100%', paddingHorizontal: Spacing.lg, gap: 12, alignItems: 'center' },
  primaryBtn: {
    width: '100%', backgroundColor: Colors.primary,
    borderRadius: BorderRadius.xl, paddingVertical: 18,
    alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  primaryBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  secondaryBtn: {
    width: '100%', borderWidth: 1.5, borderColor: Colors.border,
    borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  secondaryBtnText: { ...Fonts.semibold, fontSize: 16, color: Colors.white },
  terms: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted, textAlign: 'center', lineHeight: 16 },
});
