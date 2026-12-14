import React, { useCallback, useMemo, useRef, useState } from 'react';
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
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@shared/ThemeContext';
import { api, ApiError } from '@shared/api';
import { useSecureAuth } from '../../hooks/useSecureAuth';

const CURRENCIES = ['XAF', 'USD', 'EUR', 'NGN'] as const;

export default function ConvertScreen() {
  const router = useRouter();
  const theme = useTheme();
  const c = theme?.colors ?? {};

  const [fromCurr, setFromCurr] = useState<string>('XAF');
  const [toCurr, setToCurr] = useState<string>('USD');
  const [amountInput, setAmountInput] = useState<string>('65000');
  const [authModalVisible, setAuthModalVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const amountNum = useMemo(() => {
    const n = parseFloat(amountInput.replace(/,/g, '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [amountInput]);

  const rate = useMemo(() => {
    if (fromCurr === toCurr) return 1;
    if (fromCurr === 'XAF' && toCurr === 'USD') return 0.00162;
    if (fromCurr === 'USD' && toCurr === 'XAF') return 615;
    if (fromCurr === 'XAF' && toCurr === 'EUR') return 0.001524;
    if (fromCurr === 'EUR' && toCurr === 'XAF') return 655.957;
    if (fromCurr === 'XAF' && toCurr === 'NGN') return 2.55;
    if (fromCurr === 'NGN' && toCurr === 'XAF') return 0.39;
    return 1;
  }, [fromCurr, toCurr]);

  const convertedAmount = useMemo(() => {
    const val = amountNum * rate;
    return toCurr === 'XAF' ? Math.round(val).toLocaleString() : val.toFixed(2);
  }, [amountNum, rate, toCurr]);

  const latestRef = useRef({ fromCurr, toCurr, amountNum, convertedAmount, pin: '' });
  latestRef.current = { ...latestRef.current, fromCurr, toCurr, amountNum, convertedAmount };

  const executeConversion = useCallback(async () => {
    const {
      fromCurr: fVal,
      toCurr: tVal,
      amountNum: aVal,
      convertedAmount: convVal,
      pin: pinVal,
    } = latestRef.current;
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res: any = await (api as any).wallet?.executeConversion?.({
        from: fVal,
        to: tVal,
        amount: aVal,
        pin: pinVal || undefined,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setAuthModalVisible(false);
      setSuccessMsg(
        res?.message || `Converted ${aVal.toLocaleString()} ${fVal} to ${convVal} ${tVal}.`
      );
    } catch (err: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const msg =
        err instanceof ApiError
          ? err.message
          : err?.message || 'Conversion failed. Please verify balance and rates.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const secureAuth = useSecureAuth({
    onSuccess: executeConversion,
    onError: (msg: string) => setErrorMsg(msg),
  });
  latestRef.current.pin = secureAuth.pin;

  const handleConfirm = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (fromCurr === toCurr) {
      setErrorMsg('Select two different currencies.');
      return;
    }
    if (amountNum <= 0) {
      setErrorMsg('Enter a valid amount to convert.');
      return;
    }
    if (secureAuth.locked) {
      setErrorMsg(`Security lockout active. Try again in ${secureAuth.lockedTime}s.`);
      return;
    }
    secureAuth.setPin('');
    setAuthModalVisible(true);
    if (secureAuth.biometricAvailable && secureAuth.mode === 'biometric') {
      secureAuth.switchToBiometric?.();
    }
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
        <Text style={[styles.title, { color: textPrimary }]}>Cross-Border FX Convert</Text>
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
        <Text style={[styles.label, { color: textSecondary }]}>From Currency</Text>
        <View style={styles.chipRow}>
          {CURRENCIES.map((cur) => (
            <TouchableOpacity
              key={`from-${cur}`}
              style={[
                styles.chip,
                {
                  backgroundColor: fromCurr === cur ? primary : inputBg,
                  borderColor: fromCurr === cur ? primary : border,
                },
              ]}
              onPress={() => setFromCurr(cur)}
            >
              <Text style={{ color: fromCurr === cur ? onPrimary : textPrimary, fontWeight: '800', fontSize: 12 }}>
                {cur}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: textSecondary }]}>You Convert ({fromCurr})</Text>
        <TextInput
          style={[styles.input, { backgroundColor: inputBg, color: textPrimary, borderColor: border }]}
          value={amountInput}
          onChangeText={setAmountInput}
          keyboardType="numeric"
          placeholder="0"
          placeholderTextColor={textSecondary}
        />

        <TouchableOpacity
          style={[styles.swapPill, { backgroundColor: primary }]}
          onPress={() => {
            setFromCurr(toCurr);
            setToCurr(fromCurr);
          }}
        >
          <Ionicons name="swap-vertical" size={18} color={onPrimary} />
          <Text style={[styles.swapText, { color: onPrimary }]}>
            1 {fromCurr} = {rate} {toCurr}
          </Text>
        </TouchableOpacity>

        <Text style={[styles.label, { color: textSecondary }]}>To Currency</Text>
        <View style={styles.chipRow}>
          {CURRENCIES.map((cur) => (
            <TouchableOpacity
              key={`to-${cur}`}
              style={[
                styles.chip,
                {
                  backgroundColor: toCurr === cur ? primary : inputBg,
                  borderColor: toCurr === cur ? primary : border,
                },
              ]}
              onPress={() => setToCurr(cur)}
            >
              <Text style={{ color: toCurr === cur ? onPrimary : textPrimary, fontWeight: '800', fontSize: 12 }}>
                {cur}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: textSecondary }]}>You Receive ({toCurr})</Text>
        <View style={[styles.resultBox, { backgroundColor: inputBg, borderColor: border }]}>
          <Text style={[styles.resultText, { color: primary }]}>
            {convertedAmount} {toCurr}
          </Text>
        </View>
      </View>

      <Pressable
        style={[styles.cta, { backgroundColor: primary, opacity: loading ? 0.7 : 1 }]}
        disabled={loading}
        onPress={handleConfirm}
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
              {secureAuth.biometricAvailable ? 'Confirm with Biometrics / PIN' : 'Confirm with Safe PIN'}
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
            <Text style={[styles.modalTitle, { color: textPrimary }]}>Authorize FX Conversion</Text>
            <Text style={[styles.modalSub, { color: textSecondary }]}>
              Convert {amountNum.toLocaleString()} {fromCurr} to {convertedAmount} {toCurr}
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

            {secureAuth.biometricAvailable ? (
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
  title: { fontSize: 20, fontWeight: '800' },
  alertBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, borderWidth: 1 },
  alertText: { flex: 1, fontSize: 13, fontWeight: '600' },
  card: { borderRadius: 24, padding: 18, gap: 12, borderWidth: 1 },
  label: { fontSize: 12, fontWeight: '700' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, paddingVertical: 8, borderRadius: 999, borderWidth: 1, alignItems: 'center' },
  input: { fontSize: 26, fontWeight: '900', borderRadius: 14, borderWidth: 1, padding: 14 },
  swapPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 999, paddingVertical: 9 },
  swapText: { fontSize: 12, fontWeight: '800' },
  resultBox: { borderRadius: 14, borderWidth: 1, padding: 16 },
  resultText: { fontSize: 28, fontWeight: '900' },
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