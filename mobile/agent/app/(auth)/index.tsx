import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const { height } = Dimensions.get('window');

export default function AgentWelcome() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <LinearGradient colors={['#1A0000', '#0F0F0F', '#0F0F0F']} style={styles.gradient}>
        <View style={styles.top}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>🧑‍💼 AGENT PORTAL</Text>
          </View>
          <Text style={styles.brand}>EataLyft</Text>
          <Text style={styles.tagline}>Operations Command Center</Text>
          <Text style={styles.sub}>
            Manage users, monitor live operations, approve registrations, and resolve disputes — all in one place.
          </Text>
        </View>

        <View style={styles.featuresGrid}>
          {[
            { icon: '👥', label: 'User Management' },
            { icon: '🗺️', label: 'Live Monitoring' },
            { icon: '✅', label: 'Approvals' },
            { icon: '📊', label: 'Analytics' },
            { icon: '⚖️', label: 'Disputes' },
            { icon: '🛠️', label: 'CMS' },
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
            <Text style={styles.signInText}>Agent Sign In</Text>
          </TouchableOpacity>
          <Text style={styles.restricted}>Restricted access — authorized personnel only</Text>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  gradient: { flex: 1, paddingHorizontal: Spacing.lg, paddingTop: 80, paddingBottom: 48 },
  top: { alignItems: 'center', gap: 12 },
  badge: {
    backgroundColor: Colors.primary + '22',
    borderWidth: 1, borderColor: Colors.primary + '55',
    borderRadius: BorderRadius.full, paddingHorizontal: 14, paddingVertical: 5,
  },
  badgeText: { ...Fonts.bold, fontSize: 11, color: Colors.primary, letterSpacing: 1.5 },
  brand: { ...Fonts.extrabold, fontSize: 42, color: Colors.white },
  tagline: { ...Fonts.bold, fontSize: 18, color: Colors.primary },
  sub: {
    ...Fonts.regular, fontSize: 14, color: Colors.textSecondary,
    textAlign: 'center', lineHeight: 22, marginTop: 4,
  },
  featuresGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center',
    marginVertical: Spacing.xl,
  },
  featureCard: {
    width: '30%', backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg, padding: Spacing.md,
    alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  featureIcon: { fontSize: 24 },
  featureLabel: { ...Fonts.semibold, fontSize: 11, color: Colors.white, textAlign: 'center' },
  bottom: { gap: 14 },
  signInBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl,
    paddingVertical: 18, alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  signInText: { ...Fonts.bold, color: Colors.white, fontSize: 16 },
  restricted: { ...Fonts.regular, fontSize: 12, color: Colors.textMuted, textAlign: 'center' },
});
