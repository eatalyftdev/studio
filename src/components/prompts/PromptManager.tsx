'use client';

/**
 * PromptManager — ONE overlay queue for the whole PWA (Phase 5).
 *
 * Order: cookie (first visit) → install (engaged: 2nd visit or post-signup/
 * first success) → notify pre-prompt (contextual moments only) → location
 * (feature-need). Exactly one shows at a time; never over critical UI
 * (checkout, OTP, KYC, dirty forms, open keyboard); reserved bottom space so
 * the bottom nav, sticky CTAs, chat button, and cookie banner never overlap
 * (z-index scale in globals.css: --z-prompt).
 *
 * Engagement + contextual triggers integrate via window events:
 *   eatalyft:engaged            → mark engaged (call after signup/first success)
 *   eatalyft:notify-moment      → detail: context string (after first order, alerts opt-in)
 *   eatalyft:need-location      → location prompt queued
 * Mount once in the root layout.
 */
import * as React from 'react';
import { usePathname } from 'next/navigation';
import { loadConsent, migrateLegacyConsent } from '@/lib/consent';
import {
  loadPromptMemory, markDismissed, markDone, pickPrompt, savePromptMemory,
  type PromptKind,
} from '@/lib/prompts/manager';
import { CookieConsent } from './CookieConsent';
import { InstallPrompt } from './InstallPrompt';
import { NotifyPrePrompt } from './NotifyPrePrompt';
import { LocationPrompt } from './LocationPrompt';

interface DeferredEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

const ENGAGED_KEY = 'eatalyft_engaged';
const VISITS_KEY = 'eatalyft_visits';

function isEngaged(): boolean {
  try {
    if (localStorage.getItem(ENGAGED_KEY) === '1') return true;
    const visits = Number(localStorage.getItem(VISITS_KEY) ?? 0) + 1;
    localStorage.setItem(VISITS_KEY, String(visits));
    return visits >= 2;
  } catch {
    return false;
  }
}

export function markEngaged(): void {
  try {
    localStorage.setItem(ENGAGED_KEY, '1');
    window.dispatchEvent(new Event('eatalyft:engaged'));
  } catch { /* noop */ }
}

function notificationPermission(): string {
  try {
    return 'Notification' in window ? Notification.permission : 'denied';
  } catch {
    return 'denied';
  }
}

export function PromptManager() {
  const pathname = usePathname();
  const [current, setCurrent] = React.useState<PromptKind | null>(null);
  const [deferred, setDeferred] = React.useState<DeferredEvent | null>(null);
  const [notifyContext, setNotifyContext] = React.useState<string | undefined>(undefined);
  const [notifyArmed, setNotifyArmed] = React.useState(false);
  const [locationArmed, setLocationArmed] = React.useState(false);
  const [, setTick] = React.useState(0);

  // Capture install prompt + external triggers.
  React.useEffect(() => {
    migrateLegacyConsent(); // retired banner choices carry over — never re-ask
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as DeferredEvent);
    };
    const onEngaged = () => setTick((n) => n + 1);
    const onNotifyMoment = (e: Event) => {
      setNotifyContext((e as CustomEvent<string>).detail);
      setNotifyArmed(true);
    };
    const onNeedLocation = () => setLocationArmed(true);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('eatalyft:engaged', onEngaged);
    window.addEventListener('eatalyft:notify-moment', onNotifyMoment as EventListener);
    window.addEventListener('eatalyft:need-location', onNeedLocation);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('eatalyft:engaged', onEngaged);
      window.removeEventListener('eatalyft:notify-moment', onNotifyMoment as EventListener);
      window.removeEventListener('eatalyft:need-location', onNeedLocation);
    };
  }, []);

  // Decide what shows (re-evaluated on route/trigger change).
  React.useEffect(() => {
    if (current) return; // one at a time — finish it first
    const memory = loadPromptMemory();
    const engaged = isEngaged();
    let installEligible = false;
    try {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as { standalone?: boolean }).standalone === true;
      installEligible = engaged && !standalone && (deferred !== null || /iphone|ipad|ipod/i.test(window.navigator.userAgent));
    } catch { /* noop */ }
    const pick = pickPrompt(
      {
        cookie: loadConsent() === null,
        install: installEligible,
        notify: notifyArmed && notificationPermission() === 'default',
        location: locationArmed && 'geolocation' in navigator,
      },
      memory,
      pathname ?? '/',
    );
    setCurrent(pick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, deferred, notifyArmed, locationArmed, current]);

  const finish = (kind: PromptKind, done: boolean) => {
    const memory = done ? markDone(loadPromptMemory(), kind) : markDismissed(loadPromptMemory(), kind);
    savePromptMemory(memory);
    if (kind === 'notify') {
      setNotifyArmed(false);
      setNotifyContext(undefined);
    }
    if (kind === 'location') setLocationArmed(false);
    setCurrent(null);
  };

  if (!current) return null;

  return (
    <div className="prompt-layer" aria-live="polite">
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-prompt)] flex justify-center px-4 pb-[calc(max(1rem,env(safe-area-inset-bottom))+4.5rem)] sm:justify-end sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {current === 'cookie' && <CookieConsent onDone={() => finish('cookie', true)} />}
        {current === 'install' && (
          <InstallPrompt deferred={deferred as never} onDone={(installed) => finish('install', installed)} />
        )}
        {current === 'notify' && <NotifyPrePrompt context={notifyContext} onDone={(granted) => finish('notify', granted)} />}
        {current === 'location' && <LocationPrompt onDone={(granted) => finish('location', granted)} />}
      </div>
    </div>
  );
}

export default PromptManager;
