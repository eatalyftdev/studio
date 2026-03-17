'use client';

import { useEffect, useState, useCallback } from 'react';
import { useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { doc } from 'firebase/firestore';

declare global {
  interface Window {
    grecaptcha: {
      ready: (cb: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
    __recaptcha_loaded: boolean;
  }
}

interface SecurityConfig {
  recaptchaSiteKey?: string;
  recaptchaEnabled?: boolean;
}

export function useRecaptchaV3() {
  const [ready, setReady] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const firestore = useFirestore();

  const securityRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/security', 'config');
  }, [firestore]);

  const { data: securityConfig, isLoading: isConfigLoading } = useDoc<SecurityConfig>(securityRef as any);

  const siteKey = securityConfig?.recaptchaSiteKey || '';
  // Only enable when BOTH recaptchaEnabled is explicitly true AND a siteKey is provided
  const enabled = securityConfig?.recaptchaEnabled === true && !!siteKey;

  useEffect(() => {
    if (!isConfigLoading) setConfigLoaded(true);
  }, [isConfigLoading]);

  useEffect(() => {
    if (!siteKey || !enabled) return;

    const loadScript = () => {
      if (window.__recaptcha_loaded) {
        setReady(true);
        return;
      }
      const existingScript = document.getElementById('recaptcha-script');
      if (existingScript) {
        existingScript.addEventListener('load', () => {
          window.grecaptcha.ready(() => {
            window.__recaptcha_loaded = true;
            setReady(true);
          });
        });
        return;
      }
      const script = document.createElement('script');
      script.id = 'recaptcha-script';
      script.src = `https://www.google.com/recaptcha/api.js?render=${siteKey}`;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        window.grecaptcha.ready(() => {
          window.__recaptcha_loaded = true;
          setReady(true);
        });
      };
      document.head.appendChild(script);
    };

    if (typeof window !== 'undefined') loadScript();
  }, [siteKey, enabled]);

  const executeRecaptcha = useCallback(async (action: string): Promise<string | null> => {
    if (!enabled || !siteKey) return null;
    if (!ready || typeof window === 'undefined' || !window.grecaptcha) return null;
    try {
      const token = await window.grecaptcha.execute(siteKey, { action });
      return token;
    } catch {
      return null;
    }
  }, [ready, siteKey, enabled]);

  return {
    executeRecaptcha,
    ready,
    enabled,
    configLoaded,
  };
}
