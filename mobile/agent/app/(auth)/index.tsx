import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

export default function AgentWelcome() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F', '#0F0F0F']} style={styles.gradient}>
        <View style={styles.top}>
          <View style={styles.iconWrap}>
            <Text style={styles.icon}>🛺</Text>
          </View>
          <Text style={styles.brand}>EataLyft</Text>
          <Text style={styles.role}>Courier Agent</Text>
          <Text style={styles.sub}>
            Accept food and parcel delivery requests, track your active runs, and earn with every successful delivery.
          </Text>
        </View>

        <View style={styles.featuresGrid}>
          {[
            { icon: '📦', label: 'Parcel Deliveries' },
            { icon: '🍔', label: 'Food Orders' },
            { icon: '🔔', label: 'Live Alerts' },
            { icon: '🗺️', label: 'Route Guidance' },
            { icon: '💰', label: 'Earnings' },
            { icon: '📊', label: 'Delivery History' },
          ].map((f) => (
            <View key={f.label} style={styles.featureCard}>
              <Text style={styles.featureIcon}>{f.icon}</Text>
              <Text style={styles.featureLabel}>{f.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.bottom}>
          <TouchableOpacity
            style={styles.signInBtn}
            onPress={() => router.push('/(auth)/login')}
            activeOpacity={0.85}
          >
            <Text style={styles.signInText}>Sign In as Courier</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.applyBtn}
            onPress={() => router.push('/(auth)/register')}
            activeOpacity={0.85}
          >
            <Text style={styles.applyText}>Apply to join EataLyft →</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  gradient: { flex: 1, paddingHorizontal: Spacing.lg, paddingTop: 80, paddingBottom: 48, gap: Spacing.xl },
  top: { alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 90, height: 90, borderRadius: 45,
    backgroundColor: Colors.primary + '22',
    borderWidth: 2, borderColor: Colors.primary + '55',
    alignItems: 'center', justifyContent: 'center',
  },
  icon: { fontSize: 44 },
  brand: { ...Fonts.extrabold, fontSize: 40, color: Colors.white },
  role: { ...Fonts.bold, fontSize: 18, color: Colors.primary },
  sub: {
    ...Fonts.regular, fontSize: 14, color: Colors.textSecondary,
    textAlign: 'center', lineHeight: 22,
  },
  featuresGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center',
  },
  featureCard: {
    width: '30%', backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg, padding: Spacing.md,
    alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  featureIcon: { fontSize: 24 },
  featureLabel: { ...Fonts.semibold, fontSize: 11, color: Colors.white, textAlign: 'center' },
  bottom: { gap: 12 },
  signInBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  signInText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  applyBtn: { alignItems: 'center', paddingVertical: 8 },
  applyText: { ...Fonts.semibold, fontSize: 14, color: Colors.textSecondary },
});
