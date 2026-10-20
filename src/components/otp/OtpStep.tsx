'use client';

/**
 * Step 2 — 6-box OTP entry (Phase 4).
 * Auto-advance, backspace rewind, full-code paste, cooldown countdown,
 * attempts-left hint, blocked state with live remaining time.
 */
import * as React from 'react';
import { useTranslation } from '@/lib/i18n';
import { MotionButton } from '@/components/ui/motion-button';
import { fmtCountdown, deviceId } from '@/components/otp/PhoneStep';

const LEN = 6;

export function OtpStep({
  phone,
  country,
  masked,
  cooldownSec,
  onVerified,
  onBlocked,
}: {
  phone: string;
  country: string;
  masked: string;
  cooldownSec: number;
  onVerified: (signupToken: string, loginHint: boolean) => void;
  onBlocked: (retryAfterSec: number) => void;
}) {
  const { t } = useTranslation();
  const [digits, setDigits] = React.useState<string[]>(Array(LEN).fill(''));
  const [working, setWorking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [cooldown, setCooldown] = React.useState(cooldownSec);
  const [attemptsLeft, setAttemptsLeft] = React.useState<number | null>(null);
  const refs = React.useRef<Array<HTMLInputElement | null>>([]);

  React.useEffect(() => {
    setCooldown(cooldownSec);
  }, [cooldownSec]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  React.useEffect(() => {
    refs.current[0]?.focus();
  }, []);

  const setAt = (i: number, v: string) => {
    setDigits((d) => {
      const next = [...d];
      next[i] = v;
      return next;
    });
  };

  const handleChange = (i: number, v: string) => {
    const clean = v.replace(/\D/g, '');
    if (clean.length > 1) {
      // Paste: spread across boxes.
      const next = [...digits];
      for (let k = 0; k < LEN - i && k < clean.length; k++) next[i + k] = clean[k] ?? '';
      setDigits(next);
      refs.current[Math.min(i + clean.length, LEN - 1)]?.focus();
      const full = next.join('');
      if (full.length === LEN) void submit(full);
      return;
    }
    setAt(i, clean);
    if (clean && i < LEN - 1) refs.current[i + 1]?.focus();
    const full = [...digits.slice(0, i), clean, ...digits.slice(i + 1)].join('');
    if (full.length === LEN) void submit(full);
  };

  const handleKey = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
  };

  const submit = async (explicit?: string) => {
    const code = explicit ?? digits.join('');
    if (code.length !== LEN || working) return;
    setWorking(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/signup/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, country, code, deviceId: deviceId() }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (j.error === 'BLOCKED' && typeof j.retryAfterSec === 'number') {
          onBlocked(j.retryAfterSec);
          return;
        }
        const m = /(\d+) left/.exec(j.message ?? '');
        if (m) setAttemptsLeft(Number(m[1]));
        if (j.error === 'WRONG_CODE') {
          setDigits(Array(LEN).fill(''));
          refs.current[0]?.focus();
        }
        throw new Error(j.message || j.error || t('otp_wrong'));
      }
      onVerified(j.signupToken, !!j.loginHint);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };

  const resend = async () => {
    setError(null);
    try {
      const res = await fetch('/api/auth/signup/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, country, deviceId: deviceId() }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (j.error === 'BLOCKED' && typeof j.retryAfterSec === 'number') {
          onBlocked(j.retryAfterSec);
          return;
        }
        if (j.error === 'COOLDOWN' && typeof j.retryAfterSec === 'number') {
          setCooldown(j.retryAfterSec);
          return;
        }
        throw new Error(j.message || j.error || t('otp_send_failed'));
      }
      setCooldown(j.retryAfterSec ?? 60);
      setDigits(Array(LEN).fill(''));
      refs.current[0]?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t('otp_sent_to')} <span className="font-bold text-foreground">{masked}</span>
      </p>
      <div className="flex justify-between gap-2" role="group" aria-label={t('otp_code')}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={d}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKey(i, e)}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={i === 0 ? LEN : 1}
            aria-label={`${t('otp_code')} ${i + 1}/6`}
            className="h-14 w-full min-w-0 rounded-xl border border-border bg-background text-center text-xl font-semibold tracking-widest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          />
        ))}
      </div>
      {attemptsLeft !== null && (
        <p className="text-xs font-semibold text-warning">{t('otp_attempts_left', { count: attemptsLeft })}</p>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      <MotionButton variant="primary" loading={working} onClick={() => submit()} className="h-12 w-full text-base">
        {t('otp_verify')}
      </MotionButton>
      <button
        type="button"
        onClick={resend}
        disabled={cooldown > 0}
        className="h-11 w-full rounded-xl text-sm font-bold text-brand disabled:text-muted-foreground"
      >
        {cooldown > 0 ? `${t('otp_resend_in')} ${fmtCountdown(cooldown)}` : t('otp_resend')}
      </button>
    </div>
  );
}

export default OtpStep;
