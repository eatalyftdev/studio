'use client';

/**
 * Turnstile widget (Phase 3, client).
 * Loads Cloudflare's script on demand (no package). Renders nothing until
 * a site key is configured — parent hides the whole block when absent.
 */
import * as React from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: string | HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

export function TurnstileWidget({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const idRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const mount = () => {
      if (cancelled || !ref.current || !window.turnstile) return;
      try {
        idRef.current = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          callback: (token: string) => onToken(token),
          'expired-callback': () => onToken(''),
          'error-callback': () => onToken(''),
          theme: 'auto',
          size: 'flexible',
        });
      } catch {
        // widget unavailable — server decides
      }
    };
    if (window.turnstile) {
      mount();
      return () => {
        cancelled = true;
      };
    }
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = mount;
    document.head.appendChild(script);
    return () => {
      cancelled = true;
      if (idRef.current && window.turnstile) {
        try {
          window.turnstile.remove(idRef.current);
        } catch {
          // ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey]);

  return <div ref={ref} aria-label="Spam check" />;
}

export default TurnstileWidget;
