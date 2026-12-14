'use client';

/**
 * PaymentSheet — rebuild to spec (ITEM 3).
 *
 * Steps: review → method → details → processing → success | failed | pending.
 * - Centered dialog at ≥768px (max 90dvh, internal scroll); bottom sheet
 *   below with swipe-down to close (confirm while processing).
 * - Methods: WALLET (disabled + Top up action when balance too low),
 *   MTN MoMo, Orange Money, CARD (hosted checkout only — card data never
 *   touches our servers).
 * - Details: Cameroon phone (+237), operator auto-detect + manual override,
 *   inputmode/autocomplete set.
 * - Fee/total ALWAYS come from the server quote endpoint or the poll
 *   response — the 2% rule lives in src/lib/payments/fees.ts, never here.
 * - visualViewport keeps inputs + CTA above the keyboard. Pending/timeout
 *   after ~90s ("we'll notify you"), resumable by payment id after refresh
 *   via localStorage. Floating prompts hide while open (sheet-state store);
 *   poll timers + keyboard offset release on every exit path.
 * - No underline or tap highlight on buttons/cards; :focus-visible ring kept.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Loader2, Wallet as WalletIcon, XCircle } from 'lucide-react';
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
import { detectMomoOperator } from '@/lib/phone-operators';
import { PENDING_PAYMENT_KEY, setPaymentSheetOpen } from '@/lib/payments/sheet-state';
import { useSheetLock } from '@/lib/sheet-lock';

export type PaymentMethod = 'WALLET' | 'MTN' | 'ORANGE' | 'CARD';

type SheetStep = 'review' | 'method' | 'details' | 'processing' | 'pending' | 'success' | 'failed';

interface PaymentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Amount in XAF minor units (integer). Display only — server quotes the fee. */
  amount: number;
  paymentRequestId: string;
  /** Wallet balance in XAF minor units. Enables the WALLET method when set. */
  walletBalance?: number;
  /** Base attempt number (default 1). Retries bump it internally. */
  attemptNumber?: number;
  onSuccess?: (trxID: string) => void;
  /** Fired from the insufficient-wallet state. */
  onTopUpWallet?: () => void;
}

interface ServerQuote {
  amount: number;
  fee: number;
  total: number;
  currency: string;
}

interface StoredPending {
  ref: string;
  paymentRequestId: string;
  ts: number;
}

const PENDING_KEY = PENDING_PAYMENT_KEY;
const POLL_INTERVAL_MS = 2500;
const MAX_POLLS = 36; // ~90s → pending/timeout state, never "failed"
const SWIPE_CLOSE_PX = 110;

// Card UI remains disabled until a server-side card acquirer and verified
// hosted-checkout callback are configured. Never expose a nonfunctional method.
const CARD_PAYMENTS_ENABLED = false;

const METHODS: Array<{ value: PaymentMethod; label: string; sub: string }> = [
  { value: 'WALLET', label: 'EataPay Wallet', sub: 'instant' },
  { value: 'MTN', label: 'MTN Mobile Money', sub: 'momo' },
  { value: 'ORANGE', label: 'Orange Money', sub: 'om' },
  ...(CARD_PAYMENTS_ENABLED ? [{ value: 'CARD' as const, label: 'Card', sub: 'hosted' }] : []),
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

function normalizeCmPhone(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('237') && d.length > 9) d = d.slice(3);
  if (d.startsWith('0') && d.length > 9) d = d.slice(1);
  return d;
}

function detectOperator(digits: string): 'MTN' | 'ORANGE' | null {
  // Table-driven Cameroon ranges (src/lib/phone-operators.ts) — the
  // provider response stays the final authority, never this hint.
  return detectMomoOperator(digits);
}

function readStoredPending(): StoredPending | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as StoredPending;
    if (!p?.ref || !p?.paymentRequestId) return null;
    // Stale guard: a pending older than 24h is not resumed automatically.
    if (Date.now() - (p.ts || 0) > 24 * 3600 * 1000) return null;
    return p;
  } catch {
    return null;
  }
}

/** Animated count-up that snaps instantly under prefers-reduced-motion. */
function useCountUp(target: number, active: boolean): number {
  const [value, setValue] = useState(target);
  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const from = 0;
    const dur = 600;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      setValue(Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active]);
  return value;
}

const TAP = '[-webkit-tap-highlight-color:transparent] no-underline';
const RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2';

export function PaymentSheet({
  open,
  onOpenChange,
  amount,
  paymentRequestId,
  walletBalance,
  attemptNumber = 1,
  onSuccess,
  onTopUpWallet,
}: PaymentSheetProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<SheetStep>('review');
  const [method, setMethod] = useState<PaymentMethod>('MTN');
  const [phone, setPhone] = useState('');
  const [operatorOverride, setOperatorOverride] = useState<'auto' | 'MTN' | 'ORANGE'>('auto');
  const [phoneError, setPhoneError] = useState(false);
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [quoteError, setQuoteError] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [trxID, setTrxID] = useState<string | null>(null);
  const [gatewayRef, setGatewayRef] = useState<string | null>(null);
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ reason: PaymentErrorReason; reference?: string } | null>(null);
  const [failCount, setFailCount] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [resumed, setResumed] = useState(false);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollCount = useRef(0);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ startY: number; dy: number } | null>(null);

  const total = quote?.total ?? amount;
  const fee = quote?.fee ?? 0;
  const walletReady = walletBalance !== undefined && walletBalance !== null;
  const walletShort = walletReady && (walletBalance as number) < total;
  const needsPhone = method === 'MTN' || method === 'ORANGE';
  const digits = normalizeCmPhone(phone);
  const detected = detectOperator(digits);
  const operator = operatorOverride === 'auto' ? detected : operatorOverride;
  const shownTotal = useCountUp(total, open && (step === 'review' || step === 'success'));

  const stopPolling = useCallback(() => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
    pollTimer.current = null;
  }, []);

  const persistPending = useCallback((ref: string) => {
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify({ ref, paymentRequestId, ts: Date.now() } satisfies StoredPending));
    } catch { /* storage unavailable */ }
  }, [paymentRequestId]);

  const clearPending = useCallback((ref?: string | null) => {
    try {
      const cur = readStoredPending();
      if (!ref || cur?.ref === ref) localStorage.removeItem(PENDING_KEY);
    } catch { /* storage unavailable */ }
  }, []);

  const reset = useCallback(() => {
    stopPolling();
    pollCount.current = 0;
    setStep('review');
    setMethod('MTN');
    setPhone('');
    setOperatorOverride('auto');
    setPhoneError(false);
    setQuote(null);
    setQuoteError(false);
    setConfirmingClose(false);
    setTrxID(null);
    setGatewayRef(null);
    setAuthUrl(null);
    setFailure(null);
    setRetryCount(0);
    setResumed(false);
  }, [stopPolling]);

  // Server quote: fee/total NEVER hardcoded.
  const loadQuote = useCallback(async () => {
    setQuoteError(false);
    try {
      const res = await fetch(`/api/payments/quote?paymentRequestId=${encodeURIComponent(paymentRequestId)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`quote ${res.status}`);
      const data = await res.json();
      setQuote({ amount: data.amount ?? amount, fee: data.fee ?? 0, total: data.total ?? amount, currency: data.currency ?? 'XAF' });
    } catch {
      setQuoteError(true);
    }
  }, [paymentRequestId, amount]);

  // Open/close lifecycle: reset, quote, resume, broadcast, keyboard offset.
  // Shared overlay counter (nested-safe) drives body[data-sheet-open].
  useSheetLock(open);

  useEffect(() => {
    setPaymentSheetOpen(open);
    if (!open) {
      stopPolling();
      document.documentElement.style.removeProperty('--paysheet-kb');
      return;
    }
    reset();
    loadQuote();
    const stored = readStoredPending();
    if (stored && stored.paymentRequestId === paymentRequestId) {
      setTrxID(stored.ref);
      setResumed(true);
      setStep('processing');
      pollCount.current = 0;
      pollTimer.current = setTimeout(() => pollStatus(stored.ref), POLL_INTERVAL_MS);
    }
    const vv = window.visualViewport;
    const onResize = () => {
      if (!vv) return;
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--paysheet-kb', `${kb}px`);
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) {
        window.setTimeout(() => {
          try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* noop */ }
        }, 120);
      }
    };
    vv?.addEventListener('resize', onResize);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      vv?.removeEventListener('resize', onResize);
      document.removeEventListener('focusin', onFocusIn);
      stopPolling();
      document.documentElement.style.removeProperty('--paysheet-kb');
      setPaymentSheetOpen(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pollStatus = useCallback(async (ref: string) => {
    try {
      const res = await fetch(`/api/transactions/${encodeURIComponent(ref)}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = await res.json();
      // Server-authoritative fee/total refresh while polling.
      if (typeof data.fee === 'number' || typeof data.amount === 'number') {
        setQuote((q) => q && { ...q, fee: data.fee ?? q.fee, total: (data.amount ?? q.amount) + (data.fee ?? q.fee) });
      }
      const status = String(data.status || '').toLowerCase();
      if (status === 'success' || status === 'completed') {
        stopPolling();
        clearPending(ref);
        setStep('success');
        onSuccess?.(ref);
        return;
      }
      if (status === 'failed') {
        stopPolling();
        clearPending(ref);
        setFailure({ reason: reasonFor(data.errorCode || data.error), reference: ref });
        setFailCount((c) => c + 1);
        setStep('failed');
        return;
      }
    } catch {
      // Transient poll failure — keep waiting until the deadline below.
    }
    pollCount.current += 1;
    if (pollCount.current >= MAX_POLLS) {
      // ~90s without a verdict: pending/timeout, NOT failed. The payment
      // may still confirm — the stored ref lets it resume after refresh.
      stopPolling();
      persistPending(ref);
      setStep('pending');
      return;
    }
    pollTimer.current = setTimeout(() => pollStatus(ref), POLL_INTERVAL_MS);
  }, [onSuccess, stopPolling, clearPending, persistPending]);

  const submit = useCallback(async () => {
    if (method === 'WALLET' && walletShort) return;
    if (needsPhone && (digits.length !== 9 || !digits.startsWith('6'))) {
      setPhoneError(true);
      return;
    }
    setStep('processing');
    setResumed(false);
    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentRequestId,
          phoneNumber: needsPhone ? digits : undefined,
          service: method,
          attemptKey: `${paymentRequestId}:${attemptNumber + retryCount}`,
          attemptNumber: attemptNumber + retryCount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.success) {
        const ref = String(data.trxID || data.reference);
        setTrxID(ref);
        setGatewayRef(data.gatewayRef ?? null);
        setAuthUrl(data.authorizationUrl ?? null);
        if (typeof data.fee === 'number') {
          setQuote((q) => q && { ...q, fee: data.fee, total: data.total ?? q.total });
        }
        persistPending(ref);
        pollCount.current = 0;
        pollTimer.current = setTimeout(() => pollStatus(ref), POLL_INTERVAL_MS);
        return;
      }
      if (data?.error === 'DUPLICATE_PAYMENT' && data?.status === 'success') {
        stopPolling();
        if (data.trxID) { setTrxID(String(data.trxID)); clearPending(String(data.trxID)); }
        setStep('success');
        if (data.trxID) onSuccess?.(String(data.trxID));
        return;
      }
      setFailure({ reason: reasonFor(data?.error), reference: data?.trxID ?? data?.referenceId });
      setFailCount((c) => c + 1);
      setStep('failed');
    } catch {
      setFailure({ reason: 'NETWORK_ERROR' });
      setFailCount((c) => c + 1);
      setStep('failed');
    }
  }, [method, needsPhone, digits, paymentRequestId, attemptNumber, retryCount, walletShort, pollStatus, onSuccess, persistPending, clearPending, stopPolling]);

  const handleOpenChange = (next: boolean) => {
    if (!next && step === 'processing' && !confirmingClose) {
      setConfirmingClose(true);
      return;
    }
    if (!next) {
      // Every exit path releases timers + keyboard offset; the pending ref
      // stays stored so a processing payment can resume later.
      stopPolling();
      document.documentElement.style.removeProperty('--paysheet-kb');
      setPaymentSheetOpen(false);
    }
    onOpenChange(next);
  };

  // Swipe-down to close (bottom sheet only, <768px).
  const onTouchStart = (e: React.TouchEvent) => {
    if (window.matchMedia('(max-width: 767px)').matches) {
      drag.current = { startY: e.touches[0].clientY, dy: 0 };
    }
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const d = drag.current;
    const el = contentRef.current;
    if (!d || !el) return;
    const dy = Math.max(0, e.touches[0].clientY - d.startY);
    d.dy = dy;
    el.style.transform = dy > 0 ? `translateY(${Math.min(dy, 220)}px)` : '';
  };
  const onTouchEnd = () => {
    const d = drag.current;
    const el = contentRef.current;
    drag.current = null;
    if (el) el.style.transform = '';
    if (d && d.dy > SWIPE_CLOSE_PX) handleOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        ref={contentRef}
        side="bottom"
        aria-describedby={undefined}
        style={{ paddingBottom: 'calc(1.5rem + var(--paysheet-kb, 0px))' }}
        className="inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-3xl border-t p-6 md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[90dvh] md:w-full md:max-w-md md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-3xl md:border"
      >
        {/* Swipe handle (bottom sheet only) */}
        <div
          className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-border md:hidden"
          aria-hidden
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        />
        <SheetHeader className="text-left">
          <SheetTitle>{t('pay_sheet_title')}</SheetTitle>
          <SheetDescription>
            {quote ? (
              <>{formatXaf(quote.amount)} · {t('pay_sheet_fee')}: {formatXaf(quote.fee)} · {t('pay_sheet_total')}: {formatXaf(quote.total)}</>
            ) : (
              <>{formatXaf(amount)} · {t('pay_sheet_total')}: …</>
            )}
          </SheetDescription>
        </SheetHeader>

        {step === 'review' && (
          <div key="review" className="paysheet-step mt-6 space-y-4">
            {quoteError || !quote ? (
              <div className="space-y-3 rounded-2xl border border-destructive/40 p-4 text-center">
                <p className="text-sm text-muted-foreground">{t('pay_sheet_quote_failed')}</p>
                <Button type="button" className={`h-11 w-full ${TAP} ${RING}`} onClick={loadQuote}>
                  {t('pay_sheet_try_again')}
                </Button>
              </div>
            ) : (
              <>
                <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">{t('pay_sheet_review')}</p>
                <dl className="space-y-2 rounded-2xl border border-border p-4 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">{t('pay_sheet_amount')}</dt><dd className="font-bold tabular-nums">{formatXaf(quote.amount)}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted-foreground">{t('pay_sheet_fee')}</dt><dd className="font-bold tabular-nums">{formatXaf(quote.fee)}</dd></div>
                  <div className="flex justify-between border-t border-border pt-2"><dt className="font-black">{t('pay_sheet_total')}</dt><dd className="font-black tabular-nums text-primary">{formatXaf(shownTotal)}</dd></div>
                </dl>
                <p className="text-xs text-muted-foreground">{t('pay_sheet_review_hint')}</p>
                <Button type="button" className={`h-12 w-full ${TAP} ${RING}`} onClick={() => setStep('method')}>
                  {t('pay_sheet_continue')}
                </Button>
              </>
            )}
          </div>
        )}

        {step === 'method' && (
          <div key="method" className="paysheet-step mt-6 space-y-4">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">{t('pay_sheet_method')}</p>
            <div className="grid gap-2" role="radiogroup" aria-label={t('pay_sheet_method')}>
              {METHODS.map((m) => {
                const isWallet = m.value === 'WALLET';
                const disabled = isWallet && (!walletReady || walletShort);
                return (
                  <button
                    key={m.value}
                    type="button"
                    role="radio"
                    aria-checked={method === m.value}
                    aria-disabled={disabled || undefined}
                    onClick={() => { if (!disabled) setMethod(m.value); }}
                    className={`${TAP} ${RING} rounded-2xl border p-4 text-left transition-colors ${
                      method === m.value && !disabled ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground'
                    } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
                  >
                    <span className="flex items-center justify-between gap-2 font-semibold">
                      <span className="flex items-center gap-2">
                        {isWallet && <WalletIcon size={18} aria-hidden />}
                        {m.label}
                      </span>
                      {isWallet && walletReady && (
                        <span className="text-xs tabular-nums">{formatXaf(walletBalance as number)}</span>
                      )}
                    </span>
                    {isWallet && disabled && (
                      <span className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span>{t('pay_sheet_insufficient')}</span>
                        {onTopUpWallet && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => { e.stopPropagation(); onTopUpWallet(); }}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onTopUpWallet(); } }}
                            className={`${TAP} ${RING} rounded-lg bg-primary px-3 py-1.5 font-black uppercase tracking-widest text-white`}
                          >
                            {t('pay_sheet_topup_cta')}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className={`h-12 flex-1 ${TAP} ${RING}`} onClick={() => setStep('review')}>
                {t('pay_sheet_back')}
              </Button>
              <Button type="button" className={`h-12 flex-[2] ${TAP} ${RING}`} onClick={() => setStep('details')}>
                {t('pay_sheet_continue')}
              </Button>
            </div>
          </div>
        )}

        {step === 'details' && (
          <div key="details" className="paysheet-step mt-6 space-y-4">
            <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">{t('pay_sheet_details')}</p>
            {needsPhone ? (
              <>
                <div className="space-y-1">
                  <label htmlFor="paysheet-phone" className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                    {t('pay_sheet_phone')}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="flex h-12 shrink-0 items-center rounded-2xl border border-border bg-secondary/50 px-3 text-sm font-black" aria-hidden>
                      +237
                    </span>
                    <input
                      id="paysheet-phone"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={12}
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); setPhoneError(false); }}
                      placeholder="6XX XXX XXX"
                      aria-invalid={phoneError}
                      aria-describedby="paysheet-phone-hint"
                      className={`${RING} h-12 w-full rounded-2xl border border-border bg-background px-4 text-base tabular-nums`}
                    />
                  </div>
                  <p id="paysheet-phone-hint" className="text-xs text-muted-foreground">
                    {phoneError ? t('pay_sheet_invalid_phone') : t('pay_sheet_phone_hint')}
                  </p>
                </div>
                <div className="space-y-1">
                  <span id="paysheet-operator" className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                    {t('pay_sheet_operator')}{operator ? `: ${operator === 'MTN' ? 'MTN' : 'Orange'}` : ''}
                  </span>
                  <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="paysheet-operator">
                    {(['auto', 'MTN', 'ORANGE'] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={operatorOverride === o}
                        onClick={() => setOperatorOverride(o)}
                        className={`${TAP} ${RING} h-11 rounded-xl border text-xs font-black uppercase tracking-widest transition-colors ${
                          operatorOverride === o ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground'
                        }`}
                      >
                        {o === 'auto' ? t('pay_sheet_operator_auto') : o === 'MTN' ? 'MTN' : 'Orange'}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : method === 'CARD' ? (
              <p className="rounded-2xl border border-border bg-secondary/40 p-4 text-sm text-muted-foreground">
                {t('pay_sheet_card_hint')}
              </p>
            ) : (
              <dl className="space-y-2 rounded-2xl border border-border p-4 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">{t('pay_sheet_wallet')}</dt><dd className="font-bold tabular-nums">{formatXaf(walletBalance ?? 0)}</dd></div>
                <div className="flex justify-between border-t border-border pt-2"><dt className="font-black">{t('pay_sheet_total')}</dt><dd className="font-black tabular-nums text-primary">{formatXaf(total)}</dd></div>
              </dl>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className={`h-12 flex-1 ${TAP} ${RING}`} onClick={() => setStep('method')}>
                {t('pay_sheet_back')}
              </Button>
              <Button type="button" className={`h-12 flex-[2] ${TAP} ${RING}`} onClick={submit}>
                {t('pay_sheet_confirm')}
              </Button>
            </div>
          </div>
        )}

        {step === 'processing' && (
          <div key="processing" className="paysheet-step mt-6 space-y-4 text-center">
            <Loader2 className="mx-auto size-10 animate-spin text-primary" aria-hidden />
            <p className="font-bold">{resumed ? t('pay_sheet_resumed') : t('pay_sheet_processing')}</p>
            <p className="text-sm text-muted-foreground">{t('pay_sheet_processing_hint')}</p>
            {authUrl && (
              <Button type="button" className={`h-12 w-full ${TAP} ${RING}`} onClick={() => window.open(authUrl, '_blank', 'noopener')}>
                {t('pay_sheet_open_checkout')}
              </Button>
            )}
            {trxID && (
              <p className="text-xs tabular-nums text-muted-foreground">{t('pay_sheet_reference')}: {trxID}</p>
            )}
            {confirmingClose ? (
              <div className="space-y-2 rounded-2xl border border-destructive/40 p-4">
                <p className="text-sm">{t('pay_sheet_cancel_confirm')}</p>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className={`h-11 flex-1 ${TAP} ${RING}`} onClick={() => setConfirmingClose(false)}>
                    {t('pay_sheet_back')}
                  </Button>
                  <Button type="button" variant="destructive" className={`h-11 flex-1 ${TAP} ${RING}`} onClick={() => { stopPolling(); setConfirmingClose(false); onOpenChange(false); }}>
                    {t('pay_sheet_close')}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {step === 'pending' && (
          <div key="pending" className="paysheet-step mt-6 space-y-4 text-center">
            <Clock3 className="mx-auto size-12 text-amber-500" aria-hidden />
            <p className="text-lg font-black">{t('pay_sheet_pending')}</p>
            <p className="text-sm text-muted-foreground">{t('pay_sheet_pending_hint')}</p>
            {trxID && (
              <p className="text-xs tabular-nums text-muted-foreground">{t('pay_sheet_reference')}: {trxID}</p>
            )}
            <Button type="button" className={`h-12 w-full ${TAP} ${RING}`} onClick={() => onOpenChange(false)}>
              {t('pay_sheet_done')}
            </Button>
          </div>
        )}

        {step === 'success' && (
          <div key="success" className="paysheet-step mt-6 space-y-4 text-center">
            <svg className="mx-auto size-16" viewBox="0 0 56 56" fill="none" aria-hidden>
              <circle className="paysheet-check-circle" cx="28" cy="28" r="26" stroke="#10b981" strokeWidth="3" />
              <path className="paysheet-check-mark" d="M17 29l8 8 15-16" stroke="#10b981" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <p className="text-lg font-black">{t('pay_sheet_success')}</p>
            <p className="text-2xl font-black tabular-nums text-primary">{formatXaf(shownTotal)}</p>
            {trxID && <p className="text-xs tabular-nums text-muted-foreground">{t('pay_sheet_reference')}: {trxID}{gatewayRef ? ` · ${gatewayRef}` : ''}</p>}
            <Button type="button" className={`h-12 w-full ${TAP} ${RING}`} onClick={() => onOpenChange(false)}>
              {t('pay_sheet_done')}
            </Button>
          </div>
        )}

        {step === 'failed' && (
          <div key={`failed-${failCount}`} className="paysheet-step paysheet-shake mt-6 space-y-4 text-center">
            <XCircle className="mx-auto size-12 text-destructive" aria-hidden />
            <p className="flex items-center justify-center gap-2 text-lg font-black">
              <AlertTriangle size={18} className="text-destructive" aria-hidden />
              {t('pay_sheet_failed')}
            </p>
            {failure && <p className="text-sm text-muted-foreground">{PAYMENT_ERROR_MESSAGES[failure.reason]}</p>}
            {failure?.reference && <p className="text-xs tabular-nums text-muted-foreground">{t('pay_sheet_reference')}: {failure.reference}</p>}
            <div className="flex gap-2">
              <Button type="button" variant="outline" className={`h-12 flex-1 ${TAP} ${RING}`} onClick={() => onOpenChange(false)}>
                {t('pay_sheet_close')}
              </Button>
              <Button type="button" className={`h-12 flex-[2] ${TAP} ${RING}`} onClick={() => { setFailure(null); setRetryCount((c) => c + 1); setStep('method'); }}>
                {t('pay_sheet_try_again')}
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
