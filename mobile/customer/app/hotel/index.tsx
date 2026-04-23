import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Stack } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';

const WEB_URL = `${process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm'}/hotel`;

export default function HotelStub() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Hotels', headerStyle: { backgroundColor: Colors.background }, headerTintColor: Colors.white }} />
      <View style={styles.content}>
        <Text style={styles.icon}>🏨</Text>
        <Text style={styles.title}>Hotels are on the way</Text>
        <Text style={styles.desc}>
          Hotel booking is fully available on our web app today. The native experience is coming to this app shortly.
        </Text>
        <TouchableOpacity style={styles.cta} onPress={() => Linking.openURL(WEB_URL)} activeOpacity={0.85}>
          <Text style={styles.ctaText}>Open in browser</Text>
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
