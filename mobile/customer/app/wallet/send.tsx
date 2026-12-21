import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@shared/ThemeContext';
import { walletApi, ApiError } from '@shared/api';
import { useSecureAuth } from '../../hooks/useSecureAuth';

export default function WalletSendScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ contact?: string; walletId?: string }>();
  const theme = useTheme();
  const c = theme?.colors ?? {};

  const [recipient, setRecipient] = useState(
    String(params.walletId || params.contact || '')
  );
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const amountNum = useMemo(() => {
    const parsed = parseFloat(amountInput.replace(/,/g, '.'));
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  }, [amountInput]);

  const feeAmt = useMemo(
    () => 0,
    [amountNum]
  );
  const totalAmt = amountNum + feeAmt;
  const idempotencyKeyRef = useRef('');
  useEffect(() => {
    // Keep the same key for retries of an unchanged transfer, but allocate a
    // fresh key whenever recipient, amount or note changes.
    idempotencyKeyRef.current = '';
  }, [recipient, amountNum, note]);

  const latestRef = useRef({ recipient, amountNum, note, pin: '' });
  latestRef.current = { ...latestRef.current, recipient, amountNum, note };

  const executeTransfer = useCallback(async (verifiedPin?: string) => {
    const { recipient: toVal, amountNum: amtVal, note: noteVal } = latestRef.current;
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = `p2p-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      }
      const res = await walletApi.send({
        recipientWalletId: toVal.trim().toUpperCase(),
        amountMinor: amtVal,
        note: noteVal.trim() || undefined,
        pin: verifiedPin || '',
        idempotencyKey: idempotencyKeyRef.current,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setAuthModalVisible(false);
      setSuccessMsg(`Transfer completed. Reference: ${res.reference}`);
      setAmountInput('');
      setNote('');
      idempotencyKeyRef.current = '';
    } catch (err: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const msg =
        err instanceof ApiError
          ? err.message
          : err?.message || 'Transfer failed. Please verify recipient and balance.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const secureAuth = useSecureAuth({
    onSuccess: executeTransfer,
    onError: (msg: string) => setErrorMsg(msg),
    autoPromptBiometric: false,
  });
  latestRef.current.pin = secureAuth.pin;

  const handleContinue = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!recipient.trim()) {
      setErrorMsg('Enter a valid recipient Wallet ID.');
      return;
    }
    if (amountNum <= 0) {
      setErrorMsg('Enter an amount greater than 0 XAF.');
      return;
    }
    if (secureAuth.locked) {
      setErrorMsg(`Security lockout active. Try again in ${secureAuth.lockedTime}s.`);
      return;
    }
    secureAuth.setPin('');
    secureAuth.switchToPin();
    setAuthModalVisible(true);
  };

  const bg = c.background ?? c.surface ?? '#F7FAF8';
  const cardBg = c.surfaceContainer ?? c.card ?? '#FFFFFF';
  const inputBg = c.surfaceContainerLow ?? c.surfaceLight ?? '#F1F4F3';
  const border = c.outlineVariant ?? c.border ?? '#BDC9C6';
  const textPrimary = c.onSurface ?? c.textPrimary ?? '#181C1C';
  const textSecondary = c.onSurfaceVariant ?? c.textSecondary ?? '#3E4947';
  const primary = c.primary ?? '#005C55';
  const onPrimary = c.onPrimary ?? '#FFFFFF';
  const errorColor = c.error ?? '#BA1A1A';

  return (
    <ScrollView style={[styles.root, { backgroundColor: bg }]} contentContainerStyle={styles.content}>
      <View style={styles.topRow}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: cardBg, borderColor: border }]}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={20} color={textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: textPrimary }]}>Send Money</Text>
      </View>

      {errorMsg ? (
        <View style={[styles.alertBox, { borderColor: errorColor, backgroundColor: cardBg }]}>
          <Ionicons name="alert-circle" size={18} color={errorColor} />
          <Text style={[styles.alertText, { color: errorColor }]}>{errorMsg}</Text>
        </View>
      ) : null}

      {successMsg ? (
        <View style={[styles.alertBox, { borderColor: primary, backgroundColor: cardBg }]}>
          <Ionicons name="checkmark-circle" size={18} color={primary} />
          <Text style={[styles.alertText, { color: textPrimary }]}>{successMsg}</Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
        <Text style={[styles.label, { color: textSecondary }]}>Recipient Wallet ID or Phone</Text>
        <TextInput
          style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: border }]}
          value={recipient}
          onChangeText={setRecipient}
          autoCapitalize="characters"
          placeholder="WLT-EL-XXXXXX or +237..."
          placeholderTextColor={textSecondary}
        />

        <Text style={[styles.label, { color: textSecondary }]}>Amount (XAF)</Text>
        <TextInput
          style={[styles.amountInput, { backgroundColor: inputBg, color: textPrimary, borderColor: border }]}
          value={amountInput}
          onChangeText={setAmountInput}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor={textSecondary}
        />

        <Text style={[styles.label, { color: textSecondary }]}>Note (Optional)</Text>
        <TextInput
          style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: border }]}
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Bus ticket split"
          placeholderTextColor={textSecondary}
        />
      </View>

      <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: textSecondary }]}>Transfer Amount</Text>
          <Text style={[styles.summaryVal, { color: textPrimary }]}>{amountNum.toLocaleString()} XAF</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryLabel, { color: textSecondary }]}>Transfer Fee</Text>
          <Text style={[styles.summaryVal, { color: textPrimary }]}>{feeAmt.toLocaleString()} XAF</Text>
        </View>
        <View style={[styles.summaryRow, styles.totalRow, { borderTopColor: border }]}>
          <Text style={[styles.totalLabel, { color: textPrimary }]}>Total Debit</Text>
          <Text style={[styles.totalVal, { color: primary }]}>{totalAmt.toLocaleString()} XAF</Text>
        </View>
      </View>

      <Pressable
        style={[styles.cta, { backgroundColor: primary, opacity: loading ? 0.7 : 1 }]}
        disabled={loading}
        onPress={handleContinue}
      >
        {loading ? (
          <ActivityIndicator color={onPrimary} />
        ) : (
          <>
            <Ionicons
              name={secureAuth.biometricAvailable ? 'finger-print' : 'shield-checkmark'}
              size={18}
              color={onPrimary}
            />
            <Text style={[styles.ctaText, { color: onPrimary }]}>
              {secureAuth.biometricAvailable ? 'Authorize with Biometrics / PIN' : 'Authorize with Safe PIN'}
            </Text>
          </>
        )}
      </Pressable>

      <Modal
        visible={authModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAuthModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: border }]}>
            <Text style={[styles.modalTitle, { color: textPrimary }]}>Authorize Transfer</Text>
            <Text style={[styles.modalSub, { color: textSecondary }]}>
              Confirm transfer of {totalAmt.toLocaleString()} XAF to {recipient.trim().toUpperCase()}
            </Text>

            {secureAuth.pinError ? (
              <Text style={{ color: errorColor, fontSize: 12, fontWeight: '600' }}>
                {secureAuth.pinError}
              </Text>
            ) : null}

            <TextInput
              style={[styles.pinInput, { backgroundColor: inputBg, color: textPrimary, borderColor: border }]}
              value={secureAuth.pin}
              onChangeText={secureAuth.setPin}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="••••••"
              placeholderTextColor={textSecondary}
            />

            {false ? (
              <TouchableOpacity
                style={[styles.bioLink, { borderColor: border }]}
                onPress={() => secureAuth.switchToBiometric?.()}
              >
                <Ionicons name="finger-print" size={18} color={primary} />
                <Text style={{ color: primary, fontWeight: '700', fontSize: 13 }}>
                  Use Fingerprint / Face ID
                </Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { borderColor: border, borderWidth: 1 }]}
                onPress={() => setAuthModalVisible(false)}
              >
                <Text style={{ color: textPrimary, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: primary }]}
                onPress={() => secureAuth.verifyPin(secureAuth.pin)}
              >
                <Text style={{ color: onPrimary, fontWeight: '800' }}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 20, paddingTop: 52, paddingBottom: 40, gap: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800' },
  alertBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1 },
  alertText: { flex: 1, fontSize: 13, fontWeight: '600' },
  card: { borderRadius: 20, padding: 16, gap: 10, borderWidth: 1 },
  label: { fontSize: 12, fontWeight: '700' },
  input: { borderRadius: 12, borderWidth: 1, padding: 13, fontSize: 14 },
  amountInput: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 24, fontWeight: '800' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontSize: 13 },
  summaryVal: { fontSize: 13, fontWeight: '700' },
  totalRow: { borderTopWidth: 1, paddingTop: 10, marginTop: 4 },
  totalLabel: { fontSize: 14, fontWeight: '800' },
  totalVal: { fontSize: 16, fontWeight: '900' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, paddingVertical: 16 },
  ctaText: { fontSize: 15, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 },
  modalCard: { borderRadius: 24, padding: 20, gap: 12, borderWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalSub: { fontSize: 13 },
  pinInput: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 20, textAlign: 'center', letterSpacing: 6 },
  bioLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalBtn: { flex: 1, borderRadius: 999, paddingVertical: 13, alignItems: 'center' },
});