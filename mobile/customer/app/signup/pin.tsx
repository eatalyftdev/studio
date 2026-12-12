import { getRestSession } from '@shared/restAuth';
import { getApiBaseUrl } from '@components/ui/apiBase';
import { useEffect, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { EataTokens } from '@theme/tokens';
import { ErrorBanner } from '@components/ui/FintechFeedback';

const PIN_STORAGE_KEY = 'eatalyft_safe_pin_v1';
const BIOMETRIC_ENABLED_KEY = 'eatalyft_biometric_enabled_v1';

export default function SafePinSetupScreen() {
  const router = useRouter();
  const [step, setStep] = useState<'create' | 'confirm'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    (async () => {
      const hasHw = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
      setBiometricAvailable(Boolean(hasHw && enrolled));
    })();
  }, []);

  const handleDigit = async (digit: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setErrorMsg(null);
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);

    if (next.length === 4) {
      if (step === 'create') {
        setFirstPin(next);
        setPin('');
        setStep('confirm');
      } else {
        if (next !== firstPin) {
          setErrorMsg('Safe PINs did not match. Please re-enter your 4-digit PIN.');
          setPin('');
          setFirstPin('');
          setStep('create');
          return;
        }
        await SecureStore.setItemAsync(PIN_STORAGE_KEY, next).catch(() => {});
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        const s = await getRestSession();
      if (s?.idToken) {
        await fetch(`${getApiBaseUrl()}/api/user/security/pin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.idToken}` },
          body: JSON.stringify({ action: 'set', pin }),
        }).catch(() => {});
      }
      router.replace('/(tabs)');
      }
    }
  };

  const handleBackspace = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setPin((p) => p.slice(0, -1));
  };

  const enableBiometrics = async () => {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: Platform.OS === 'ios' ? 'Enable Face ID / Touch ID' : 'Enable Fingerprint Unlock',
      fallbackLabel: 'Use Safe PIN',
    });
    if (res.success) {
      await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true').catch(() => {});
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      setErrorMsg('Biometric authentication cancelled. You can still set your 4-digit Safe PIN.');
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.lockBadge}>
          <Text style={styles.lockIcon}>🛡️</Text>
        </View>
        <Text style={styles.title}>
          {step === 'create' ? 'Create Your Safe PIN' : 'Confirm Your Safe PIN'}
        </Text>
        <Text style={styles.subtitle}>
          {step === 'create'
            ? 'Set a 4-digit Safe PIN to protect your EataPay wallet, eSIMs, and transfers.'
            : 'Re-enter the same 4-digit Safe PIN to lock your account.'}
        </Text>
      </View>

      <ErrorBanner message={errorMsg} onDismiss={() => setErrorMsg(null)} />

      {/* 4-Dot PIN Indicator */}
      <View style={styles.dotsRow}>
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < pin.length;
          return (
            <View
              key={idx}
              style={[
                styles.pinBox,
                filled && styles.pinBoxFilled,
                Boolean(errorMsg) && styles.pinBoxError,
              ]}
            >
              {filled ? <View style={styles.pinDot} /> : null}
            </View>
          );
        })}
      </View>

      {biometricAvailable && (
        <TouchableOpacity style={styles.bioChip} onPress={enableBiometrics} activeOpacity={0.85}>
          <Text style={styles.bioIcon}>{Platform.OS === 'ios' ? '🪪' : '👆'}</Text>
          <Text style={styles.bioText}>
            {Platform.OS === 'ios' ? 'Enable Face ID / Touch ID' : 'Enable Fingerprint Unlock'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Fintech Keypad */}
      <View style={styles.keypad}>
        {keys.map((k, idx) => {
          if (!k) return <View key={`empty-${idx}`} style={styles.keyEmpty} />;
          return (
            <TouchableOpacity
              key={k}
              style={styles.keyBtn}
              onPress={() => (k === '⌫' ? handleBackspace() : handleDigit(k))}
              activeOpacity={0.75}
            >
              <Text style={styles.keyText}>{k}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: EataTokens.colors.bg,
    paddingHorizontal: 24,
    paddingTop: 68,
    paddingBottom: 36,
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    gap: 10,
  },
  lockBadge: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: EataTokens.colors.primarySoft,
    borderWidth: 1,
    borderColor: EataTokens.colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  lockIcon: {
    fontSize: 30,
  },
  title: {
    color: EataTokens.colors.white,
    fontSize: 24,
    fontWeight: '900',
  },
  subtitle: {
    color: EataTokens.colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
  },
  pinBox: {
    width: 58,
    height: 62,
    borderRadius: EataTokens.radius.md,
    backgroundColor: EataTokens.colors.surfaceInput,
    borderWidth: 1.5,
    borderColor: EataTokens.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBoxFilled: {
    borderColor: EataTokens.colors.primary,
    backgroundColor: EataTokens.colors.primarySoft,
  },
  pinBoxError: {
    borderColor: EataTokens.colors.error,
  },
  pinDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: EataTokens.colors.white,
  },
  bioChip: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: EataTokens.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: EataTokens.colors.borderLight,
    borderRadius: EataTokens.radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  bioIcon: {
    fontSize: 16,
  },
  bioText: {
    color: EataTokens.colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  keypad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    paddingHorizontal: 10,
  },
  keyBtn: {
    width: '30%',
    height: 62,
    borderRadius: EataTokens.radius.lg,
    backgroundColor: EataTokens.colors.surface,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyEmpty: {
    width: '30%',
    height: 62,
  },
  keyText: {
    color: EataTokens.colors.white,
    fontSize: 22,
    fontWeight: '700',
  },
});