import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';

export type PaymentMethod = 'MTN' | 'ORANGE' | 'WALLET' | 'CARD';
type SheetStep = 'method' | 'details' | 'processing' | 'success' | 'failed';

export interface MobilePaymentSheetProps {
  visible: boolean;
  onClose: () => void;
  amount: number;
  paymentRequestId: string;
  walletBalance?: number;
  apiBaseUrl?: string;
  authToken?: string;
  onSuccess?: (trxId: string) => void;
}

const METHODS: Array<{
  value: PaymentMethod;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { value: 'MTN', title: 'MTN Mobile Money', subtitle: 'Instant MoMo push approval', icon: 'phone-portrait-outline' },
  { value: 'ORANGE', title: 'Orange Money', subtitle: 'Instant OM push approval', icon: 'phone-portrait-outline' },
  { value: 'WALLET', title: 'EatPay Wallet', subtitle: 'Zero-fee instant balance debit', icon: 'wallet-outline' },
  { value: 'CARD', title: 'Credit / Debit Card', subtitle: 'Visa & Mastercard secure checkout', icon: 'card-outline' },
];

export function PaymentSheet({
  visible,
  onClose,
  amount,
  paymentRequestId,
  walletBalance,
  apiBaseUrl = 'https://eatalyft.cm',
  authToken,
  onSuccess,
}: MobilePaymentSheetProps) {
  const [step, setStep] = useState<SheetStep>('method');
  const [method, setMethod] = useState<PaymentMethod>('MTN');
  const [phone, setPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [trxId, setTrxId] = useState('');

  // Smooth spring & progress animations
  const slideAnim = useRef(new Animated.Value(40)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0.15)).current;
  const checkScale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setStep('method');
      setErrorMsg('');
      slideAnim.setValue(40);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.spring(slideAnim, { toValue: 0, damping: 24, stiffness: 280, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, fadeAnim, slideAnim]);

  useEffect(() => {
    if (step === 'processing') {
      progressAnim.setValue(0.15);
      Animated.timing(progressAnim, {
        toValue: 0.92,
        duration: 3800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }
    if (step === 'success') {
      checkScale.setValue(0);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(checkScale, {
        toValue: 1,
        damping: 14,
        stiffness: 260,
        useNativeDriver: true,
      }).start();
    }
    if (step === 'failed') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  }, [step, progressAnim, checkScale]);

  const selectMethod = (next: PaymentMethod) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setMethod(next);
    setStep('details');
  };

  const handlePaySubmit = async () => {
    if ((method === 'MTN' || method === 'ORANGE') && phone.replace(/\D/g, '').length < 9) {
      setErrorMsg('Enter a valid 9-digit mobile money number.');
      return;
    }
    setErrorMsg('');
    setStep('processing');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    try {
      const res = await fetch(`${apiBaseUrl}/api/payments/initiate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          amount,
          paymentRequestId,
          method,
          phone: phone.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || json?.error || 'Payment could not be completed.');
      }
      const ref = json?.trxID || json?.reference || paymentRequestId;
      setTrxId(ref);
      setStep('success');
      onSuccess?.(ref);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transaction failed.');
      setStep('failed');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable style={styles.backdrop} onPress={step === 'processing' ? undefined : onClose} />

        <Animated.View
          style={[
            styles.sheet,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <View style={styles.handle} />

          {/* STEP 1: CHOOSE PAYMENT METHOD */}
          {step === 'method' && (
            <View style={styles.section}>
              <Text style={styles.amountBadge}>XAF {Math.round(amount).toLocaleString()}</Text>
              <Text style={styles.title}>Payment methods</Text>
              <Text style={styles.subtitle}>Choose how you would like to pay</Text>

              <View style={styles.list}>
                {METHODS.map((item) => {
                  const disabled =
                    item.value === 'WALLET' &&
                    typeof walletBalance === 'number' &&
                    walletBalance < amount;

                  return (
                    <TouchableOpacity
                      key={item.value}
                      disabled={disabled}
                      activeOpacity={0.85}
                      onPress={() => selectMethod(item.value)}
                      style={[styles.methodRow, disabled && styles.methodDisabled]}
                    >
                      <View style={styles.methodLeft}>
                        <View style={styles.iconBox}>
                          <Ionicons name={item.icon} size={20} color="#ec1313" />
                        </View>
                        <View>
                          <Text style={styles.methodTitle}>{item.title}</Text>
                          <Text style={styles.methodSub}>
                            {item.value === 'WALLET' && typeof walletBalance === 'number'
                              ? `Balance: XAF ${Math.round(walletBalance).toLocaleString()}`
                              : item.subtitle}
                          </Text>
                        </View>
                      </View>
                      <Ionicons name="arrow-forward" size={18} color="#94a3b8" />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* STEP 2: ENTER PAYMENT DETAILS */}
          {step === 'details' && (
            <View style={styles.section}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.title}>{METHODS.find((m) => m.value === method)?.title}</Text>
                  <Text style={styles.subtitle}>Confirm your payment details</Text>
                </View>
                <TouchableOpacity onPress={() => setStep('method')}>
                  <Text style={styles.changeLink}>Change</Text>
                </TouchableOpacity>
              </View>

              {(method === 'MTN' || method === 'ORANGE') && (
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>MOBILE MONEY NUMBER</Text>
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    placeholder="e.g. 670 000 000"
                    placeholderTextColor="#94a3b8"
                    style={styles.input}
                  />
                </View>
              )}

              {method === 'WALLET' && (
                <View style={styles.infoBox}>
                  <Text style={styles.infoText}>
                    XAF {Math.round(amount).toLocaleString()} will be deducted instantly from your EatPay wallet.
                  </Text>
                </View>
              )}

              {method === 'CARD' && (
                <View style={styles.infoBox}>
                  <Text style={styles.infoText}>
                    You will complete secure 3D-Secure verification for XAF {Math.round(amount).toLocaleString()}.
                  </Text>
                </View>
              )}

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

              <TouchableOpacity activeOpacity={0.9} onPress={handlePaySubmit} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Pay XAF {Math.round(amount).toLocaleString()}</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* STEP 3: PROCESSING ANIMATION */}
          {step === 'processing' && (
            <View style={styles.centerSection}>
              <View style={styles.processingIcon}>
                <Ionicons name="paper-plane" size={32} color="#10b981" />
              </View>
              <Text style={styles.title}>Payment processing...</Text>
              <Text style={styles.centerSub}>
                Please wait while we confirm your transaction. Approve any prompt on your phone.
              </Text>
              <View style={styles.progressTrack}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              </View>
            </View>
          )}

          {/* STEP 4: PAYMENT SUCCESSFUL */}
          {step === 'success' && (
            <View style={styles.centerSection}>
              <Animated.View style={[styles.successCircle, { transform: [{ scale: checkScale }] }]}>
                <Ionicons name="checkmark" size={34} color="#ffffff" />
              </Animated.View>
              <Text style={styles.title}>Payment successful!</Text>
              <Text style={styles.centerSub}>
                Your transaction of XAF {Math.round(amount).toLocaleString()} has been confirmed.
              </Text>
              {trxId ? <Text style={styles.refText}>REF: {trxId}</Text> : null}
              <TouchableOpacity activeOpacity={0.9} onPress={onClose} style={styles.darkBtn}>
                <Text style={styles.primaryBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* FAILED STATE */}
          {step === 'failed' && (
            <View style={styles.centerSection}>
              <View style={styles.failedCircle}>
                <Ionicons name="close" size={32} color="#ef4444" />
              </View>
              <Text style={styles.title}>Payment not completed</Text>
              <Text style={styles.centerSub}>{errorMsg}</Text>
              <TouchableOpacity activeOpacity={0.9} onPress={() => setStep('method')} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15, 23, 42, 0.55)' },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 40 : 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 18,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
    marginBottom: 18,
  },
  section: { gap: 14 },
  centerSection: { alignItems: 'center', paddingVertical: 20, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountBadge: { fontSize: 12, fontWeight: '800', letterSpacing: 1.5, color: '#ec1313' },
  title: { fontSize: 22, fontWeight: '900', color: '#0f172a', letterSpacing: -0.4 },
  subtitle: { fontSize: 13, color: '#64748b' },
  centerSub: { fontSize: 13, color: '#64748b', textAlign: 'center', maxWidth: 280, lineHeight: 19 },
  list: { gap: 10, marginTop: 4 },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 18,
    padding: 14,
    backgroundColor: '#ffffff',
  },
  methodDisabled: { opacity: 0.45 },
  methodLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(236, 19, 19, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodTitle: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  methodSub: { fontSize: 12, color: '#64748b', marginTop: 1 },
  changeLink: { fontSize: 13, fontWeight: '800', color: '#ec1313' },
  inputGroup: { gap: 6, marginTop: 4 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 1, color: '#64748b' },
  input: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  infoBox: { backgroundColor: '#f8fafc', borderRadius: 16, padding: 14 },
  infoText: { fontSize: 13, fontWeight: '600', color: '#334155', lineHeight: 19 },
  errorText: { fontSize: 12, fontWeight: '700', color: '#ef4444' },
  primaryBtn: {
    marginTop: 6,
    height: 52,
    borderRadius: 999,
    backgroundColor: '#ec1313',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  darkBtn: {
    marginTop: 14,
    height: 52,
    borderRadius: 999,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  primaryBtnText: { fontSize: 15, fontWeight: '900', color: '#ffffff' },
  processingIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  progressTrack: {
    width: '85%',
    height: 8,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    overflow: 'hidden',
    marginTop: 12,
  },
  progressFill: { height: '100%', backgroundColor: '#ec1313', borderRadius: 999 },
  successCircle: {
    width: 68,
    height: 68,
    borderRadius: 999,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  failedCircle: {
    width: 64,
    height: 64,
    borderRadius: 999,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  refText: { fontSize: 11, fontWeight: '700', color: '#94a3b8', letterSpacing: 1 },
});