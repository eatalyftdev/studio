import { View, Text, StyleSheet } from 'react-native';
import { EataTokens } from '@theme/tokens';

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
  wrap: { 
    alignItems: 'center', 
    justifyContent: 'center', 
    paddingVertical: EataTokens.spacing.gutterXl * 2, 
    gap: EataTokens.spacing.gutterMd, 
    paddingHorizontal: EataTokens.spacing.pageMargin 
  },
  icon: { fontSize: 48 },
  title: { 
    fontSize: 16, 
    fontWeight: '600', 
    color: EataTokens.colors.dark.onSurfaceVariant, 
    textAlign: 'center',
    fontFamily: EataTokens.typography.fontFamily.body,
  },
  sub: { 
    fontSize: 13, 
    fontWeight: '400', 
    color: EataTokens.colors.dark.onSurfaceVariant, 
    textAlign: 'center', 
    lineHeight: 18,
    fontFamily: EataTokens.typography.fontFamily.body,
  },
});