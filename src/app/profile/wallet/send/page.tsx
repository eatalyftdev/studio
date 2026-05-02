'use client';

/**
 * Send Money — peer-to-peer EataPay transfer flow.
 *
 * Three-step UX:
 *   1. Recipient — enter phone or email, system resolves & shows verified card
 *   2. Amount    — enter amount, see live 3% fee + total breakdown
 *   3. Review    — confirm, submit, success screen with reference
 *
 * Hits /api/wallet/lookup and /api/wallet/transfer (Admin SDK + Firestore txn).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, Search, Loader2, ShieldCheck, User as UserIcon, X,
  ArrowRight, CheckCircle2, AlertTriangle, Copy, Send,
} from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import { ProfileSubHeader } from '@/components/profile-sub-header';
import BottomNav from '@/components/bottom-nav';
import { cn } from '@/lib/utils';

const FEE_RATE = 0.03;
const MIN_AMOUNT = 100;
const MAX_AMOUNT = 1_000_000;

type Recipient = {
  uid: string;
  displayName: string;
  photoURL: string | null;
  maskedPhone: string | null;
  maskedEmail: string | null;
  verified: boolean;
};

type TransferResult = {
  ref: string;
  amount: number;
  fee: number;
  total: number;
  recipientName: string;
  newBalance: number;
};

const fmt = (n: number) => new Intl.NumberFormat('en-US').format(Math.round(n));

export default function SendMoneyPage() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const walletRef = useMemoFirebase(
    () => (firestore && user ? doc(firestore, 'wallets', user.uid) : null),
    [firestore, user]
  );
  const { data: wallet } = useDoc<{ balance: number }>(walletRef);
  const balance = Number(wallet?.balance ?? 0);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [identifier, setIdentifier] = useState('');
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [amountStr, setAmountStr] = useState('');
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<TransferResult | null>(null);

  const amount = Number(amountStr.replace(/[^\d]/g, '')) || 0;
  const fee = Math.round(amount * FEE_RATE);
  const total = amount + fee;
  const insufficient = total > balance;
  const amountValid = amount >= MIN_AMOUNT && amount <= MAX_AMOUNT && !insufficient;

  useEffect(() => {
    if (!isUserLoading && !user) router.replace('/login?next=' + encodeURIComponent(pathname));
  }, [isUserLoading, user, router]);

  if (isUserLoading || !user) return <LoadingSpinner />;

  /* ───── Step 1: lookup recipient ───── */
  const handleLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!identifier.trim() || lookupLoading) return;
    setLookupLoading(true);
    setLookupError(null);
    setRecipient(null);
    try {
      const res = await apiClient('/api/wallet/lookup', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLookupError(json.message || 'Aucun utilisateur trouvé.');
      } else {
        setRecipient(json as Recipient);
      }
    } catch {
      setLookupError('Recherche indisponible. Réessayez.');
    } finally {
      setLookupLoading(false);
    }
  };

  /* ───── Step 3: submit transfer ───── */
  const handleTransfer = async () => {
    if (!recipient || !amountValid || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiClient('/api/wallet/transfer', {
        method: 'POST',
        body: JSON.stringify({
          recipientUid: recipient.uid,
          amount,
          note: note.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({
          variant: 'destructive',
          title: 'Transfert échoué',
          description: json.message || 'Veuillez réessayer.',
        });
      } else {
        setResult({
          ref: json.ref,
          amount: json.amount,
          fee: json.fee,
          total: json.total,
          recipientName: json.recipientName,
          newBalance: json.newBalance,
        });
        setStep(4);
      }
    } catch {
      toast({ variant: 'destructive', title: 'Transfert échoué', description: 'Connexion perdue.' });
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setStep(1);
    setIdentifier('');
    setRecipient(null);
    setAmountStr('');
    setNote('');
    setResult(null);
    setLookupError(null);
  };

  return (
    <div className="min-h-screen bg-background pb-32">
      <ProfileSubHeader title="Send Money" onBack={() => (step === 1 ? router.back() : setStep((s) => (s - 1) as any))} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 space-y-5">
        {/* Balance pill */}
        <div className="flex items-center justify-between rounded-2xl bg-secondary/40 border border-border/40 px-4 py-3">
          <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">EataPay Balance</span>
          <span className="text-sm font-black tracking-tight">XAF {fmt(balance)}</span>
        </div>

        {/* Stepper */}
        <Stepper step={step} />

        {/* ── STEP 1 ───────────────────────────── */}
        {step === 1 && (
          <section className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <form onSubmit={handleLookup} className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1">
                Recipient phone or email
              </label>
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  inputMode="email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="+237 6XX XX XX XX  or  user@email.com"
                  className="w-full h-12 rounded-2xl bg-card border border-border/50 pl-10 pr-10 text-sm font-bold tracking-tight outline-none focus:border-primary/50 transition-colors"
                />
                {identifier && (
                  <button type="button" onClick={() => { setIdentifier(''); setRecipient(null); setLookupError(null); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    <X size={14} />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!identifier.trim() || lookupLoading}
                className="w-full h-12 rounded-2xl bg-primary text-primary-foreground text-sm font-black tracking-tight flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-transform"
              >
                {lookupLoading ? <Loader2 className="animate-spin" size={16} /> : <Search size={16} />}
                {lookupLoading ? 'Searching…' : 'Find Recipient'}
              </button>
            </form>

            {lookupError && (
              <div className="rounded-2xl bg-destructive/10 border border-destructive/30 px-4 py-3 flex items-start gap-2">
                <AlertTriangle size={14} className="text-destructive shrink-0 mt-0.5" />
                <p className="text-xs font-bold text-destructive">{lookupError}</p>
              </div>
            )}

            {recipient && (
              <RecipientCard recipient={recipient} />
            )}

            {recipient && (
              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full h-13 min-h-[3.25rem] rounded-2xl bg-foreground text-background text-sm font-black tracking-tight flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
              >
                Continue <ArrowRight size={16} />
              </button>
            )}
          </section>
        )}

        {/* ── STEP 2 ───────────────────────────── */}
        {step === 2 && recipient && (
          <section className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <RecipientCard recipient={recipient} compact />

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1">
                Amount (XAF)
              </label>
              <div className="rounded-2xl bg-card border border-border/50 px-4 py-5 flex items-center gap-3">
                <span className="text-xl font-black text-muted-foreground">XAF</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0"
                  className="flex-1 bg-transparent text-3xl font-black tracking-tight outline-none placeholder:text-muted-foreground/40"
                />
              </div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground px-1">
                Min XAF {fmt(MIN_AMOUNT)} • Max XAF {fmt(MAX_AMOUNT)}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1">
                Note (optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 140))}
                placeholder="e.g. Lunch split"
                className="w-full h-11 rounded-2xl bg-card border border-border/50 px-4 text-sm font-bold outline-none focus:border-primary/50 transition-colors"
              />
            </div>

            <FeeBreakdown amount={amount} fee={fee} total={total} balance={balance} insufficient={insufficient} />

            <button
              type="button"
              disabled={!amountValid}
              onClick={() => setStep(3)}
              className="w-full h-13 min-h-[3.25rem] rounded-2xl bg-foreground text-background text-sm font-black tracking-tight flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.99] transition-transform"
            >
              Review Transfer <ArrowRight size={16} />
            </button>
          </section>
        )}

        {/* ── STEP 3 ───────────────────────────── */}
        {step === 3 && recipient && (
          <section className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <h2 className="text-base font-black tracking-tight px-1">Review & Confirm</h2>

            <RecipientCard recipient={recipient} compact />

            <div className="rounded-2xl bg-card border border-border/50 p-4 space-y-3">
              <Row label="You're sending"  value={`XAF ${fmt(amount)}`} bold />
              <Row label="Transfer fee (3%)" value={`XAF ${fmt(fee)}`} muted />
              <div className="h-px bg-border/50" />
              <Row label="Total to debit" value={`XAF ${fmt(total)}`} highlight />
              <Row label="Recipient receives" value={`XAF ${fmt(amount)}`} muted />
              {note && <Row label="Note" value={note} muted />}
            </div>

            <button
              type="button"
              disabled={submitting || !amountValid}
              onClick={handleTransfer}
              className="w-full h-13 min-h-[3.25rem] rounded-2xl bg-primary text-primary-foreground text-sm font-black tracking-tight flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.99] transition-transform"
            >
              {submitting ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
              {submitting ? 'Sending…' : `Send XAF ${fmt(amount)}`}
            </button>

            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-center">
              Secured by EataPay • Instant settlement
            </p>
          </section>
        )}

        {/* ── STEP 4 ───────────────────────────── */}
        {step === 4 && result && (
          <section className="space-y-5 animate-in fade-in zoom-in-95 duration-300">
            <div className="flex flex-col items-center gap-3 pt-6">
              <div className="size-16 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 size={32} />
              </div>
              <h2 className="text-xl font-black tracking-tight">Transfer Sent</h2>
              <p className="text-sm font-bold text-muted-foreground">
                XAF {fmt(result.amount)} to {result.recipientName}
              </p>
            </div>

            <div className="rounded-2xl bg-card border border-border/50 p-4 space-y-3">
              <Row label="Amount" value={`XAF ${fmt(result.amount)}`} bold />
              <Row label="Fee" value={`XAF ${fmt(result.fee)}`} muted />
              <Row label="Total debited" value={`XAF ${fmt(result.total)}`} highlight />
              <Row label="New balance" value={`XAF ${fmt(result.newBalance)}`} muted />
              <div className="h-px bg-border/50" />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(result.ref);
                  toast({ title: 'Reference copied' });
                }}
                className="w-full flex items-center justify-between text-left"
              >
                <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">Reference</span>
                <span className="text-xs font-mono font-black tracking-tight inline-flex items-center gap-1.5">
                  {result.ref} <Copy size={11} className="text-muted-foreground" />
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={reset}
                className="h-12 rounded-2xl bg-secondary/60 border border-border/40 text-sm font-black tracking-tight active:scale-[0.99] transition-transform"
              >
                Send Again
              </button>
              <Link
                href="/profile/wallet"
                className="h-12 rounded-2xl bg-foreground text-background text-sm font-black tracking-tight flex items-center justify-center active:scale-[0.99] transition-transform"
              >
                View Wallet
              </Link>
            </div>
          </section>
        )}
      </main>

      <BottomNav />
    </div>
  );
}

/* ─────────── Sub-components ─────────── */

function Stepper({ step }: { step: 1 | 2 | 3 | 4 }) {
  const labels = ['Recipient', 'Amount', 'Review'];
  const active = Math.min(step, 3);
  return (
    <div className="flex items-center gap-2 px-1">
      {labels.map((label, i) => {
        const idx = i + 1;
        const done = idx < active;
        const current = idx === active;
        return (
          <React.Fragment key={label}>
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  'size-6 rounded-full flex items-center justify-center text-[10px] font-black border transition-colors',
                  done && 'bg-emerald-500 border-emerald-500 text-white',
                  current && 'bg-primary border-primary text-primary-foreground',
                  !done && !current && 'bg-secondary border-border text-muted-foreground'
                )}
              >
                {done ? <CheckCircle2 size={11} /> : idx}
              </div>
              <span className={cn('text-[10px] font-black uppercase tracking-widest', current ? 'text-foreground' : 'text-muted-foreground')}>
                {label}
              </span>
            </div>
            {i < labels.length - 1 && <div className={cn('flex-1 h-px', idx < active ? 'bg-emerald-500' : 'bg-border')} />}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function RecipientCard({ recipient, compact = false }: { recipient: Recipient; compact?: boolean }) {
  const initials = (recipient.displayName || 'U')
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <div className={cn('rounded-2xl bg-card border border-border/50 flex items-center gap-3', compact ? 'p-3' : 'p-4')}>
      <Avatar className={compact ? 'size-10' : 'size-12'}>
        {recipient.photoURL && <AvatarImage src={recipient.photoURL} alt={recipient.displayName} />}
        <AvatarFallback className="bg-primary/10 text-primary text-xs font-black">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="text-sm font-black tracking-tight truncate">{recipient.displayName}</p>
          {recipient.verified && (
            <ShieldCheck size={12} className="text-emerald-600 shrink-0" />
          )}
        </div>
        <p className="text-[11px] font-bold text-muted-foreground tracking-tight truncate">
          {recipient.maskedPhone || recipient.maskedEmail || '—'}
        </p>
      </div>
      <span className="text-[9px] font-black uppercase tracking-widest text-emerald-600 bg-emerald-500/10 px-2 py-1 rounded-full shrink-0">
        Valid
      </span>
    </div>
  );
}

function FeeBreakdown({ amount, fee, total, balance, insufficient }: {
  amount: number; fee: number; total: number; balance: number; insufficient: boolean;
}) {
  return (
    <div className={cn('rounded-2xl border p-4 space-y-2', insufficient ? 'bg-destructive/5 border-destructive/30' : 'bg-secondary/30 border-border/40')}>
      <Row label="Amount" value={`XAF ${fmt(amount)}`} />
      <Row label="Transfer fee (3%)" value={`XAF ${fmt(fee)}`} muted />
      <div className="h-px bg-border/50" />
      <Row label="Total to debit" value={`XAF ${fmt(total)}`} bold />
      <Row label="Available balance" value={`XAF ${fmt(balance)}`} muted />
      {insufficient && (
        <p className="text-[11px] font-black text-destructive flex items-center gap-1.5 pt-1">
          <AlertTriangle size={11} /> Insufficient balance to cover amount + fee.
        </p>
      )}
    </div>
  );
}

function Row({ label, value, bold, muted, highlight }: {
  label: string; value: string; bold?: boolean; muted?: boolean; highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cn('text-[11px] font-black uppercase tracking-widest', muted ? 'text-muted-foreground' : 'text-foreground')}>
        {label}
      </span>
      <span className={cn(
        'text-sm tracking-tight',
        bold ? 'font-black' : 'font-bold',
        highlight && 'text-primary font-black',
        muted && !highlight && 'text-muted-foreground'
      )}>
        {value}
      </span>
    </div>
  );
}
