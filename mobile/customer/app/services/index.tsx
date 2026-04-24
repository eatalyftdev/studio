import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Stack } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const WEB_URL = `${process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm'}/services`;

export default function ServicesStub() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'LyftCare', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <View style={styles.content}>
        <Text style={styles.icon}>🔧</Text>
        <Text style={styles.title}>Handyman & nanny coming soon</Text>
        <Text style={styles.desc}>
          LyftCare home services are available on the web today. The full in-app experience is shipping in the next release.
        </Text>
        <TouchableOpacity style={styles.cta} onPress={() => Linking.openURL(WEB_URL)} activeOpacity={0.85}>
          <Text style={styles.ctaText}>Browse services on web</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl, gap: Spacing.md },
  icon: { fontSize: 72 },
  title: { ...Fonts.extrabold, fontSize: 22, color: Colors.white, textAlign: 'center' },
  desc: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  cta: { backgroundColor: Colors.primary, paddingHorizontal: Spacing.lg, paddingVertical: 14, borderRadius: BorderRadius.xl, marginTop: Spacing.md },
  ctaText: { ...Fonts.bold, color: Colors.white, fontSize: 14 },
});
