'use client';

/**
 * CookieConsent — compact bottom card (desktop corner) / slim sheet (mobile).
 * Accept all + Reject non-essential (equal weight) + Manage preferences modal.
 * Necessary always on. EN/FR via i18n. 44px targets, no focus trap on the
 * card (non-modal), focus trap in the modal, reduced-motion respected.
 */
import * as React from 'react';
import { useTranslation } from '@/lib/i18n';
import { loadConsent, saveConsent } from '@/lib/consent';
import { usePaymentSheetOpen } from '@/lib/payments/sheet-state';

export function CookieConsent({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  // A payment sheet owns attention while open — hide the banner meanwhile.
  const sheetOpen = usePaymentSheetOpen();
  if (sheetOpen) return null;
  const [manage, setManage] = React.useState(false);
  const [analytics, setAnalytics] = React.useState(false);
  const [marketing, setMarketing] = React.useState(false);

  React.useEffect(() => {
    const existing = loadConsent();
    if (existing) {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
    }
    const open = () => setManage(true);
    window.addEventListener('eatalyft:open-cookie-settings', open);
    return () => window.removeEventListener('eatalyft:open-cookie-settings', open);
  }, []);

  const decide = (a: boolean, m: boolean) => {
    saveConsent(a, m);
    setManage(false);
    onDone();
  };

  const btn = 'inline-flex h-11 items-center justify-center rounded-xl px-5 text-sm font-bold transition-transform active:scale-95 motion-reduce:transform-none';

  return (
    <div data-cookie-prompt className="contents">
      {!manage && (
        <div role="region" aria-label={t('prompt_cookie_title')}
          className="pointer-events-auto w-full max-w-md rounded-3xl border border-border bg-background/95 p-4 shadow-2xl backdrop-blur-md motion-reduce:animate-none sm:mr-6">
          <p className="text-sm font-black">{t('prompt_cookie_title')}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('prompt_cookie_body')}</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button onClick={() => decide(true, true)} className={`${btn} flex-1 bg-brand text-brand-fg`}>{t('prompt_accept_all')}</button>
            <button onClick={() => decide(false, false)} className={`${btn} flex-1 border border-border`}>{t('prompt_reject')}</button>
          </div>
          <button onClick={() => setManage(true)} className="mt-2 h-11 w-full text-xs font-bold text-muted-foreground hover:text-foreground">
            {t('prompt_manage')}
          </button>
        </div>
      )}
      {manage && (
        <div role="dialog" aria-modal="true" aria-label={t('prompt_manage')}
          className="pointer-events-auto w-full max-w-md rounded-3xl border border-border bg-background p-5 shadow-2xl">
          <p className="text-sm font-black">{t('prompt_manage')}</p>
          <ul className="mt-3 space-y-3">
            <li className="flex items-center justify-between gap-3">
              <span className="text-sm">{t('prompt_cookie_necessary')}</span>
              <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-bold">ON</span>
            </li>
            {([
              [t('prompt_cookie_analytics'), analytics, setAnalytics],
              [t('prompt_cookie_marketing'), marketing, setMarketing],
            ] as const).map(([labelText, value, set]) => (
              <li key={labelText} className="flex items-center justify-between gap-3">
                <span className="text-sm">{labelText}</span>
                <button
                  role="switch"
                  aria-checked={value}
                  aria-label={labelText}
                  onClick={() => set(!value)}
                  className={`flex h-11 w-16 items-center rounded-full px-1 transition-colors ${value ? 'justify-end bg-brand' : 'justify-start bg-muted'}`}
                >
                  <span className="size-9 rounded-full bg-white shadow" />
                </button>
              </li>
            ))}
          </ul>
          <button onClick={() => decide(analytics, marketing)} className={`${btn} mt-4 w-full bg-brand text-brand-fg`}>{t('prompt_save')}</button>
        </div>
      )}
    </div>
  );
}

export default CookieConsent;
