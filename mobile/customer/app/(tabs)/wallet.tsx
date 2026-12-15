import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '@theme/tokens';
import { getRestSession } from '@shared/restAuth';
import { useRouter } from 'expo-router';

const SUBWALLETS = [
  { currency: 'XAF', label: 'Central African CFA', balance: '0' },
  { currency: 'USD', label: 'US Dollar Vault', balance: '0.00' },
  { currency: 'EUR', label: 'Euro SEPA Vault', balance: '0.00' },
  { currency: 'NGN', label: 'Nigerian Naira', balance: '0.00' },
];

export default function WalletScreen() {
  const router = useRouter();
  const [walletId, setWalletId] = useState('WLT-EL-000000');
  const [recipientWallet, setRecipientWallet] = useState('');
  const [amount, setAmount] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getRestSession().then((s) => {
      if (active && s?.uid) setWalletId('WLT-EL-' + s.uid.slice(0, 6).toUpperCase());
    });
    return () => { active = false; };
  }, []);

  const handleSend = () => {
    if (!recipientWallet.trim() || !amount.trim()) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setStatusMsg(`Transfer request of ${amount} XAF to ${recipientWallet.trim().toUpperCase()} queued for Safe PIN verification.`);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <LinearGradient colors={['#0F766E', '#181C1C']} style={styles.hero}>
        <Text style={styles.heroTag}>EATAPAY MULTI-CURRENCY VAULT</Text>
        <Text style={styles.heroAmount}>0 XAF</Text>
        <Text style={styles.heroId}>Wallet ID: {walletId}</Text>
      </LinearGradient>

      <Pressable
        style={styles.redeemBtn}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          router.push('/giftcards/redeem' as never);
        }}
      >
        <Ionicons name="gift-outline" size={18} color="#FFFFFF" />
        <Text style={styles.redeemBtnText}>Redeem Gift Card</Text>
      </Pressable>

      <Text style={styles.sectionTitle}>Sub-Wallets (Cross-Border FX)</Text>
      <View style={styles.subGrid}>
        {SUBWALLETS.map((w) => (
          <View key={w.currency} style={styles.subCard}>
            <Text style={styles.subCurr}>{w.currency}</Text>
            <Text style={styles.subBal}>{w.balance}</Text>
            <Text style={styles.subLabel}>{w.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.transferBox}>
        <Text style={styles.sectionTitle}>Instant In-App P2P Transfer</Text>
        <TextInput
          style={styles.input}
          value={recipientWallet}
          onChangeText={setRecipientWallet}
          placeholder="Recipient Wallet ID (WLT-EL-XXXXXX)"
          placeholderTextColor="#899390"
        />
        <TextInput
          style={styles.input}
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
          placeholder="Amount (XAF)"
          placeholderTextColor="#899390"
        />
        <Pressable style={styles.sendBtn} onPress={handleSend}>
          <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
          <Text style={styles.sendBtnText}>Authorize with Safe PIN</Text>
        </Pressable>
        {statusMsg && <Text style={styles.statusText}>{statusMsg}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EataTokens.colors.bg },
  content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 18 },
  hero: { borderRadius: 24, padding: 22, gap: 8, borderWidth: 1, borderColor: EataTokens.colors.primaryBorder },
  heroTag: { color: '#A3FAEF', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  heroAmount: { color: '#FFFFFF', fontSize: 34, fontWeight: '900' },
  heroId: { color: '#BDC9C6', fontSize: 12, fontWeight: '600' },
  sectionTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  redeemBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: EataTokens.colors.primary, borderRadius: 999, paddingVertical: 14 },
  redeemBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  subGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  subCard: { width: '48%', backgroundColor: EataTokens.colors.surface, borderRadius: 18, padding: 14, gap: 4, borderWidth: 1, borderColor: EataTokens.colors.border },
  subCurr: { color: EataTokens.colors.primaryLight, fontSize: 12, fontWeight: '900' },
  subBal: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  subLabel: { color: EataTokens.colors.textSecondary, fontSize: 11 },
  transferBox: { backgroundColor: EataTokens.colors.surface, borderRadius: 22, padding: 16, gap: 12, borderWidth: 1, borderColor: EataTokens.colors.border },
  input: { backgroundColor: EataTokens.colors.surfaceInput, color: '#FFFFFF', borderRadius: 12, padding: 13, fontSize: 14 },
  sendBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: EataTokens.colors.primary, borderRadius: 999, paddingVertical: 15 },
  sendBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  statusText: { color: EataTokens.colors.primaryLight, fontSize: 12, fontWeight: '600' },
});