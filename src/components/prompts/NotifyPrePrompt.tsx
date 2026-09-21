'use client';

/**
 * NotifyPrePrompt — contextual pre-prompt (Phase 5).
 * Shown only at meaningful moments (first order, alerts opt-in) via the
 * PromptManager queue. Accept → requests the NATIVE permission, then
 * registers Web Push (already-granted path in push-web.ts).
 * Never fires on page load — the manager guarantees context.
 */
import * as React from 'react';
import { useTranslation } from '@/lib/i18n';

export function NotifyPrePrompt({ context, onDone }: { context?: string; onDone: (granted: boolean) => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = React.useState(false);

  const accept = async () => {
    setBusy(true);
    try {
      if (!('Notification' in window)) {
        onDone(false);
        return;
      }
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        const m = await import('@/lib/push-web');
        await m.ensureWebpushSubscription().catch(() => null);
        // Also refresh the FCM token path for foreground handling.
        onDone(true);
      } else {
        onDone(false);
      }
    } catch {
      onDone(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-label={t('prompt_notify_title')} className="pointer-events-auto w-full max-w-md rounded-3xl border border-border bg-background/95 p-5 shadow-2xl backdrop-blur-md">
      <p className="text-sm font-black">🔔 {t('prompt_notify_title')}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('prompt_notify_body')}</p>
      {context && <p className="mt-1 text-[11px] text-muted-foreground">{context}</p>}
      <div className="mt-3 flex gap-2">
        <button onClick={accept} disabled={busy} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-brand px-5 text-sm font-bold text-brand-fg disabled:opacity-50">
          {busy ? '…' : t('prompt_enable')}
        </button>
        <button onClick={() => onDone(false)} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border px-5 text-sm font-bold">
          {t('prompt_not_now')}
        </button>
      </div>
    </div>
  );
}

export default NotifyPrePrompt;
