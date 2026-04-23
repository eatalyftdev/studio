import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

export default function VendorWelcomeScreen() {
  const router = useRouter();
  return (
    <LinearGradient colors={['#0A0A0A', '#1A0000', '#0A0A0A']} style={styles.container}>
      <View style={styles.content}>
        <View style={styles.logoCircle}>
          <Text style={styles.logoEmoji}>🍔</Text>
        </View>
        <Text style={styles.appName}>EataLyft</Text>
        <Text style={styles.appSubtitle}>Vendor Partner App</Text>
        <Text style={styles.description}>
          Grow your restaurant business with EataLyft. Reach thousands of hungry customers every day.
        </Text>
        <View style={styles.featuresGrid}>
          {[
            { icon: '📊', label: 'Analytics Dashboard' },
            { icon: '🔔', label: 'Real-time Orders' },
            { icon: '💳', label: 'Weekly Payouts' },
            { icon: '📱', label: 'Easy Menu Mgmt' },
          ].map((f) => (
            <View key={f.label} style={styles.featureChip}>
              <Text style={styles.featureIcon}>{f.icon}</Text>
              <Text style={styles.featureLabel}>{f.label}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <TouchableOpacity style={styles.loginBtn} onPress={() => router.push('/(auth)/register' as any)} activeOpacity={0.85}>
          <Text style={styles.loginBtnText}>Become a Vendor</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/(auth)/login')} activeOpacity={0.85}>
          <Text style={styles.secondaryText}>I already have an account</Text>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between', paddingVertical: 80, paddingHorizontal: Spacing.lg },
  content: { alignItems: 'center', gap: Spacing.md },
  logoCircle: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
  },
  logoEmoji: { fontSize: 48 },
  appName: { ...Fonts.extrabold, fontSize: 40, color: Colors.white, letterSpacing: -1 },
  appSubtitle: { ...Fonts.semibold, fontSize: 16, color: Colors.primary },
  description: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, paddingHorizontal: 10 },
  featuresGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%', justifyContent: 'center' },
  featureChip: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row',
    alignItems: 'center', gap: 6, borderWidth: 1, borderColor: Colors.border,
  },
  featureIcon: { fontSize: 16 },
  featureLabel: { ...Fonts.medium, fontSize: 12, color: Colors.textSecondary },
  loginBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  loginBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  secondaryBtn: { borderWidth: 1.5, borderColor: Colors.border, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center' },
  secondaryText: { ...Fonts.semibold, fontSize: 15, color: Colors.white },
});
