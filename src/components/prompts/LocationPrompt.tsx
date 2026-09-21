'use client';

/**
 * LocationPrompt — feature-need pre-prompt (Phase 5).
 * Fired only when a feature asks (currency/city detection dispatches
 * `eatalyft:need-location`). Accept → one-shot geolocation → result handed
 * to the requester via `eatalyft:location-result`. Never on page load.
 */
import * as React from 'react';
import { useTranslation } from '@/lib/i18n';

export function LocationPrompt({ onDone }: { onDone: (granted: boolean) => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = React.useState(false);

  const accept = () => {
    setBusy(true);
    try {
      if (!('geolocation' in navigator)) {
        onDone(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          try {
            window.dispatchEvent(
              new CustomEvent('eatalyft:location-result', {
                detail: { lat: pos.coords.latitude, lng: pos.coords.longitude },
              }),
            );
          } catch { /* noop */ }
          onDone(true);
        },
        () => onDone(false),
        { timeout: 10000, maximumAge: 300000 },
      );
    } catch {
      onDone(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-label={t('prompt_location_title')} className="pointer-events-auto w-full max-w-md rounded-3xl border border-border bg-background/95 p-5 shadow-2xl backdrop-blur-md">
      <p className="text-sm font-black">📍 {t('prompt_location_title')}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('prompt_location_body')}</p>
      <div className="mt-3 flex gap-2">
        <button onClick={accept} disabled={busy} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg disabled:opacity-50">
          {busy ? '…' : t('prompt_allow')}
        </button>
        <button onClick={() => onDone(false)} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border px-5 text-sm font-bold">
          {t('prompt_not_now')}
        </button>
      </div>
    </div>
  );
}

export default LocationPrompt;
