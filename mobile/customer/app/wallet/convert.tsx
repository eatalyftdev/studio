import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';

export default function ConvertScreen() {
  const router = useRouter();
  const [fromCurr, setFromCurr] = useState('XAF');
  const [toCurr, setToCurr] = useState('USD');
  const [amount, setAmount] = useState('65000');

  const rate = fromCurr === 'XAF' && toCurr === 'USD' ? 0.00162 : 615;
  const converted = ((parseFloat(amount) || 0) * rate).toFixed(2);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.topRow}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.title}>Cross-Border FX Convert</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>You Convert ({fromCurr})</Text>
        <TextInput
          style={styles.input}
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor="#899390"
        />

        <Pressable
          style={styles.swapPill}
          onPress={() => {
            setFromCurr(toCurr);
            setToCurr(fromCurr);
          }}
        >
          <Ionicons name="swap-vertical" size={18} color="#101414" />
          <Text style={styles.swapText}>1 {fromCurr} = {rate} {toCurr}</Text>
        </Pressable>

        <Text style={styles.label}>You Receive ({toCurr})</Text>
        <View style={styles.resultBox}>
          <Text style={styles.resultText}>{converted} {toCurr}</Text>
        </View>
      </View>

      <Pressable style={styles.cta} onPress={() => router.back()}>
        <Text style={styles.ctaText}>Confirm Instant Sub-Wallet Swap</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 52, gap: 18 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: EataTokens.colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  card: { backgroundColor: EataTokens.colors.surface, borderRadius: 24, padding: 18, gap: 12, borderWidth: 1, borderColor: EataTokens.colors.border },
  label: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '700' },
  input: { backgroundColor: EataTokens.colors.surfaceInput, color: '#FFFFFF', fontSize: 26, fontWeight: '900', borderRadius: 14, padding: 14 },
  swapPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: EataTokens.colors.primaryLight, borderRadius: 999, paddingVertical: 8 },
  swapText: { color: '#101414', fontSize: 12, fontWeight: '800' },
  resultBox: { backgroundColor: EataTokens.colors.surfaceElevated, borderRadius: 14, padding: 16 },
  resultText: { color: '#A3FAEF', fontSize: 28, fontWeight: '900' },
  cta: { backgroundColor: EataTokens.colors.primary, borderRadius: 999, paddingVertical: 16, alignItems: 'center' },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});