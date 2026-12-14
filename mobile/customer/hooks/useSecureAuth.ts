/**
 * Secure PIN/Biometric Verification Hook
 * 
 * Reusable hook for authenticating sensitive operations with Safe PIN or biometric.
 * Supports both PIN entry and device biometrics (Face ID / Fingerprint).
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import * as Haptics from 'expo-haptics';
import { Animated, Easing } from 'react-native';

const PIN_LENGTH = 4;
const MAX_ATTEMPTS = 3;

export type BiometricType = 'fingerprint' | 'face' | 'none';

export interface SecureAuthOptions {
  /** Callback when authentication succeeds */
  onSuccess: () => void;
  /** Callback when authentication fails */
  onError: (error: string) => void;
  /** Custom message for biometric prompt */
  biometricPrompt?: string;
  /** Reason for authentication (shown to user) */
  reason?: string;
  /** Allow fallback to PIN if biometric fails */
  allowPinFallback?: boolean;
}

export type SecureAuthMode = 'biometric' | 'pin';

export interface SecureAuthState {
  mode: 'biometric' | 'pin';
  biometricType: 'fingerprint' | 'face' | 'none';
  biometricAvailable: boolean;
  pin: string;
  pinError: string | null;
  attempts: number;
  locked: boolean;
  lockoutTime: number;
  authenticating: boolean;
  success: boolean;
}

export function useSecureAuth(options: SecureAuthOptions) {
  const [mode, setMode] = useState<'biometric' | 'pin'>('biometric');
  const [biometricType, setBiometricType] = useState<'fingerprint' | 'face' | 'none'>('none');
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

  const { onSuccess, onError, biometricPrompt, reason, allowPinFallback = true } = options;

  // Check biometric availability
  const checkBiometric = useCallback(async () => {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    const supported = await LocalAuthentication.supportedAuthenticationTypesAsync();

    let type: 'fingerprint' | 'face' | 'none' = 'none';
    if (supported.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      setBiometricType('face');
    } else if (supported.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      setBiometricType('fingerprint');
    }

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

  const animatePulse = useCallback(() => {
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
  }, []);

  useEffect(() => {
    animatePulse();
    return () => { pulseAnim.stopAnimation(); };
  }, [animatePulse]);

  const authenticateBiometric = useCallback(async () => {
    if (authenticating || locked) return;
    setAuthenticating(true);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: biometricPrompt || 'Authenticate to continue',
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
  }, [biometricPrompt, authenticating, locked]);

  const onAuthSuccess = useCallback(async () => {
    // Haptic feedback for success
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    
    // Store auth timestamp for session management
    await SecureStore.setItemAsync('eatalyft_last_auth', Date.now().toString());
    
    // Clear any pin error
    setPinError(null);
    setPin('');
    setAttempts(0);
    
    // Call success callback
    options.onSuccess();
  }, [options]);

  const onAuthFailure = useCallback(() => {
    // Haptic feedback for error
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    
    const newAttempts = attempts + 1;
    setAttempts(newAttempts);

    if (newAttempts >= 3) {
      setLocked(true);
      const lockoutMs = 30000; // 30 seconds
      const lockoutEndTime = Date.now() + lockoutMs;
      setLockoutTime(lockoutMs);
      // Animate lockout
      // (lockoutAnim would be animated here)
    }

    setAuthenticating(false);
    // Fallback to PIN if biometric failed and PIN fallback is allowed
    if (allowPinFallback) {
      setMode('pin');
    }
  }, [attempts, allowPinFallback]);

  const handlePinInput = useCallback((digit: string) => {
    if (pin.length >= 4 || locked) return;
    const newPin = pin + digit;
    setPin(newPin);
    setPinError(null);

    if (newPin.length === 4) {
      verifyPin(newPin);
    }
  }, [pin, locked]);

  const verifyPin = async (enteredPin: string) => {
    if (locked) return;
    setAuthenticating(true);
    setPinError(null);

    const storedPin = await SecureStore.getItemAsync('eatalyft_pin');
    if (storedPin && storedPin === enteredPin) {
        // Success!
        setPin('');
        setPinError(null);
        // Call success handler
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        await SecureStore.setItemAsync('eatalyft_last_auth', Date.now().toString());
        setPin('');
        setAttempts(0);
        // Call the success callback
        setSuccess(true);
        setTimeout(() => {
          options.onSuccess();
        }, 600);
      } else {
        // Wrong PIN
        onAuthFailure();
        if (!locked) {
          setPinError('Incorrect PIN. Try again.');
          // Shake animation
          const shakeAnim = { current: new Animated.Value(0) };
          // Simple shake without complex animation for now
        }
      }
    };

  const handleBackspace = () => {
    if (pin.length > 0 && !locked) {
      setPin(pin.slice(0, -1));
      setPinError(null);
    }
  };

  const switchToPin = () => {
    setMode('pin');
    setPin('');
    setPinError(null);
  };

  const switchToBiometric = () => {
    if (biometricAvailable) {
      setMode('biometric');
      setPin('');
      setPinError(null);
      authenticateBiometric();
    }
  };

  // Lockout countdown
  useEffect(() => {
    if (!locked) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((Date.now() - (Date.now() - 30000)) / 1000));
      if (remaining <= 0) {
        setLocked(false);
        setAttempts(0);
        setLockoutTime(0);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [locked]);

  return {
    mode,
    setMode,
    biometricType,
    biometricAvailable,
    pin,
    pinError,
    attempts,
    locked,
    lockoutTime,
    authenticating,
    success,

    setPin,

    setPinError,
    handlePinInput,
    handleBackspace,
    verifyPin,
    switchToPin,
    switchToBiometric,
    authenticateBiometric,

    lockedTime: lockoutTime,
  };
}

export default useSecureAuth;