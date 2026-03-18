'use client';

import { useEffect, useState, useCallback } from 'react';

declare global {
  interface Window {
    grecaptcha: {
      ready: (cb: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
    __recaptcha_loaded: boolean;
  }
}

// Site key comes from the env var (set via Replit secrets).
// Falls back to empty string if not configured.
const SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || '';

export function useRecaptchaV3() {
  const [ready, setReady] = useState(false);

  const enabled = !!SITE_KEY;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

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
    script.src = `https://www.google.com/recaptcha/api.js?render=${SITE_KEY}`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      window.grecaptcha.ready(() => {
        window.__recaptcha_loaded = true;
        setReady(true);
      });
    };
    document.head.appendChild(script);
  }, [enabled]);

  const executeRecaptcha = useCallback(async (action: string): Promise<string | null> => {
    if (!enabled || !SITE_KEY) return null;
    if (!ready || typeof window === 'undefined' || !window.grecaptcha) return null;
    try {
      const token = await window.grecaptcha.execute(SITE_KEY, { action });
      return token;
    } catch {
      return null;
    }
  }, [ready, enabled]);

  return {
    executeRecaptcha,
    ready,
    enabled,
    configLoaded: true,
  };
}
