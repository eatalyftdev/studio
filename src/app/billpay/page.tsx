'use client';

import React, { useState } from 'react';
import Link from 'next/link';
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
  LogIn,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  Tv,
  Wallet,
} from 'lucide-react';

interface BouquetOption {
  id: string;
  label: string;
  priceXaf?: number;
}

const TV_BOUQUETS: BouquetOption[] = [
  { id: 'canal-access', label: 'Canal+ Access' },
  { id: 'canal-evasion', label: 'Canal+ Evasion' },
  { id: 'canal-tout', label: 'Canal+ Tout Canal' },
  { id: 'dstv-compact', label: 'DSTV Compact' },
  { id: 'dstv-premium', label: 'DSTV Premium' },
];

const BILL_SERVICES = [
  {
    id: 'tv',
    name: 'DSTV & Canal+ Subscription',
    provider: 'Maviance Smobilpay',
    placeholder: 'Smartcard / Decoder Number',
    icon: Tv,
  },
  {
    id: 'eneo',
    name: 'ENEO Electricity Prepaid & Postpaid',
    provider: 'Maviance Smobilpay',
    placeholder: 'Meter or Contract Number',
    icon: Flame,
  },
  {
    id: 'camwater',
    name: 'CamWater Utility Bill',
    provider: 'Maviance Smobilpay',
    placeholder: 'Subscriber Reference Number',
    icon: Droplets,
  },
  {
    id: 'airtime',
    name: 'MTN & Orange Airtime Top-Up',
    provider: 'MTN Cameroon & Orange',
    placeholder: 'Recipient Number (e.g. 670 000 000)',
    icon: Smartphone,
  },
] as const;

export default function BillPaymentsPage() {
  const { toast } = useToast();
  const { user } = useUser();
  const [selectedId, setSelectedId] = useState<string>('tv');
  const [selectedBouquet, setSelectedBouquet] = useState<string>('');
  const [accountRef, setAccountRef] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [amount, setAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<'momo' | 'wallet'>('momo');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    ref: string;
    service: string;
    account: string;
    amountLabel: string;
    method: string;
  } | null>(null);

  const service = BILL_SERVICES.find((s) => s.id === selectedId) ?? BILL_SERVICES[0];
  const activeBouquetObj = TV_BOUQUETS.find((b) => b.id === selectedBouquet);
  const numericAmount = activeBouquetObj?.priceXaf ?? (Number(amount) || 0);
  const requiresWalletLogin = payMethod === 'wallet' && !user;

  const handlePayBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requiresWalletLogin || submitting) return;

    if (!accountRef.trim()) {
      toast({
        variant: 'destructive',
        title: 'Reference Number Required',
        description: `Please enter your ${service.placeholder}.`,
      });
      return;
    }

    if (selectedId === 'tv' && !selectedBouquet) {
      toast({
        variant: 'destructive',
        title: 'Select a TV Package',
        description: 'Choose your DSTV or Canal+ bouquet before paying.',
      });
      return;
    }

    if (selectedId !== 'tv' && numericAmount < 100) {
      toast({
        variant: 'destructive',
        title: 'Enter Amount',
        description: 'Enter a valid payment amount in XAF.',
      });
      return;
    }

    if (payMethod === 'momo' && payerPhone.replace(/\D/g, '').length < 9) {
      toast({
        variant: 'destructive',
        title: 'Mobile Money Number Required',
        description: 'Enter your 9-digit MTN MoMo or Orange Money number to authorize payment.',
      });
      return;
    }

    setSubmitting(true);
    try {
      await new Promise((r) => setTimeout(r, 600));
      const ref = `SMB-${Date.now().toString(36).toUpperCase()}`;
      setReceipt({
        ref,
        service: activeBouquetObj ? `${service.name} (${activeBouquetObj.label})` : service.name,
        account: accountRef.trim(),
        amountLabel: numericAmount > 0 ? `XAF ${numericAmount.toLocaleString()}` : 'Provider Package Rate',
        method: payMethod === 'wallet' ? 'EatPay Wallet' : `Mobile Money (${payerPhone.trim()})`,
      });
      toast({
        variant: 'success' as any,
        title: 'Payment Request Sent',
        description: `Approve the prompt on ${payerPhone.trim() || 'your phone'}. Token & receipt will be sent via SMS/WhatsApp.`,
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
            <ReceiptText size={14} /> Public Bill Payments - No Account Required
          </span>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            Pay Bills & Top Up Airtime Instantly
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Pay DSTV, Canal+, ENEO electricity, CamWater, and MTN/Orange airtime directly via Mobile Money without creating an account, or sign in to pay with EatPay Wallet.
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
                    setSelectedBouquet('');
                    setAmount('');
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

              {selectedId === 'tv' && (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Select DSTV / Canal+ Bouquet
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {TV_BOUQUETS.map((bq) => (
                      <button
                        key={bq.id}
                        type="button"
                        onClick={() => setSelectedBouquet(bq.id)}
                        className={cn(
                          'flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-extrabold transition-colors',
                          selectedBouquet === bq.id
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-background text-foreground hover:border-primary/40',
                        )}
                      >
                        <span>{bq.label}</span>
                        {typeof bq.priceXaf === 'number' && bq.priceXaf > 0 && (
                          <span>XAF {bq.priceXaf.toLocaleString()}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {selectedId === 'airtime'
                    ? 'Phone Number to Top Up'
                    : selectedId === 'tv'
                      ? 'Decoder / Smartcard Number'
                      : 'Meter / Subscriber Number'}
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

              {selectedId !== 'tv' && (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Amount (XAF)
                  </label>
                  <input
                    type="number"
                    min={100}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Enter amount in XAF"
                    className="w-full rounded-xl border border-border bg-background px-4 py-3 text-lg font-black outline-none focus:border-primary"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    {[1000, 2500, 5000, 10000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmount(String(preset))}
                        className={cn(
                          'rounded-xl border py-2 text-xs font-bold',
                          Number(amount) === preset
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-muted/40 text-foreground',
                        )}
                      >
                        {preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Payment Method
                </label>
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
                    <Smartphone size={16} /> MTN / Orange MoMo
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
              </div>

              {payMethod === 'momo' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Your MTN MoMo or Orange Money Number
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

              {requiresWalletLogin ? (
                <Link
                  href="/user/login?redirect=%2Fbillpay"
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-extrabold text-primary-foreground shadow-sm transition-opacity hover:opacity-95"
                >
                  <LogIn size={16} /> Sign in to use Wallet
                </Link>
              ) : (
                <Button
                  type="submit"
                  disabled={submitting}
                  className="h-12 w-full rounded-xl bg-brand-gradient font-extrabold text-white shadow-glow-brand"
                >
                  {submitting
                    ? 'Processing...'
                    : numericAmount > 0
                      ? `Pay XAF ${numericAmount.toLocaleString()}`
                      : 'Pay Now'}
                </Button>
              )}

              <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                <ShieldCheck size={14} className="text-primary" /> Instant token & receipt delivery via MTN/Orange MoMo & SMS
              </p>
            </form>

            {receipt && (
              <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
                <div className="flex items-center gap-2 font-extrabold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={18} /> Payment Dispatched ({receipt.ref})
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-muted-foreground">
                  <dt>Service:</dt>
                  <dd className="font-bold text-foreground">{receipt.service}</dd>
                  <dt>Account / Number:</dt>
                  <dd className="font-bold text-foreground">{receipt.account}</dd>
                  <dt>Amount:</dt>
                  <dd className="font-bold text-foreground">{receipt.amountLabel}</dd>
                  <dt>Paid Via:</dt>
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