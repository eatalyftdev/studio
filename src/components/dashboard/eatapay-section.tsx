'use client';

/**
 * EataPay Wallet Section — primary financial dashboard panel.
 * Displays balance, virtual card, action buttons, and recent transactions
 * pulled from `users/{uid}/transactions`.
 */

import Link from 'next/link';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { Plus, Send, QrCode, Grid3X3, Eye, EyeOff, ArrowDown, ArrowUp, Car, Pizza, Truck, Bus, Wrench } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';

type WalletTxn = {
  id: string;
  type?: 'credit' | 'debit' | string;
  category?: string;
  amount?: number;
  description?: string;
  transactionDate?: any;
};

type EataPaySectionProps = {
  balance: number;
};

const ACTIONS = [
  { icon: Plus,    label: 'Add Money', href: '/profile/wallet'         },
  { icon: Send,    label: 'Send',      href: '/profile/wallet/send'    },
  { icon: QrCode,  label: 'Scan',      href: '/scan'                   },
  { icon: Grid3X3, label: 'More',      href: '/profile/wallet'         },
];

const CATEGORY_ICONS: Record<string, { icon: any; color: string; bg: string }> = {
  ride:        { icon: Car,    color: 'text-primary',     bg: 'bg-primary/10'     },
  food:        { icon: Pizza,  color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
  parcel:      { icon: Truck,  color: 'text-orange-500',  bg: 'bg-orange-500/10'  },
  bus:         { icon: Bus,    color: 'text-blue-500',    bg: 'bg-blue-500/10'    },
  handyman:    { icon: Wrench, color: 'text-purple-500',  bg: 'bg-purple-500/10'  },
  topup:       { icon: ArrowDown, color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
  credit:      { icon: ArrowDown, color: 'text-emerald-600', bg: 'bg-emerald-500/10' },
};

const safeDate = (val: any): Date | null => {
  if (!val) return null;
  if (typeof val.toDate === 'function') return val.toDate();
  if (val._seconds) return new Date(val._seconds * 1000);
  try { return new Date(val); } catch { return null; }
};

export function EataPaySection({ balance }: EataPaySectionProps) {
  const { user } = useUser();
  const firestore = useFirestore();
  const [hideBalance, setHideBalance] = useState(false);

  const txnQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'users', user.uid, 'transactions'), orderBy('transactionDate', 'desc'), limit(5));
  }, [firestore, user]);

  const { data: txns, isLoading } = useCollection<WalletTxn>(txnQuery);
  const transactions = useMemo(() => (txns || []).filter(t => t.id !== '_init'), [txns]);

  const formatBalance = (n: number) =>
    new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

  return (
    <section className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-700">
      {/* Header + Balance + Card row */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-black text-base uppercase tracking-tighter">EataPay Wallet</h3>
            <button
              type="button"
              onClick={() => setHideBalance(v => !v)}
              className="size-6 rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            >
              {hideBalance ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
          </div>
          <p className="text-foreground text-2xl font-black tracking-tighter leading-none">
            {hideBalance ? '••••••' : `XAF ${formatBalance(balance)}`}
          </p>
        </div>
        <Link href="/profile/wallet" className="shrink-0 text-[10px] font-black text-primary uppercase tracking-widest hover:underline">
          View all
        </Link>
      </div>

      {/* Virtual card preview */}
      <Link href="/profile/wallet" className="group block">
        <div className="relative h-24 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1a1a1a] via-[#2d2d2d] to-[#1a1a1a] shadow-xl active:scale-[0.99] transition-transform">
          <div className="absolute -top-6 -right-6 size-32 bg-primary/20 rounded-full blur-2xl" />
          <div className="absolute inset-0 p-4 flex items-center justify-between">
            <div>
              <p className="text-white/60 text-[9px] font-black uppercase tracking-widest">EataPay</p>
              <p className="text-white font-mono text-base font-black tracking-widest mt-1">•••• 4242</p>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="size-6 rounded-full bg-red-500/80" />
              <div className="size-6 rounded-full bg-orange-400/80 -ml-3" />
            </div>
          </div>
        </div>
      </Link>

      {/* Action buttons */}
      <div className="grid grid-cols-4 gap-2">
        {ACTIONS.map(({ icon: Icon, label, href }) => (
          <Link
            key={label}
            href={href}
            className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-2xl bg-card border border-border/50 hover:border-primary/30 hover:shadow-md active:scale-[0.97] transition-all"
          >
            <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Icon size={16} />
            </div>
            <span className="text-foreground text-[10px] font-black uppercase tracking-tight leading-none">{label}</span>
          </Link>
        ))}
      </div>

      {/* Recent transactions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h4 className="text-foreground text-sm font-black uppercase tracking-tighter">Recent Transactions</h4>
          <Link href="/profile/wallet" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline">View all</Link>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map(i => <div key={i} className="h-14 rounded-2xl bg-secondary animate-pulse" />)}
          </div>
        ) : transactions.length === 0 ? (
          <div className="p-6 rounded-2xl bg-secondary/30 text-center">
            <p className="text-[11px] font-black text-muted-foreground uppercase tracking-widest opacity-60">No transactions yet</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {transactions.map(txn => {
              const cat = (txn.category || '').toLowerCase();
              const isCredit = txn.type === 'credit' || (txn.amount ?? 0) > 0;
              const cfg = CATEGORY_ICONS[cat] || (isCredit ? CATEGORY_ICONS.credit : { icon: ArrowUp, color: 'text-foreground', bg: 'bg-secondary' });
              const Icon = cfg.icon;
              const date = safeDate(txn.transactionDate);
              const amount = Math.abs(txn.amount || 0);

              return (
                <div key={txn.id} className="flex items-center gap-3 p-3 rounded-2xl bg-card hover:bg-secondary/50 transition-colors">
                  <div className={cn('size-10 rounded-xl flex items-center justify-center shrink-0', cfg.bg, cfg.color)}>
                    <Icon size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground text-xs font-black tracking-tight truncate">{txn.description || cat || 'Transaction'}</p>
                    <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest">
                      {date ? formatDistanceToNowStrict(date, { addSuffix: true }) : '—'}
                    </p>
                  </div>
                  <p className={cn('text-xs font-black tracking-tight shrink-0', isCredit ? 'text-emerald-600' : 'text-foreground')}>
                    {isCredit ? '+' : '-'}XAF {amount.toLocaleString()}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
