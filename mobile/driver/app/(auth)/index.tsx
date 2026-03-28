import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

export default function DriverWelcomeScreen() {
  const router = useRouter();

  return (
    <LinearGradient colors={['#0A0A0A', '#1A0000', '#0A0A0A']} style={styles.container}>
      <View style={styles.content}>
        <View style={styles.logoCircle}>
          <Text style={styles.logoEmoji}>🚗</Text>
        </View>
        <Text style={styles.appName}>EataLyft</Text>
        <Text style={styles.appSubtitle}>Driver Partner App</Text>
        <Text style={styles.description}>
          Join thousands of drivers earning with EataLyft. Set your own hours and maximize your earnings.
        </Text>

        <View style={styles.statsRow}>
          {[
            { label: 'Avg Earnings', value: '85,000 FCFA/mo' },
            { label: 'Active Drivers', value: '2,400+' },
          ].map((s) => (
            <View key={s.label} style={styles.statCard}>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.bottomSection}>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/(auth)/register')} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Become a Driver</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryBtn} onPress={() => router.push('/(auth)/login')} activeOpacity={0.85}>
          <Text style={styles.secondaryBtnText}>I'm already a partner</Text>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between', paddingVertical: 80, paddingHorizontal: Spacing.lg },
  content: { alignItems: 'center', gap: Spacing.md },
  logoCircle: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.5, shadowRadius: 20, elevation: 12,
  },
  logoEmoji: { fontSize: 48 },
  appName: { ...Fonts.extrabold, fontSize: 40, color: Colors.white, letterSpacing: -1 },
  appSubtitle: { ...Fonts.semibold, fontSize: 16, color: Colors.primary },
  description: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, paddingHorizontal: 20 },
  statsRow: { flexDirection: 'row', gap: 12, width: '100%', marginTop: 8 },
  statCard: {
    flex: 1, backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: Colors.border,
  },
  statValue: { ...Fonts.bold, fontSize: 16, color: Colors.primary },
  statLabel: { ...Fonts.regular, fontSize: 12, color: Colors.textSecondary },
  bottomSection: { gap: 12 },
  primaryBtn: {
    backgroundColor: Colors.primary, borderRadius: BorderRadius.xl, paddingVertical: 18, alignItems: 'center',
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
  },
  primaryBtnText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
  secondaryBtn: {
    borderWidth: 1.5, borderColor: Colors.border, borderRadius: BorderRadius.xl, paddingVertical: 16, alignItems: 'center',
  },
  secondaryBtnText: { ...Fonts.semibold, fontSize: 16, color: Colors.white },
});
