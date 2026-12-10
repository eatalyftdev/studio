'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  CreditCard,
  Send,
  Smartphone,
  Wallet as WalletIcon,
  XCircle,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { detectMomoOperator } from '@/lib/phone-operators';
import { setPaymentSheetOpen } from '@/lib/payments/sheet-state';
import { cn } from '@/lib/utils';

export type PaymentMethod = 'WALLET' | 'MTN' | 'ORANGE' | 'CARD';
type SheetStep = 'method' | 'details' | 'processing' | 'success' | 'failed';

interface PaymentSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  amount: number;
  paymentRequestId: string;
  walletBalance?: number;
  attemptNumber?: number;
  onSuccess?: (trxID: string) => void;
  onTopUpWallet?: () => void;
}

const METHODS: Array<{
  value: PaymentMethod;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'MTN', title: 'MTN Mobile Money', subtitle: 'Instant MoMo push approval', icon: Smartphone },
  { value: 'ORANGE', title: 'Orange Money', subtitle: 'Instant OM push approval', icon: Smartphone },
  { value: 'WALLET', title: 'EatPay Wallet', subtitle: 'Zero-fee instant balance debit', icon: WalletIcon },
  { value: 'CARD', title: 'Credit / Debit Card', subtitle: 'Visa & Mastercard secure checkout', icon: CreditCard },
];

export function PaymentSheet({
  open,
  onOpenChange,
  amount,
  paymentRequestId,
  walletBalance,
  onSuccess,
}: PaymentSheetProps) {
  const [step, setStep] = useState<SheetStep>('method');
  const [method, setMethod] = useState<PaymentMethod>('MTN');
  const [phone, setPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [trxId, setTrxId] = useState('');

  useEffect(() => {
    setPaymentSheetOpen(open);
    if (open) {
      setStep('method');
      setErrorMsg('');
    }
    return () => setPaymentSheetOpen(false);
  }, [open]);

  const handlePhoneChange = (val: string) => {
    setPhone(val);
    const digits = val.replace(/\D/g, '').replace(/^237/, '');
    const detected = detectMomoOperator(digits);
    if (detected === 'MTN' || detected === 'ORANGE') {
      setMethod(detected);
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((method === 'MTN' || method === 'ORANGE') && phone.replace(/\D/g, '').length < 9) {
      setErrorMsg('Please enter a valid 9-digit mobile money number.');
      return;
    }
    setErrorMsg('');
    setStep('processing');

    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          paymentRequestId,
          method,
          phone: phone.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.message || json?.error || 'Payment could not be completed.');
      }
      const ref = json?.trxID || json?.reference || paymentRequestId;
      setTrxId(ref);
      setStep('success');
      onSuccess?.(ref);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transaction failed.');
      setStep('failed');
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-w-md rounded-t-[2rem] border-t border-border/60 bg-background px-6 pb-8 pt-6 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-[2rem]"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Checkout Payment</SheetTitle>
          <SheetDescription>Complete your EataLyft payment securely</SheetDescription>
        </SheetHeader>

        <AnimatePresence mode="wait">
          {/* STEP 1: CHOOSE PAYMENT METHOD */}
          {step === 'method' && (
            <motion.div
              key="method"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-brand">
                  XAF {Math.round(amount).toLocaleString()}
                </p>
                <h2 className="mt-1 text-2xl font-black tracking-tight text-foreground">Payment methods</h2>
                <p className="text-sm text-muted-foreground">Choose how you would like to pay</p>
              </div>

              <div className="space-y-2.5">
                {METHODS.map((item) => {
                  const Icon = item.icon;
                  const disabled =
                    item.value === 'WALLET' &&
                    typeof walletBalance === 'number' &&
                    walletBalance < amount;

                  return (
                    <button
                      key={item.value}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setMethod(item.value);
                        setStep('details');
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-2xl border border-border/80 bg-card px-4 py-3.5 text-left transition-all hover:border-brand/60 hover:bg-accent/40 active:scale-[0.99]',
                        disabled && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      <div className="flex items-center gap-3.5">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-brand/10 text-brand">
                          <Icon className="size-5" />
                        </span>
                        <div>
                          <p className="text-sm font-extrabold text-foreground">{item.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.value === 'WALLET' && typeof walletBalance === 'number'
                              ? `Balance: XAF ${Math.round(walletBalance).toLocaleString()}`
                              : item.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="size-4 text-muted-foreground" />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* STEP 2: PAYMENT DETAILS */}
          {step === 'details' && (
            <motion.form
              key="details"
              onSubmit={handlePaySubmit}
              initial={{ opacity: 0, x: 18 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-black tracking-tight text-foreground">
                    {METHODS.find((m) => m.value === method)?.title}
                  </h2>
                  <p className="text-sm text-muted-foreground">Confirm your payment details</p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('method')}
                  className="text-xs font-extrabold text-brand hover:underline"
                >
                  Change
                </button>
              </div>

              {(method === 'MTN' || method === 'ORANGE') && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Mobile Money Number
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="e.g. 670 000 000"
                    className="w-full rounded-2xl border border-border bg-background px-4 py-3.5 text-base font-bold outline-none focus:border-brand"
                  />
                </div>
              )}

              {method === 'WALLET' && (
                <p className="rounded-2xl bg-muted/50 px-4 py-3.5 text-sm font-medium text-foreground">
                  <strong>XAF {Math.round(amount).toLocaleString()}</strong> will be deducted instantly from your EatPay balance.
                </p>
              )}

              {method === 'CARD' && (
                <p className="rounded-2xl bg-muted/50 px-4 py-3.5 text-sm font-medium text-foreground">
                  You will complete 3D-Secure verification for <strong>XAF {Math.round(amount).toLocaleString()}</strong>.
                </p>
              )}

              {errorMsg ? <p className="text-xs font-bold text-destructive">{errorMsg}</p> : null}

              <Button
                type="submit"
                className="h-12 w-full rounded-full bg-brand-gradient text-sm font-black text-white shadow-glow-brand"
              >
                Pay XAF {Math.round(amount).toLocaleString()}
              </Button>
            </motion.form>
          )}

          {/* STEP 3: PROCESSING ANIMATION */}
          {step === 'processing' && (
            <motion.div
              key="processing"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="flex flex-col items-center py-8 text-center"
            >
              <motion.div
                animate={{ x: [0, 8, 0], y: [0, -8, 0] }}
                transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
                className="flex size-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600"
              >
                <Send className="size-8" />
              </motion.div>

              <h3 className="mt-5 text-xl font-black text-foreground">Payment processing...</h3>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                Please wait while we confirm your transaction. Approve any prompt on your phone.
              </p>

              <div className="mt-6 h-2 w-full max-w-xs overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full bg-brand-gradient"
                  initial={{ width: '15%' }}
                  animate={{ width: '92%' }}
                  transition={{ duration: 4, ease: 'easeOut' }}
                />
              </div>
            </motion.div>
          )}

          {/* STEP 4: PAYMENT SUCCESSFUL */}
          {step === 'success' && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center py-8 text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 20 }}
                className="flex size-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"
              >
                <Check className="size-8 stroke-[3]" />
              </motion.div>

              <h3 className="mt-5 text-2xl font-black text-foreground">Payment successful!</h3>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                Your transaction of <strong>XAF {Math.round(amount).toLocaleString()}</strong> has been confirmed.
              </p>
              {trxId ? (
                <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Ref: {trxId}
                </p>
              ) : null}

              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="mt-6 h-12 w-full max-w-xs rounded-full bg-slate-950 text-sm font-black text-white dark:bg-white dark:text-slate-950"
              >
                Done
              </Button>
            </motion.div>
          )}

          {/* FAILED STATE */}
          {step === 'failed' && (
            <motion.div
              key="failed"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center py-8 text-center"
            >
              <div className="flex size-16 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <XCircle className="size-8" />
              </div>
              <h3 className="mt-4 text-xl font-black text-foreground">Payment not completed</h3>
              <p className="mt-1 max-w-xs text-sm text-muted-foreground">{errorMsg}</p>
              <Button
                type="button"
                onClick={() => setStep('method')}
                className="mt-6 h-11 w-full max-w-xs rounded-full bg-brand font-extrabold text-white"
              >
                Try Again
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </SheetContent>
    </Sheet>
  );
}