'use client';

/**
 * Step 1 — phone entry (Phase 4).
 * Country auto-detected (geo), dial code + national number, Turnstile when
 * configured, device id for abuse signals. Server validates everything.
 */
import * as React from 'react';
import { useTranslation } from '@/lib/i18n';
import { MotionButton } from '@/components/ui/motion-button';
import { TurnstileWidget } from '@/components/otp/TurnstileWidget';
import { DIAL_CODES } from '@/components/otp/dial-codes';

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? '';

function deviceId(): string {
  try {
    let id = localStorage.getItem('eatalyft_device');
    if (!id) {
      id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('eatalyft_device', id);
    }
    return id;
  } catch {
    return '';
  }
}

export function PhoneStep({ onSent }: { onSent: (args: { phone: string; country: string; masked: string; retryAfterSec: number }) => void }) {
  const { t } = useTranslation();
  const [cc, setCc] = React.useState('CM');
  const [national, setNational] = React.useState('');
  const [turnstile, setTurnstile] = React.useState('');
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    fetch('/api/fx/detect', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.country && DIAL_CODES.some((d) => d.cc === j.country)) setCc(j.country);
      })
      .catch(() => {});
  }, []);

  const dial = DIAL_CODES.find((d) => d.cc === cc)?.dial ?? '';

  const submit = async () => {
    const digits = national.replace(/\D/g, '');
    if (digits.length < 7) {
      setError(t('otp_invalid_phone'));
      return;
    }
    setWorking(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/signup/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: `+${dial}${digits}`,
          country: cc,
          deviceId: deviceId(),
          ...(turnstile ? { turnstileToken: turnstile } : {}),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (j.error === 'BLOCKED' && typeof j.retryAfterSec === 'number') {
          throw new Error(`${t('otp_blocked')} ${fmtCountdown(j.retryAfterSec)}`);
        }
        throw new Error(j.message || j.error || t('otp_send_failed'));
      }
      onSent({ phone: `+${dial}${digits}`, country: cc, masked: j.masked, retryAfterSec: j.retryAfterSec ?? 60 });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[110px_1fr] gap-2">
        <label className="grid gap-1 text-sm">
          <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_country')}</span>
          <select value={cc} onChange={(e) => setCc(e.target.value)} aria-label={t('otp_country')}
            className="h-12 rounded-2xl border border-border bg-background px-2 text-sm">
            {DIAL_CODES.map((d) => (
              <option key={`${d.cc}-${d.dial}`} value={d.cc}>{d.cc} +{d.dial}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_phone')}</span>
          <input
            value={national}
            onChange={(e) => setNational(e.target.value.replace(/[^\d\s]/g, ''))}
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="6XX XX XX XX"
            aria-label={t('otp_phone')}
            className="h-12 rounded-2xl border border-border bg-background px-4 text-base tracking-wider"
          />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">+{dial} {national || '•••'}</p>
      {TURNSTILE_SITE_KEY && <TurnstileWidget siteKey={TURNSTILE_SITE_KEY} onToken={setTurnstile} />}
      {error && <p role="alert" className="text-sm font-semibold text-error">{error}</p>}
      <MotionButton variant="primary" arrow loading={working} onClick={submit} className="h-12 w-full text-base">
        {t('otp_send_code')}
      </MotionButton>
    </div>
  );
}

export function fmtCountdown(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export { deviceId };
