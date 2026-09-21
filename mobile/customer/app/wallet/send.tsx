/**
 * Customer app — Send screen (Phase 2).
 * Recipient UID + XAF amount + note → POST /api/wallet/transfer.
 * Tier/limit rejections surface with a verify CTA (server still enforces).
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Spacing, BorderRadius } from '../../../shared/theme';
import { useLocaleStore } from '../../../shared/locale';
import { api, ApiError } from '../../../shared/api';

const FEE_RATE = 0.03;

export default function SendScreen() {
  const router = useRouter();
  const { t } = useLocaleStore();
  const [recipient, setRecipient] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const amount = Math.max(0, Math.round(Number(amountStr.replace(/[^\d]/g, '')) || 0));
  const fee = Math.round(amount * FEE_RATE);

  const submit = async () => {
    if (!recipient.trim() || amount < 100) {
      Alert.alert('Check input', 'Recipient and an amount of at least XAF 100 are required.');
      return;
    }
    setSending(true);
    try {
      const j = await api.post<{ ref: string }>('/api/wallet/transfer', {
        recipientUid: recipient.trim(),
        amount,
        note: note.trim() || undefined,
      });
      Alert.alert('Sent', `Reference ${j.ref}`, [{ text: 'Done', onPress: () => router.back() }]);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined;
      if (code === 'KYC_TIER_REQUIRED' || code === 'KYC_LIMIT_SINGLE' || code === 'KYC_LIMIT_DAILY' || code === 'KYC_LIMIT_MONTHLY') {
        Alert.alert('Verification needed', e instanceof Error ? e.message : 'Tier limit reached.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Verify now', onPress: () => router.push('/kyc/' as never) },
        ]);
      } else {
        Alert.alert('Send failed', e instanceof Error ? e.message : 'Try again.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('send_title')}</Text>

      <Text style={styles.label}>{t('send_recipient')}</Text>
      <TextInput
        style={styles.input}
        value={recipient}
        onChangeText={setRecipient}
        placeholder="UID"
        placeholderTextColor={Colors.muted}
        autoCapitalize="none"
        accessibilityLabel={t('send_recipient')}
      />

      <Text style={styles.label}>{t('send_amount')}</Text>
      <TextInput
        style={styles.input}
        value={amountStr}
        onChangeText={setAmountStr}
        keyboardType="numeric"
        placeholder="0"
        placeholderTextColor={Colors.muted}
        accessibilityLabel={t('send_amount')}
      />
      {amount > 0 && (
        <Text style={styles.fee}>Fee XAF {fee.toLocaleString()} · Total XAF {(amount + fee).toLocaleString()}</Text>
      )}

      <Text style={styles.label}>{t('send_note')}</Text>
      <TextInput
        style={styles.input}
        value={note}
        onChangeText={setNote}
        placeholder="Note"
        placeholderTextColor={Colors.muted}
        maxLength={140}
        accessibilityLabel={t('send_note')}
      />

      <TouchableOpacity
        style={[styles.cta, (sending || amount < 100) && styles.disabled]}
        onPress={submit}
        disabled={sending || amount < 100}
        accessibilityRole="button"
        accessibilityLabel={t('send_cta')}
      >
        <Text style={styles.ctaText}>{sending ? t('send_sending') : t('send_cta')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
  title: { ...Fonts.extrabold, fontSize: 24, color: Colors.white, marginTop: 48, marginBottom: 8 },
  label: { ...Fonts.bold, fontSize: 12, color: Colors.muted, marginTop: 14, marginBottom: 6, textTransform: 'uppercase' },
  input: { backgroundColor: Colors.card, borderRadius: BorderRadius.lg, minHeight: 52, paddingHorizontal: 16, fontSize: 16, color: Colors.white, borderWidth: 1, borderColor: Colors.border },
  fee: { fontSize: 13, color: Colors.muted, marginTop: 6 },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  disabled: { opacity: 0.5 },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
});
