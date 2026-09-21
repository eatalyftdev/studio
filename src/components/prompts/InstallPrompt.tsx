'use client';

/**
 * InstallPrompt — Android/desktop branded card via captured beforeinstallprompt;
 * iOS Safari guided "Add to Home Screen" sheet (no install event exists).
 * Hidden in standalone mode. Explains iOS notification requirement.
 */
import * as React from 'react';
import { useTranslation } from '@/lib/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export function isStandalone(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

export function isIOS(): boolean {
  try {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent) || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  } catch {
    return false;
  }
}

export function InstallPrompt({ deferred, onDone }: { deferred: BeforeInstallPromptEvent | null; onDone: (installed: boolean) => void }) {
  const { t } = useTranslation();
  const [standalone, setStandalone] = React.useState(false);

  React.useEffect(() => {
    if (isStandalone()) {
      setStandalone(true);
      onDone(true);
    }
  }, [onDone]);

  if (standalone) return null;

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      onDone(choice.outcome === 'accepted');
    } catch {
      onDone(false);
    }
  };

  // iOS: no install event — guided sheet.
  if (isIOS() && !deferred) {
    return (
      <div role="dialog" aria-label={t('prompt_ios_title')} className="pointer-events-auto w-full max-w-md rounded-t-3xl border border-border bg-background p-5 shadow-2xl sm:rounded-3xl">
        <p className="text-sm font-black">📲 {t('prompt_ios_title')}</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-muted-foreground">
          <li>{t('prompt_ios_body')}</li>
        </ol>
        <p className="mt-2 text-xs text-muted-foreground">{t('prompt_install_body')}</p>
        <button onClick={() => onDone(false)} className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg">
          {t('prompt_not_now')}
        </button>
      </div>
    );
  }

  return (
    <div role="dialog" aria-label={t('prompt_install_title')} className="pointer-events-auto w-full max-w-md rounded-3xl border border-border bg-background/95 p-5 shadow-2xl backdrop-blur-md">
      <p className="text-sm font-black">📲 {t('prompt_install_title')}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('prompt_install_body')}</p>
      <div className="mt-3 flex gap-2">
        <button onClick={install} disabled={!deferred} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg disabled:opacity-50">
          {t('prompt_install_cta')}
        </button>
        <button onClick={() => onDone(false)} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border px-5 text-sm font-bold">
          {t('prompt_not_now')}
        </button>
      </div>
    </div>
  );
}

export default InstallPrompt;
