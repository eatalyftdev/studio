import { View, Text, StyleSheet } from 'react-native';
import { Colors, Fonts, Spacing } from '../theme';

type Props = { icon?: string; title: string; subtitle?: string };

export function EmptyState({ icon = '📭', title, subtitle }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.xxl, gap: 8, paddingHorizontal: Spacing.lg },
  icon: { fontSize: 48 },
  title: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary, textAlign: 'center' },
  sub: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center', lineHeight: 18 },
});
