'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n';
import { PAYMENT_ERROR_MESSAGES, type PaymentErrorReason } from '@/lib/payment';

export type PaymentMethod = 'MTN' | 'ORANGE' | 'CARD';

type SheetStep = 'method' | 'confirm' | 'processing' | 'success' | 'failed';

interface PaymentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Amount in XAF minor units (integer). */
  amount: number;
  paymentRequestId: string;
  defaultMethod?: PaymentMethod;
  onSuccess?: (trxID: string) => void;
}

const METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'MTN', label: 'MTN Mobile Money' },
  { value: 'ORANGE', label: 'Orange Money' },
  { value: 'CARD', label: 'Card' },
];

function formatXaf(minor: number): string {
  return `${Math.round(minor).toLocaleString('en-US')} XAF`;
}

/** Map server error codes to display reasons (never show raw codes). */
function reasonFor(code: string | undefined): PaymentErrorReason {
  switch (code) {
    case 'INVALID_PHONE': return 'INVALID_PHONE';
    case 'INSUFFICIENT_FUNDS': return 'INSUFFICIENT_FUNDS';
    case 'USER_CANCELLED': return 'USER_CANCELLED';
    case 'TIMEOUT': return 'TIMEOUT';
    case 'NETWORK_ERROR': return 'NETWORK_ERROR';
    case 'GATEWAY_BLOCKED': return 'GATEWAY_BLOCKED';
    case 'DUPLICATE_PAYMENT': return 'DUPLICATE_PAYMENT';
    case 'AUTH_ERROR': return 'AUTH_ERROR';
    case 'CONFIGURATION_ERROR':
    case 'INIT_FAILED':
    case 'NO_PROVIDER': return 'CONFIGURATION_ERROR';
    default: return 'UNKNOWN';
  }
}

export function PaymentSheet({
  open,
  onOpenChange,
  amount,
  paymentRequestId,
  defaultMethod = 'MTN',
  onSuccess,
}: PaymentSheetProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<SheetStep>('method');
  const [method, setMethod] = useState<PaymentMethod>(defaultMethod);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [trxID, setTrxID] = useState<string | null>(null);
  const [gatewayRef, setGatewayRef] = useState<string | null>(null);
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ reason: PaymentErrorReason; reference?: string } | null>(null);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollCount = useRef(0);

  const fee = Math.ceil(amount * 0.02);
  const total = amount + fee;
  const needsPhone = method !== 'CARD';

  const reset = useCallback(() => {
    setStep('method');
    setMethod(defaultMethod);
    setPhone('');
    setPhoneError(false);
    setConfirmingClose(false);
    setTrxID(null);
    setGatewayRef(null);
    setAuthUrl(null);
    setFailure(null);
    pollCount.current = 0;
    if (pollTimer.current) clearTimeout(pollTimer.current);
  }, [defaultMethod]);

  useEffect(() => {
    if (open) reset();
    return () => {
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, [open, reset]);

  const stopPolling = () => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
    pollTimer.current = null;
  };

  const pollStatus = useCallback(async (ref: string) => {
    try {
      const res = await fetch(`/api/transactions/${encodeURIComponent(ref)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = await res.json();
      const status = String(data.status || '').toLowerCase();
      if (status === 'success' || status === 'completed') {
        stopPolling();
        setStep('success');
        onSuccess?.(ref);
        return;
      }
      if (status === 'failed') {
        stopPolling();
        setFailure({ reason: reasonFor(data.errorCode || data.error), reference: ref });
        setStep('failed');
        return;
      }
    } catch {
      // Transient poll failure — keep waiting until the deadline below.
    }
    pollCount.current += 1;
    if (pollCount.current >= 36) {
      stopPolling();
      setFailure({ reason: 'TIMEOUT', reference: ref });
      setStep('failed');
      return;
    }
    pollTimer.current = setTimeout(() => pollStatus(ref), 2500);
  }, [onSuccess]);

  const submit = useCallback(async () => {
    const digits = phone.replace(/\D/g, '');
    if (needsPhone && digits.length < 9) {
      setPhoneError(true);
      return;
    }
    setStep('processing');
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentRequestId,
          phoneNumber: needsPhone ? digits : undefined,
          service: method,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setFailure({ reason: reasonFor(data?.error), reference: data?.trxID ?? data?.referenceId });
        setStep('failed');
        return;
      }
      const ref = String(data.trxID || data.reference);
      setTrxID(ref);
      setGatewayRef(data.gatewayRef ?? null);
      setAuthUrl(data.authorizationUrl ?? null);
      pollCount.current = 0;
      pollTimer.current = setTimeout(() => pollStatus(ref), 2500);
    } catch {
      setFailure({ reason: 'NETWORK_ERROR' });
      setStep('failed');
    }
  }, [method, needsPhone, paymentRequestId, phone, pollStatus]);

  const handleOpenChange = (next: boolean) => {
    if (!next && step === 'processing' && !confirmingClose) {
      setConfirmingClose(true);
      return;
    }
    if (!next) stopPolling();
    onOpenChange(next);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        className="inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-3xl border-t p-6 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-md md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl md:border"
      >
        <SheetHeader className="text-left">
          <SheetTitle>{t('pay_sheet_title')}</SheetTitle>
          <SheetDescription>
            {formatXaf(amount)} · {t('pay_sheet_fee')}: {formatXaf(fee)} · {t('pay_sheet_total')}: {formatXaf(total)}
          </SheetDescription>
        </SheetHeader>

        {step === 'method' && (
          <div className="mt-6 space-y-4">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">{t('pay_sheet_method')}</p>
            <div className="grid gap-2" role="radiogroup" aria-label={t('pay_sheet_method')}>
              {METHODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={method === m.value}
                  onClick={() => setMethod(m.value)}
                  className={`rounded-2xl border p-4 text-left font-semibold transition-colors ${
                    method === m.value ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {needsPhone && (
              <div className="space-y-1">
                <label htmlFor="paysheet-phone" className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                  {t('pay_sheet_phone')}
                </label>
                <input
                  id="paysheet-phone"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setPhoneError(false);
                  }}
                  placeholder="+237 …"
                  aria-invalid={phoneError}
                  className="h-12 w-full rounded-2xl border border-border bg-background px-4 text-base"
                />
                <p className="text-xs text-muted-foreground">{phoneError ? t('pay_sheet_invalid_phone') : t('pay_sheet_phone_hint')}</p>
              </div>
            )}
            <Button type="button" className="h-12 w-full" onClick={() => setStep('confirm')}>
              {t('pay_sheet_continue')}
            </Button>
          </div>
        )}

        {step === 'confirm' && (
          <div className="mt-6 space-y-4">
            <dl className="space-y-2 rounded-2xl border border-border p-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">{t('pay_sheet_amount')}</dt><dd className="font-bold">{formatXaf(amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">{t('pay_sheet_fee')}</dt><dd className="font-bold">{formatXaf(fee)}</dd></div>
              <div className="flex justify-between border-t border-border pt-2"><dt className="font-black">{t('pay_sheet_total')}</dt><dd className="font-black text-primary">{formatXaf(total)}</dd></div>
            </dl>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => setStep('method')}>
                {t('pay_sheet_back')}
              </Button>
              <Button type="button" className="h-12 flex-[2]" onClick={submit}>
                {t('pay_sheet_confirm')}
              </Button>
            </div>
          </div>
        )}

        {step === 'processing' && (
          <div className="mt-6 space-y-4 text-center">
            <Loader2 className="mx-auto size-10 animate-spin text-primary" aria-hidden />
            <p className="font-bold">{t('pay_sheet_processing')}</p>
            <p className="text-sm text-muted-foreground">{t('pay_sheet_processing_hint')}</p>
            {authUrl && (
              <Button type="button" className="h-12 w-full" onClick={() => window.open(authUrl, '_blank', 'noopener')}>
                {t('pay_sheet_open_checkout')}
              </Button>
            )}
            {trxID && (
              <p className="text-xs text-muted-foreground">{t('pay_sheet_reference')}: {trxID}</p>
            )}
            {confirmingClose ? (
              <div className="space-y-2 rounded-2xl border border-destructive/40 p-4">
                <p className="text-sm">{t('pay_sheet_cancel_confirm')}</p>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => setConfirmingClose(false)}>
                    {t('pay_sheet_back')}
                  </Button>
                  <Button type="button" variant="destructive" className="h-11 flex-1" onClick={() => { stopPolling(); onOpenChange(false); }}>
                    {t('pay_sheet_close')}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {step === 'success' && (
          <div className="mt-6 space-y-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-emerald-600" aria-hidden />
            <p className="text-lg font-black">{t('pay_sheet_success')}</p>
            {trxID && <p className="text-xs text-muted-foreground">{t('pay_sheet_reference')}: {trxID}{gatewayRef ? ` · ${gatewayRef}` : ''}</p>}
            <Button type="button" className="h-12 w-full" onClick={() => onOpenChange(false)}>
              {t('pay_sheet_done')}
            </Button>
          </div>
        )}

        {step === 'failed' && (
          <div className="mt-6 space-y-4 text-center">
            <XCircle className="mx-auto size-12 text-destructive" aria-hidden />
            <p className="text-lg font-black">{t('pay_sheet_failed')}</p>
            {failure && <p className="text-sm text-muted-foreground">{PAYMENT_ERROR_MESSAGES[failure.reason]}</p>}
            {failure?.reference && <p className="text-xs text-muted-foreground">{t('pay_sheet_reference')}: {failure.reference}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => onOpenChange(false)}>
                {t('pay_sheet_close')}
              </Button>
              <Button type="button" className="h-12 flex-[2]" onClick={() => { setFailure(null); setStep('method'); }}>
                {t('pay_sheet_try_again')}
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
