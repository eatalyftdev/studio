import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';

const SAMPLE_LEDGER = [
  { id: 'TX-9012', title: 'EataPay Wallet Provisioned', cat: 'WALLET', amount: '+0 XAF', date: 'Today • Verified' },
  { id: 'TX-9011', title: '256-Bit Safe PIN Vault Active', cat: 'SECURITY', amount: 'AES-256', date: 'Protected' },
];

export default function ActivityScreen() {
  const router = useRouter();
  const [selectedTx, setSelectedTx] = useState<typeof SAMPLE_LEDGER[number] | null>(null);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.topRow}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.title}>Activity & Payment Receipts</Text>
      </View>

      {SAMPLE_LEDGER.map((tx) => (
        <Pressable key={tx.id} style={styles.row} onPress={() => setSelectedTx(tx)}>
          <View style={styles.icon}>
            <Ionicons name="receipt" size={20} color={EataTokens.colors.primaryLight} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.txTitle}>{tx.title}</Text>
            <Text style={styles.txMeta}>{tx.id} • {tx.date}</Text>
          </View>
          <Text style={styles.txAmt}>{tx.amount}</Text>
        </Pressable>
      ))}

      {selectedTx && (
        <View style={styles.receiptCard}>
          <Ionicons name="checkmark-circle" size={40} color={EataTokens.colors.primaryLight} />
          <Text style={styles.receiptTitle}>Official EataLyft Receipt</Text>
          <Text style={styles.receiptId}>{selectedTx.id}</Text>
          <Text style={styles.receiptMeta}>{selectedTx.title} • {selectedTx.amount}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 52, gap: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: EataTokens.colors.surface, alignItems: 'center', justifyContent: 'center' },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: EataTokens.colors.surface, borderRadius: 18, padding: 14, borderWidth: 1, borderColor: EataTokens.colors.border },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: EataTokens.colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  txTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  txMeta: { color: EataTokens.colors.textSecondary, fontSize: 12 },
  txAmt: { color: EataTokens.colors.primaryLight, fontSize: 14, fontWeight: '800' },
  receiptCard: { backgroundColor: EataTokens.colors.surface, borderRadius: 24, padding: 22, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: EataTokens.colors.primaryLight, marginTop: 10 },
  receiptTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  receiptId: { color: EataTokens.colors.primaryLight, fontSize: 13, fontWeight: '800' },
  receiptMeta: { color: EataTokens.colors.textSecondary, fontSize: 13 },
});