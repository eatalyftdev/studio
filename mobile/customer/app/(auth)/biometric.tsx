/**
 * EataLyft Customer App — Biometric Authentication Screen
 * Based on Fingerprint.png / Face Id.png from Fintech App UI Kit (Community)
 * Supports both Face ID (iOS) and Fingerprint (Android) with fallback to PIN
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Animated,
  Easing,
  Platform,
  Alert,
  BackHandler,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { EataTokens } from '@theme/tokens';
import { HapticButton } from '@shared/components/HapticButton';
import { FintechInput, ErrorBanner, triggerErrorFeedback, triggerTapFeedback } from '../../../components/ui/FintechFeedback';

const PIN_LENGTH = 4;
const MAX_ATTEMPTS = 3;

type AuthMode = 'biometric' | 'pin';
type BiometricType = 'fingerprint' | 'face' | 'none';

export default function BiometricAuthScreen() {
  const router = useRouter();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const targetRoute = redirect || '/(tabs)';

  const [mode, setMode] = useState<AuthMode>('biometric');
  const [biometricType, setBiometricType] = useState<BiometricType>('none');
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [locked, setLocked] = useState(false);
  const [lockoutTime, setLockoutTime] = useState(0);
  const [authenticating, setAuthenticating] = useState(false);
  const [success, setSuccess] = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const lockoutAnim = useRef(new Animated.Value(0)).current;

  const checkBiometric = useCallback(async () => {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    const supported = await LocalAuthentication.supportedAuthenticationTypesAsync();

    let type: BiometricType = 'none';
    if (supported.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      type = 'face';
    } else if (supported.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      type = 'fingerprint';
    }

    setBiometricType(type);
    setBiometricAvailable(hasHardware && isEnrolled);
    return hasHardware && isEnrolled;
  }, []);

  useEffect(() => {
    checkBiometric().then((available) => {
      if (available) {
        authenticateBiometric();
      } else {
        setMode('pin');
      }
    });
  }, [checkBiometric]);

  const animatePulse = () => {
    pulseAnim.setValue(1);
    Animated.timing(pulseAnim, {
      toValue: 0.6,
      duration: 1000,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    }).start(() => {
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 1000,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start(animatePulse);
    });
  };

  useEffect(() => {
    animatePulse();
    return () => { pulseAnim.stopAnimation(); };
  }, []);

  const authenticateBiometric = async () => {
    if (authenticating || locked) return;
    setAuthenticating(true);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: biometricType === 'face' ? 'Look at your device to authenticate' : 'Place your finger on the sensor',
        fallbackLabel: 'Use PIN instead',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });

      if (result.success) {
        onAuthSuccess();
      } else if (result.error === 'user_fallback') {
        setMode('pin');
        setAuthenticating(false);
      } else {
        onAuthFailure();
      }
    } catch {
      onAuthFailure();
    }
  };

  const onAuthSuccess = async () => {
    triggerTapFeedback();
    setSuccess(true);
    setAttempts(0);
    setPin('');
    setPinError(null);

    // Store auth timestamp for session management
    await SecureStore.setItemAsync('eatalyft_last_auth', Date.now().toString());

    setTimeout(() => {
      router.replace(targetRoute as never);
    }, 600);
  };

  const onAuthFailure = () => {
    triggerErrorFeedback();
    const newAttempts = attempts + 1;
    setAttempts(newAttempts);

    if (newAttempts >= MAX_ATTEMPTS) {
      setLocked(true);
      const lockoutMs = 30000; // 30 seconds
      setLockoutTime(Date.now() + lockoutMs);
      lockoutAnim.setValue(0);
      Animated.timing(lockoutAnim, {
        toValue: 1,
        duration: lockoutMs,
        useNativeDriver: true,
      }).start(() => {
        setLocked(false);
        setAttempts(0);
      });
    }

    setAuthenticating(false);
    if (mode === 'biometric') {
      setMode('pin');
    }
  };

  const handlePinInput = (digit: string) => {
    if (pin.length >= PIN_LENGTH || locked) return;
    triggerTapFeedback();
    const newPin = pin + digit;
    setPin(newPin);
    setPinError(null);

    if (newPin.length === PIN_LENGTH) {
      verifyPin(newPin);
    }
  };

  const verifyPin = async (enteredPin: string) => {
    if (locked) return;
    setAuthenticating(true);
    setPinError(null);

    try {
      const storedPin = await SecureStore.getItemAsync('eatalyft_pin');
      if (storedPin && storedPin === enteredPin) {
        onAuthSuccess();
      } else {
        onAuthFailure();
        if (!locked) {
          setPinError('Incorrect PIN. Try again.');
          shakeAnim.setValue(0);
          Animated.sequence([
            Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: -6, duration: 50, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: 6, duration: 50, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
          ]).start();
        }
      }
    } catch {
      onAuthFailure();
    } finally {
      setAuthenticating(false);
    }
  };

  const handleBackspace = () => {
    if (pin.length > 0 && !locked) {
      triggerTapFeedback();
      setPin(pin.slice(0, -1));
      setPinError(null);
    }
  };

  const switchToPin = () => {
    triggerTapFeedback();
    setMode('pin');
    setPin('');
    setPinError(null);
  };

  const handleHardwareBack = () => {
    if (mode === 'pin') {
      setMode('biometric');
      setPin('');
      setPinError(null);
      authenticateBiometric();
      return true;
    }
    return false;
  };

  useEffect(() => {
    const backHandler = BackHandler.addEventListener('hardwareBackPress', handleHardwareBack);
    return () => backHandler.remove();
  }, [mode]);

  // Lockout countdown
  useEffect(() => {
    if (!locked) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((lockoutTime - Date.now()) / 1000));
      if (remaining <= 0) {
        setLocked(false);
        setLockoutTime(0);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [locked, lockoutTime]);

  const biometricIcon = biometricType === 'face' ? '👁️' : '👆';
  const biometricLabel = biometricType === 'face' ? 'Face ID' : 'Fingerprint';

  if (success) {
    return (
      <SafeAreaView style={styles.successContainer}>
        <Animated.View
          style={[
            styles.successCard,
            { transform: [{ scale: pulseAnim }] },
          ]}
        >
          <View style={styles.successIcon}>
            <Text style={{ fontSize: 64 }}>✓</Text>
          </View>
          <Text style={styles.successTitle}>Welcome back!</Text>
          <Text style={styles.successSubtitle}>Redirecting...</Text>
        </Animated.View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {locked && (
        <Animated.View
          style={[
            styles.lockoutBanner,
            { opacity: lockoutAnim },
          ]}
        >
          <Text style={styles.lockoutIcon}>🔒</Text>
          <Text style={styles.lockoutText}>
            Too many attempts. Try again in {Math.ceil((lockoutTime - Date.now()) / 1000)}s
          </Text>
        </Animated.View>
      )}

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* ── Header ── */}
        <View style={styles.header}>
          <LinearGradient
            colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
            style={styles.headerGradient}
          >
            <View style={styles.headerContent}>
              <Text style={styles.headerTitle}>EataLyft</Text>
              <Text style={styles.headerSubtitle}>Secure Authentication</Text>
            </View>
          </LinearGradient>
        </View>

        {/* ── Biometric Animation ── */}
        <View style={styles.biometricSection}>
          <Animated.View
            style={[
              styles.biometricCircle,
              { transform: [{ scale: pulseAnim }] },
            ]}
          >
            <Text style={styles.biometricIcon}>{biometricIcon}</Text>
            <View style={styles.pulseRing} />
          </Animated.View>

          <Text style={styles.biometricLabel}>
            {mode === 'biometric'
              ? `Authenticate with ${biometricLabel}`
              : 'Enter your 4-digit PIN'}
          </Text>

          {mode === 'biometric' && biometricAvailable && (
            <Text style={styles.biometricHint}>
              {biometricType === 'face'
                ? 'Look at your device to authenticate'
                : 'Place your finger on the sensor'}
            </Text>
          )}

          {mode === 'biometric' && !biometricAvailable && (
            <Text style={styles.biometricHint}>
              {biometricLabel} not set up. Please use PIN.
            </Text>
          )}
        </View>

        {/* Fallback Options */}
        <View style={styles.fallbackSection}>
          <HapticButton
            haptic="light"
            style={styles.fallbackBtn}
            onPress={() => {
              triggerTapFeedback();
              router.push('/auth/forgot-pin' as never);
            }}
          >
            <Text style={styles.fallbackBtnText}>Forgot PIN?</Text>
          </HapticButton>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Your biometric data never leaves your device.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EataTokens.colors.bg },
  successContainer: { flex: 1, backgroundColor: EataTokens.colors.bg, alignItems: 'center', justifyContent: 'center' },
  successCard: { alignItems: 'center', padding: EataTokens.spacing.xl },
  successIcon: { width: 120, height: 120, borderRadius: 60, backgroundColor: EataTokens.colors.success + '18', alignItems: 'center', justifyContent: 'center', marginBottom: EataTokens.spacing.lg },
  successTitle: { color: EataTokens.colors.white, fontSize: 24, fontWeight: '800' },
  successSubtitle: { color: EataTokens.colors.textMuted, fontSize: 14, marginTop: EataTokens.spacing.xs },

  scrollView: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: EataTokens.spacing.xl },

  lockoutBanner: {
    position: 'absolute',
    top: EataTokens.spacing.lg,
    left: EataTokens.spacing.lg,
    right: EataTokens.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: EataTokens.spacing.sm,
    backgroundColor: EataTokens.colors.errorSoft,
    borderWidth: 1.5,
    borderColor: EataTokens.colors.error,
    borderRadius: EataTokens.radius.md,
    padding: EataTokens.spacing.md,
    zIndex: 100,
  },
  lockoutIcon: { fontSize: 20 },
  lockoutText: { color: EataTokens.colors.error, fontSize: 13, fontWeight: '600', flex: 1 },

  header: { marginBottom: EataTokens.spacing.xl },
  headerGradient: { paddingTop: EataTokens.spacing.xl, paddingBottom: EataTokens.spacing.lg, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  headerContent: { alignItems: 'center' },
  headerTitle: { color: EataTokens.colors.white, fontSize: 32, fontWeight: '800', letterSpacing: -1 },
  headerSubtitle: { color: 'rgba(255,255,255,0.6)', fontSize: 14, fontWeight: '500', marginTop: 4 },

  biometricSection: { alignItems: 'center', paddingHorizontal: EataTokens.spacing.lg, marginTop: -EataTokens.spacing.md, marginBottom: EataTokens.spacing.xl },
  biometricCircle: { width: 140, height: 140, borderRadius: 70, backgroundColor: EataTokens.colors.primarySoft, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: EataTokens.colors.primary },
  biometricIcon: { fontSize: 56 },
  pulseRing: { position: 'absolute', width: 160, height: 160, borderRadius: 80, borderWidth: 2, borderColor: EataTokens.colors.primary, opacity: 0.3 },
  biometricLabel: { color: EataTokens.colors.white, fontSize: 18, fontWeight: '700', marginTop: EataTokens.spacing.lg, textAlign: 'center' },
  biometricHint: { color: EataTokens.colors.textMuted, fontSize: 13, marginTop: EataTokens.spacing.xs, textAlign: 'center', paddingHorizontal: EataTokens.spacing.lg },

  pinSection: { alignItems: 'center', paddingHorizontal: EataTokens.spacing.lg, marginTop: EataTokens.spacing.lg, gap: EataTokens.spacing.lg },
  pinDots: { flexDirection: 'row', gap: EataTokens.spacing.md },
  pinDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: EataTokens.colors.border, backgroundColor: EataTokens.colors.surfaceInput },
  pinDotFilled: { backgroundColor: EataTokens.colors.primary, borderColor: EataTokens.colors.primary },
  pinDotActive: { borderColor: EataTokens.colors.primary, borderWidth: 3 },
  pinDotInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: EataTokens.colors.white },
  lockedText: { color: EataTokens.colors.error, fontSize: 13, fontWeight: '600' },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: EataTokens.spacing.md, width: '100%', maxWidth: 280 },
  key: { width: 80, height: 80, borderRadius: 40, backgroundColor: EataTokens.colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: EataTokens.colors.border },
  keyDelete: { backgroundColor: EataTokens.colors.surfaceInput },
  keyEmpty: { backgroundColor: 'transparent', borderWidth: 0 },
  keyDisabled: { opacity: 0.4 },
  keyText: { color: EataTokens.colors.white, fontSize: 24, fontWeight: '700' },
  keyDeleteText: { fontSize: 20 },
  keyEmptyText: { opacity: 0 },
  switchBtn: { marginTop: EataTokens.spacing.sm },
  switchBtnText: { color: EataTokens.colors.primary, fontSize: 13, fontWeight: '700' },

  fallbackSection: { paddingHorizontal: EataTokens.spacing.lg, marginTop: EataTokens.spacing.xl, paddingBottom: EataTokens.spacing.xl },
  fallbackBtn: { alignItems: 'center', paddingVertical: EataTokens.spacing.sm },
  fallbackBtnText: { color: EataTokens.colors.primary, fontSize: 14, fontWeight: '700' },

  footer: { paddingHorizontal: EataTokens.spacing.lg, paddingBottom: EataTokens.spacing.lg, alignItems: 'center' },
  footerText: { color: EataTokens.colors.textMuted, fontSize: 11, fontWeight: '500', textAlign: 'center' },
});