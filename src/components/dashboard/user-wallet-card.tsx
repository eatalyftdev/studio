'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { formatXafWhole, usdDisplay, type FxRateRow } from '@/lib/money';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export interface LastTx {
  amountXaf: number;
  credit: boolean;
  label: string;
  atMs: number;
}

interface Props {
  balanceMinor: number;
  lastTx?: LastTx | null;
  kycStatus?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  online?: boolean;
}

function useCountUp(target: number, active: boolean): number {
  const [value, setValue] = useState(target);
  const done = useRef(false);
  useEffect(() => {
    if (!active || done.current) return;
    done.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const dur = 650;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / dur);
      setValue(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, active]);
  return value;
}

export function UserWalletCard({ balanceMinor, lastTx, kycStatus, loading, error, onRetry }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();

  const [hidden, setHidden] = useState(false);
  const [currency, setCurrency] = useState<'XAF' | 'USD'>('XAF');
  const [rates, setRates] = useState<FxRateRow[] | null>(null);

  // Inline Deposit Modal State
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState('5000');
  const [depositRail, setDepositRail] = useState<'MTN' | 'ORANGE' | 'CARD'>('MTN');
  const [depositPhone, setDepositPhone] = useState('');
  const [depositing, setDepositing] = useState(false);

  // Inline Withdraw Modal State
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('5000');
  const [withdrawRail, setWithdrawRail] = useState<'MTN' | 'ORANGE'>('MTN');
  const [withdrawPhone, setWithdrawPhone] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  const shown = useCountUp(Math.floor(balanceMinor), !loading && !error);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem('ey-balance-hidden') === '1');
      if (localStorage.getItem('ey-currency') === 'USD') setCurrency('USD');
    } catch {}
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/fx/rates', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled && Array.isArray(j?.rates)) setRates(j.rates);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleHidden = () => {
    setHidden((v) => {
      const next = !v;
      try {
        localStorage.setItem('ey-balance-hidden', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const toggleCurrency = () => {
    setCurrency((c) => {
      const next = c === 'XAF' ? 'USD' : 'XAF';
      try {
        localStorage.setItem('ey-currency', next);
      } catch {}
      return next;
    });
  };

  const handleQuickDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(depositAmount);
    if (!amt || amt < 100 || depositing) return;
    if (depositRail !== 'CARD' && depositPhone.replace(/\D/g, '').length < 9) {
      toast({
        variant: 'destructive',
        title: 'Phone Number Required',
        description: 'Enter your 9-digit MTN MoMo or Orange Money number.',
      });
      return;
    }

    setDepositing(true);
    try {
      const res = await fetch('/api/wallet/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amt,
          provider: depositRail,
          phone: depositPhone.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || 'Deposit initiation failed.');
      }
      toast({
        variant: 'success' as any,
        title: 'Deposit Initiated',
        description:
          depositRail === 'CARD'
            ? 'Redirecting to secure card checkout...'
            : `Approve the ${depositRail} prompt on ${depositPhone.trim()} to credit XAF ${amt.toLocaleString()}.`,
      });
      setDepositOpen(false);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Deposit Error',
        description: err instanceof Error ? err.message : 'Could not initiate deposit.',
      });
    } finally {
      setDepositing(false);
    }
  };

  const handleQuickWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!amt || amt < 500 || withdrawing) return;
    if (amt > shown) {
      toast({
        variant: 'destructive',
        title: 'Insufficient Balance',
        description: 'Withdrawal amount exceeds your available EatPay balance.',
      });
      return;
    }
    if (withdrawPhone.replace(/\D/g, '').length < 9) {
      toast({
        variant: 'destructive',
        title: 'Phone Number Required',
        description: 'Enter the 9-digit MTN MoMo or Orange Money number to receive funds.',
      });
      return;
    }

    setWithdrawing(true);
    try {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amt,
          provider: withdrawRail,
          phone: withdrawPhone.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || json?.message || 'Withdrawal request failed.');
      }
      toast({
        variant: 'success' as any,
        title: 'Withdrawal Submitted',
        description: `XAF ${amt.toLocaleString()} is being sent to ${withdrawRail} (${withdrawPhone.trim()}).`,
      });
      setWithdrawOpen(false);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Withdrawal Error',
        description: err instanceof Error ? err.message : 'Could not process withdrawal.',
      });
    } finally {
      setWithdrawing(false);
    }
  };

  if (loading) {
    return (
      <div className="overflow-hidden rounded-[1.75rem] border border-border/60" aria-busy="true">
        <div className="aspect-[1.68/1] w-full animate-pulse bg-secondary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[1.75rem] border border-border/60 bg-card p-6 text-center" role="alert">
        <p className="text-sm font-bold text-foreground">{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-3 h-10 rounded-xl bg-brand px-5 text-xs font-black uppercase tracking-widest text-white">
            Retry
          </button>
        )}
      </div>
    );
  }

  const usd = usdDisplay(shown, rates);
  const display = currency === 'USD' && usd !== null ? usd.text : formatXafWhole(shown);
  const isVerified = kycStatus === 'approved';

  return (
    <>
      <section
        aria-label={t('wallet_available')}
        className="relative flex aspect-[1.68/1] min-h-[202px] w-full flex-col justify-between overflow-hidden rounded-[1.75rem] border border-white/15 bg-gradient-to-br from-[#141418] via-[#2b1116] to-[#991b1b] p-4 text-white shadow-[0_20px_45px_-15px_rgba(185,28,28,0.45)] sm:aspect-auto sm:p-6"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-14 size-48 rounded-full bg-rose-500/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.12)_0%,transparent_48%)]" />

        {/* Top Row: EatPay Card Brand & Controls */}
        <div className="relative flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
              <CreditCard className="size-4 text-white" />
            </span>
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-white/95">EatPay</p>
              <p className="font-mono text-[10px] tracking-widest text-white/65">•••• •••• •••• 4829</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href={isVerified ? '/profile/wallet' : '/profile/verify'}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white backdrop-blur"
            >
              {isVerified ? (
                <>
                  <ShieldCheck className="size-3 text-emerald-300" /> Verified
                </>
              ) : (
                <>
                  <ShieldAlert className="size-3 text-amber-300" /> Unverified
                </>
              )}
            </Link>

            {usd !== null && (
              <button
                type="button"
                onClick={toggleCurrency}
                className="h-7 rounded-lg bg-white/15 px-2 text-[10px] font-black tracking-wider text-white backdrop-blur transition-transform active:scale-95"
              >
                {currency}
              </button>
            )}

            <button
              type="button"
              onClick={toggleHidden}
              aria-label={hidden ? 'Show balance' : 'Hide balance'}
              className="flex size-7 items-center justify-center rounded-lg bg-white/15 text-white backdrop-blur transition-transform active:scale-95"
            >
              {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </div>
        </div>

        {/* Middle Row: Balance */}
        <div className="relative my-auto py-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/65">{t('wallet_available')}</p>
          <p className="mt-0.5 truncate text-3xl font-black tracking-tight tabular-nums sm:text-4xl" aria-live="polite">
            {hidden ? '••••••••' : display}
          </p>
        </div>

        {/* Bottom Row: Single-Line Actions (Deposit, Transfer, Withdraw) + Desktop-only Last Transaction */}
        <div className="relative space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setDepositOpen(true)}
              className="flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2 text-xs font-extrabold text-slate-950 shadow-sm transition-transform active:scale-95"
            >
              <Plus className="size-3.5 shrink-0" />
              <span>Deposit</span>
            </button>
            <Link
              href="/profile/wallet/send"
              prefetch={false}
              className="flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/15 px-2 text-xs font-extrabold text-white backdrop-blur transition-transform active:scale-95"
            >
              <Send className="size-3.5 shrink-0" />
              <span>Transfer</span>
            </Link>
            <button
              type="button"
              onClick={() => setWithdrawOpen(true)}
              className="flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white/15 px-2 text-xs font-extrabold text-white backdrop-blur transition-transform active:scale-95"
            >
              <ArrowUpRight className="size-3.5 shrink-0" />
              <span>Withdraw</span>
            </button>
          </div>

          <div className="hidden items-center justify-between gap-2 border-t border-white/15 pt-2 text-[11px] sm:flex">
            {lastTx ? (
              <div className="flex min-w-0 items-center gap-1.5 text-white/85">
                <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-white/15">
                  {lastTx.credit ? <ArrowDownLeft className="size-2.5 text-emerald-300" /> : <ArrowUpRight className="size-2.5 text-rose-300" />}
                </span>
                <span className="truncate">
                  Last: <strong className="tabular-nums">{lastTx.credit ? '+' : '-'}{Math.floor(lastTx.amountXaf).toLocaleString('en-US')} XAF</strong> · {lastTx.label}
                </span>
              </div>
            ) : (
              <span className="text-white/60">No recent wallet transactions</span>
            )}
            <Link href="/user/activity" className="shrink-0 font-extrabold text-white/90 hover:underline">
              History
            </Link>
          </div>
        </div>
      </section>

      {/* Direct Inline Deposit Payment Portal */}
      <Dialog open={depositOpen} onOpenChange={setDepositOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black">Deposit to EatPay Wallet</DialogTitle>
            <DialogDescription>
              Top up instantly via MTN Mobile Money, Orange Money, or Visa/Mastercard.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleQuickDeposit} className="mt-2 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Amount (XAF)
              </label>
              <input
                type="number"
                min={100}
                required
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-xl font-black outline-none focus:border-primary"
              />
              <div className="grid grid-cols-4 gap-2">
                {[2000, 5000, 10000, 25000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDepositAmount(String(preset))}
                    className={cn(
                      'rounded-xl border py-2 text-xs font-extrabold',
                      Number(depositAmount) === preset
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/40 text-foreground',
                    )}
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['MTN', 'ORANGE', 'CARD'] as const).map((rail) => (
                  <button
                    key={rail}
                    type="button"
                    onClick={() => setDepositRail(rail)}
                    className={cn(
                      'flex h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold',
                      depositRail === rail
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground',
                    )}
                  >
                    {rail === 'CARD' ? <CreditCard className="size-3.5" /> : <Smartphone className="size-3.5" />}
                    <span>{rail === 'MTN' ? 'MTN MoMo' : rail === 'ORANGE' ? 'Orange' : 'Card'}</span>
                  </button>
                ))}
              </div>
            </div>

            {depositRail !== 'CARD' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {depositRail === 'MTN' ? 'MTN MoMo Number' : 'Orange Money Number'}
                </label>
                <input
                  type="tel"
                  required
                  value={depositPhone}
                  onChange={(e) => setDepositPhone(e.target.value)}
                  placeholder="e.g. 670 000 000"
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold outline-none focus:border-primary"
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={depositing}
              className="h-12 w-full rounded-xl bg-brand-gradient font-extrabold text-white shadow-glow-brand"
            >
              {depositing ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" /> Processing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 size-4" /> Deposit XAF {Number(depositAmount || 0).toLocaleString()}
                </>
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Direct Inline Withdraw Modal */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="max-w-md rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black">Withdraw from EatPay Wallet</DialogTitle>
            <DialogDescription>
              Send funds instantly from your wallet to MTN Mobile Money or Orange Money.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleQuickWithdraw} className="mt-2 space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <span>Amount (XAF)</span>
                <span>Available: XAF {shown.toLocaleString()}</span>
              </div>
              <input
                type="number"
                min={500}
                max={Math.max(500, shown)}
                required
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-xl font-black outline-none focus:border-primary"
              />
              <div className="grid grid-cols-4 gap-2">
                {[2000, 5000, 10000, 25000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setWithdrawAmount(String(preset))}
                    className={cn(
                      'rounded-xl border py-2 text-xs font-extrabold',
                      Number(withdrawAmount) === preset
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-muted/40 text-foreground',
                    )}
                  >
                    {preset.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Payout Network
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['MTN', 'ORANGE'] as const).map((rail) => (
                  <button
                    key={rail}
                    type="button"
                    onClick={() => setWithdrawRail(rail)}
                    className={cn(
                      'flex h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold',
                      withdrawRail === rail
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground',
                    )}
                  >
                    <Smartphone className="size-3.5" />
                    <span>{rail === 'MTN' ? 'MTN MoMo' : 'Orange Money'}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Recipient {withdrawRail === 'MTN' ? 'MTN MoMo' : 'Orange Money'} Number
              </label>
              <input
                type="tel"
                required
                value={withdrawPhone}
                onChange={(e) => setWithdrawPhone(e.target.value)}
                placeholder="e.g. 670 000 000"
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold outline-none focus:border-primary"
              />
            </div>

            <Button
              type="submit"
              disabled={withdrawing}
              className="h-12 w-full rounded-xl bg-brand-gradient font-extrabold text-white shadow-glow-brand"
            >
              {withdrawing ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" /> Processing...
                </>
              ) : (
                <>
                  <ArrowUpRight className="mr-2 size-4" /> Withdraw XAF {Number(withdrawAmount || 0).toLocaleString()}
                </>
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}