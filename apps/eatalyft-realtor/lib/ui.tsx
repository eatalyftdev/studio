import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';

export const T = {
  bg: '#0F0F0F',
  card: '#1A1A1A',
  brand: '#DC2626',
  text: '#FFFFFF',
  muted: '#A1A1AA',
  border: '#27272A',
};

export const S = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg, padding: 24, justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: T.text, textAlign: 'center' },
  sub: { fontSize: 14, color: T.muted, textAlign: 'center', marginTop: 8 },
  input: { backgroundColor: T.card, borderRadius: 12, minHeight: 52, paddingHorizontal: 16, fontSize: 16, color: T.text, borderWidth: 1, borderColor: T.border, marginTop: 8 },
  label: { fontSize: 12, fontWeight: '700', color: T.muted, marginTop: 16, textTransform: 'uppercase' },
  cta: { backgroundColor: T.brand, borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  ctaDisabled: { opacity: 0.5 },
  ctaText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
  ghost: { alignItems: 'center', minHeight: 44, justifyContent: 'center', marginTop: 8 },
  ghostText: { fontSize: 14, fontWeight: '700', color: T.muted },
  error: { color: '#EF4444', fontSize: 13, marginTop: 12, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: T.card, borderRadius: 12, padding: 14, marginBottom: 10, minHeight: 60, borderWidth: 1, borderColor: T.border },
});

export function Cta({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity
      style={[S.cta, disabled && S.ctaDisabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <Text style={S.ctaText}>{title}</Text>
    </TouchableOpacity>
  );
}

export function useNav() {
  return useRouter();
}

export { View, Text, TouchableOpacity };
