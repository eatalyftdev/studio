import React, { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Haptics from 'expo-haptics';
import { EataTokens } from '../../theme/tokens';

const PIN_STORAGE_KEY = 'eatalyft_safe_pin_v1';
const BIOMETRIC_ENABLED_KEY = 'eatalyft_biometric_enabled_v1';

export function AppLockGate({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false);
  const [savedPin, setSavedPin] = useState<string | null>(null);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);
  const appState = useRef<string>(AppState.currentState || 'active');

  const checkLockConfig = async () => {
    const pin = await SecureStore.getItemAsync(PIN_STORAGE_KEY).catch(() => null);
    const bio = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY).catch(() => null);
    setSavedPin(pin);
    setBioEnabled(bio === 'true');
    return { pin, bio: bio === 'true' };
  };

  const triggerBiometricPrompt = async () => {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: Platform.OS === 'ios' ? 'Unlock EataLyft with Face ID' : 'Unlock EataLyft with Fingerprint',
      fallbackLabel: 'Use Safe PIN',
    }).catch(() => ({ success: false }));
    if (res.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setLocked(false);
      setEntered('');
      setError(false);
    }
  };

  useEffect(() => {
    checkLockConfig().then(({ pin, bio }) => {
      if (pin || bio) {
        setLocked(true);
        if (bio) triggerBiometricPrompt();
      }
    });

    const sub = AppState.addEventListener('change', async (nextState) => {
      if (appState.current.match(/inactive|background/) && nextState === 'active') {
        const { pin, bio } = await checkLockConfig();
        if (pin || bio) {
          setLocked(true);
          setEntered('');
          if (bio) triggerBiometricPrompt();
        }
      }
      appState.current = nextState;
    });

    return () => sub.remove();
  }, []);

  const handleDigit = (d: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setError(false);
    const next = entered + d;
    setEntered(next);
    if (next.length === 4) {
      if (next === savedPin) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setLocked(false);
        setEntered('');
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        setError(true);
        setEntered('');
      }
    }
  };

  if (!locked) return <>{children}</>;

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', bioEnabled ? '🪪' : '', '0', '⌫'];

  return (
    <View style={styles.overlay}>
      <View style={styles.top}>
        <View style={styles.badge}><Text style={styles.badgeText}>EL</Text></View>
        <Text style={styles.title}>EataLyft Locked</Text>
        <Text style={styles.sub}>Enter your 4-digit Safe PIN or use biometrics to unlock</Text>
      </View>

      <View style={styles.dots}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.dotBox,
              i < entered.length && styles.dotBoxActive,
              error && styles.dotBoxError,
            ]}
          >
            {i < entered.length ? <View style={styles.dot} /> : null}
          </View>
        ))}
      </View>

      <View style={styles.keypad}>
        {keys.map((k, idx) => {
          if (!k) return <View key={`e-${idx}`} style={styles.keyEmpty} />;
          return (
            <TouchableOpacity
              key={`${k}-${idx}`}
              style={styles.key}
              onPress={() => {
                if (k === '⌫') setEntered((p) => p.slice(0, -1));
                else if (k === '🪪') triggerBiometricPrompt();
                else handleDigit(k);
              }}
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
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9998,
    backgroundColor: EataTokens.colors.bg,
    paddingHorizontal: 24,
    paddingTop: 72,
    paddingBottom: 38,
    justifyContent: 'space-between',
  },
  top: { alignItems: 'center', gap: 10 },
  badge: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: EataTokens.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFF', fontSize: 22, fontWeight: '900' },
  title: { color: '#FFF', fontSize: 22, fontWeight: '900' },
  sub: { color: '#A1A1AA', fontSize: 13, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  dotBox: {
    width: 54,
    height: 58,
    borderRadius: 14,
    backgroundColor: '#18181B',
    borderWidth: 1.5,
    borderColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotBoxActive: { borderColor: EataTokens.colors.primary, backgroundColor: EataTokens.colors.primarySoft },
  dotBoxError: { borderColor: EataTokens.colors.error },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFF' },
  keypad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12, paddingHorizontal: 10 },
  key: {
    width: '30%',
    height: 60,
    borderRadius: 18,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#27272A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyEmpty: { width: '30%', height: 60 },
  keyText: { color: '#FFF', fontSize: 22, fontWeight: '700' },
});