'use client';

import { apiClient } from '@/lib/api-client';
import { useState, useEffect, useCallback } from 'react';
import {
  isLockedOut,
  recordFailedAttempt,
  resetAttempts,
  formatRemainingTime,
} from '@/lib/auth-rate-limiter';
import { useRecaptchaV3 } from './use-recaptcha-v3';

interface UseAuthSecurityOptions {
  identifier: string;
  onLockout?: () => void;
}

export function useAuthSecurity({ identifier, onLockout }: UseAuthSecurityOptions) {
  const { executeRecaptcha, enabled: recaptchaEnabled, configLoaded } = useRecaptchaV3();
  const [lockoutInfo, setLockoutInfo] = useState<{ locked: boolean; remainingMs: number }>({ locked: false, remainingMs: 0 });
  const [countdown, setCountdown] = useState('');

  const refreshLockout = useCallback(() => {
    if (!identifier) return;
    const info = isLockedOut(identifier);
    setLockoutInfo(info);
    if (info.locked) setCountdown(formatRemainingTime(info.remainingMs));
  }, [identifier]);

  // Poll every second to update countdown
  useEffect(() => {
    refreshLockout();
    const interval = setInterval(() => {
      if (!identifier) return;
      const info = isLockedOut(identifier);
      setLockoutInfo(info);
      if (info.locked) {
        setCountdown(formatRemainingTime(info.remainingMs));
      } else {
        setCountdown('');
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [identifier, refreshLockout]);

  const verifyRecaptcha = useCallback(async (action: string): Promise<boolean> => {
    // If config hasn't loaded yet or reCAPTCHA is not enabled, always allow through
    if (!configLoaded || !recaptchaEnabled) return true;
    try {
      const token = await executeRecaptcha(action);
      // If token is null (script not ready or other issue), allow through
      if (!token) return true;
      const res = await apiClient('/api/auth/verify-recaptcha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, action }),
      });
      if (!res.ok) return true; // On HTTP error, don't block legitimate users
      const data = await res.json();
      return data.success === true || data.skipped === true;
    } catch {
      // On any network or parsing error, allow through
      return true;
    }
  }, [executeRecaptcha, recaptchaEnabled, configLoaded]);

  const handleLoginSuccess = useCallback((id: string) => {
    resetAttempts(id || identifier);
  }, [identifier]);

  const handleLoginFailure = useCallback((id: string): { locked: boolean; attemptsLeft: number } => {
    const result = recordFailedAttempt(id || identifier);
    refreshLockout();
    if (result.locked && onLockout) onLockout();
    return result;
  }, [identifier, refreshLockout, onLockout]);

  return {
    lockoutInfo,
    countdown,
    isLocked: lockoutInfo.locked,
    verifyRecaptcha,
    handleLoginSuccess,
    handleLoginFailure,
    refreshLockout,
  };
}
