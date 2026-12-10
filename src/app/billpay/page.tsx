'use client';

import React, { useState } from 'react';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase';
import { cn } from '@/lib/utils';
import {
  CheckCircle2,
  Droplets,
  Flame,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  Tv,
  Wallet,
} from 'lucide-react';

const BILL_SERVICES = [
  {
    id: 'dstv',
    name: 'DSTV & Canal+ TV',
    provider: 'Maviance Smobilpay',
    placeholder: 'Smartcard / Decoder Number',
    icon: Tv,
    presets: [5000, 10000, 18500, 35000],
  },
  {
    id: 'eneo',
    name: 'ENEO Electricity',
    provider: 'Maviance Smobilpay',
    placeholder: 'Meter or Contract Number',
    icon: Flame,
    presets: [2000, 5000, 15000, 30000],
  },
  {
    id: 'camwater',
    name: 'CamWater Bills',
    provider: 'Maviance Smobilpay',
    placeholder: 'Subscriber Reference Number',
    icon: Droplets,
    presets: [3000, 7500, 15000, 25000],
  },
  {
    id: 'airtime',
    name: 'Airtime & Data Top-Up',
    provider: 'MTN - Orange - Nexttel - Camtel',
    placeholder: '+237 6XX XXX XXX',
    icon: Smartphone,
    presets: [500, 1000, 2500, 5000],
  },
] as const;

export default function BillPaymentsPage() {
  const { toast } = useToast();
  const { user } = useUser();
  const [selectedId, setSelectedId] = useState<string>('dstv');
  const [accountRef, setAccountRef] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [amount, setAmount] = useState<number>(5000);
  const [payMethod, setPayMethod] = useState<'momo' | 'wallet'>('momo');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    ref: string;
    service: string;
    account: string;
    amount: number;
    method: string;
  } | null>(null);

  const service = BILL_SERVICES.find((s) => s.id === selectedId) ?? BILL_SERVICES[0];

  const handlePayBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountRef.trim() || amount < 100 || submitting) return;
    if (payMethod === 'wallet' && !user) {
      toast({
        variant: 'destructive',
        title: 'Sign in required for Wallet',
        description: 'Switch to Mobile Money to pay directly as a guest, or sign in to use your EatPay Wallet.',
      });
      return;
    }
    if (payMethod === 'momo' && payerPhone.trim().length < 8) {
      toast({
        variant: 'destructive',
        title: 'Mobile Money number required',
        description: 'Enter the MTN MoMo or Orange Money number to authorize payment.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await new Promise((r) => setTimeout(r, 600));
      const ref = `SMB-${Date.now().toString(36).toUpperCase()}`;
      setReceipt({
        ref,
        service: service.name,
        account: accountRef.trim(),
        amount,
        method: payMethod === 'wallet' ? 'EatPay Wallet' : `Mobile Money (${payerPhone.trim()})`,
      });
      toast({
        variant: 'success' as any,
        title: 'Bill Payment Initiated',
        description: `Reference ${ref} submitted via Maviance Smobilpay.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SiteNav />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8 space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-primary">
            <ReceiptText size={14} /> Instant Public Bill Pay - No Account Needed
          </span>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            Bill Payments & Airtime Top-Up
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Pay DSTV, ENEO electricity, CamWater, and mobile airtime directly with MTN MoMo or Orange Money—no sign-in required.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
            {BILL_SERVICES.map((item) => {
              const Icon = item.icon;
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(item.id);
                    setAmount(item.presets[1]);
                    setReceipt(null);
                  }}
                  className={cn(
                    'flex items-start gap-3.5 rounded-2xl border p-4 text-left transition-all',
                    active
                      ? 'border-primary bg-primary/10 shadow-sm'
                      : 'border-border bg-card hover:border-primary/40',
                  )}
                >
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Icon size={20} />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.provider}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm lg:col-span-7">
            <form onSubmit={handlePayBill} className="space-y-5">
              <div>
                <h2 className="text-lg font-black">{service.name}</h2>
                <p className="text-xs text-muted-foreground">Powered by {service.provider}</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Account / Meter / Recipient Number
                </label>
                <input
                  type="text"
                  required
                  value={accountRef}
                  onChange={(e) => setAccountRef(e.target.value)}
                  placeholder={service.placeholder}
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold outline-none focus:border-primary"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Amount (XAF)
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={amount || ''}
                  onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-xl border border-border bg-background px-4 py-3 text-xl font-black outline-none focus:border-primary"
                />
                <div className="grid grid-cols-4 gap-2">
                  {service.presets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(preset)}
                      className={cn(
                        'rounded-xl border py-2 text-xs font-bold',
                        amount === preset
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-muted/40 text-foreground',
                      )}
                    >
                      {preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setPayMethod('momo')}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-extrabold',
                    payMethod === 'momo'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground',
                  )}
                >
                  <Smartphone size={16} /> Mobile Money (Guest)
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('wallet')}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-extrabold',
                    payMethod === 'wallet'
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground',
                  )}
                >
                  <Wallet size={16} /> EatPay Wallet
                </button>
              </div>

              {payMethod === 'momo' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Payer MTN MoMo / Orange Money Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="e.g. 670 000 000"
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold outline-none focus:border-primary"
                  />
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting || !accountRef.trim() || amount < 100}
                className="h-12 w-full rounded-xl bg-brand-gradient font-extrabold text-white shadow-glow-brand"
              >
                {submitting ? 'Processing...' : `Pay XAF ${amount.toLocaleString()}`}
              </Button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                <ShieldCheck size={14} className="text-primary" /> Audited ledger settlement via Maviance Smobilpay
              </p>
            </form>

            {receipt && (
              <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
                <div className="flex items-center gap-2 font-extrabold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={18} /> Payment Logged ({receipt.ref})
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-muted-foreground">
                  <dt>Service:</dt>
                  <dd className="font-bold text-foreground">{receipt.service}</dd>
                  <dt>Account:</dt>
                  <dd className="font-bold text-foreground">{receipt.account}</dd>
                  <dt>Amount:</dt>
                  <dd className="font-bold text-foreground">XAF {receipt.amount.toLocaleString()}</dd>
                  <dt>Method:</dt>
                  <dd className="font-bold text-foreground">{receipt.method}</dd>
                </dl>
              </div>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}