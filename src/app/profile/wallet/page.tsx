'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useTheme } from 'next-themes';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import {
  doc,
  collection,
  query,
  orderBy,
  limit,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import {
  Bell,
  PlusCircle,
  Send,
  Download,
  Star,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  ChevronRight,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  ReceiptText,
  Wallet,
  TrendingUp,
  Sun,
  Moon,
  CheckCircle2,
  XCircle,
  Building2,
  Smartphone,
} from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import BottomNav from '@/components/bottom-nav';
import { redeemStarsAction } from '@/app/admin/admin-actions';
import { AnimatePresence, motion } from 'framer-motion';
import { SlideToConfirmButton } from '@/components/shadcn-space/button/button-28';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Tooltip as ReTooltip,
  XAxis,
} from 'recharts';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PaymentSheet } from '@/components/payments/PaymentSheet';

type Transaction = {
  id: string;
  userId: string;
  amount: number;
  type: 'payment' | 'credit' | 'debit' | 'redemption' | 'withdrawal' | 'transfer';
  status: 'pending' | 'processing' | 'completed' | 'success' | 'failed' | 'cancelled';
  transactionDate: any;
  details?: string;
  reason?: string;
  serviceType?: string;
  source?: 'wallet' | 'service' | 'boxo';
  method?: string;
};

type TxFilter = 'all' | 'deposits' | 'withdrawals' | 'transfers' | 'services' | 'boxo';

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000, 50000, 100000];

function SpendingChart({ transactions, isDark }: { transactions: Transaction[]; isDark: boolean }) {
  const data = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      const day = format(d, 'EEE');
      const spent = transactions
        .filter((t) => {
          if (!t.transactionDate?.toDate) return false;
          const td = t.transactionDate.toDate();
          return (
            format(td, 'yyyy-MM-dd') === format(d, 'yyyy-MM-dd') &&
            (t.type === 'payment' || t.type === 'debit' || t.type === 'withdrawal') &&
            (t.status === 'success' || t.status === 'completed')
          );
        })
        .reduce((s, t) => s + Math.abs(t.amount), 0);
      return { day, spent };
    });
  }, [transactions]);

  const total = data.reduce((s, d) => s + d.spent, 0);
  const tickColor = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(15,23,42,0.45)';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Spending Overview
          </p>
          <p className="mt-0.5 text-2xl font-black text-foreground">
            XAF {total.toLocaleString()}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            <TrendingUp size={12} /> 7-day activity
          </p>
        </div>
        <div className="rounded-full border border-border bg-muted/60 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-widest text-muted-foreground">
          7 Days
        </div>
      </div>
      <div className="h-24">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="day"
              tick={{ fill: tickColor, fontSize: 10, fontWeight: 700 }}
              axisLine={false}
              tickLine={false}
            />
            <ReTooltip
              contentStyle={{
                background: isDark ? '#18181b' : '#ffffff',
                border: '1px solid hsl(var(--border))',
                borderRadius: 12,
                padding: '6px 12px',
              }}
              itemStyle={{ color: 'hsl(var(--primary))', fontWeight: 800, fontSize: 12 }}
              formatter={(v: number) => [`XAF ${v.toLocaleString()}`, 'Spent']}
            />
            <Area
              type="monotone"
              dataKey="spent"
              stroke="hsl(var(--primary))"
              strokeWidth={2.5}
              fill="url(#spendGrad)"
              dot={{ fill: 'hsl(var(--primary))', r: 3, strokeWidth: 0 }}
              activeDot={{ r: 5, fill: 'hsl(var(--primary))', stroke: '#fff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function WalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { resolvedTheme, setTheme } = useTheme();
  const { activities } = useUserNotifications(user?.uid);

  const [mounted, setMounted] = useState(false);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [activeFilter, setActiveFilter] = useState<TxFilter>('all');

  // Top-Up Modal & Animation State
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState<number>(5000);
  const [creating, setCreating] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetRequestId, setSheetRequestId] = useState<string | null>(null);
  const [paymentOutcome, setPaymentOutcome] = useState<'confirmed' | 'cancelled' | null>(null);

  // Withdrawal Modal State (with mandatory reason)
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState<number>(0);
  const [withdrawMethod, setWithdrawMethod] = useState<'mtn_momo' | 'orange_money' | 'bank'>('mtn_momo');
  const [withdrawAccount, setWithdrawAccount] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  // Stars / redeem state
  const [isRedeeming, setIsRedeeming] = useState(false);
  const [showRedeem, setShowRedeem] = useState(false);
  const [starsToRedeem, setStarsToRedeem] = useState<number>(500);

  useEffect(() => {
    setMounted(true);
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored, 10));
  }, []);

  const isDark = mounted ? resolvedTheme === 'dark' : false;
  const toggleTheme = useCallback(() => {
    setTheme(isDark ? 'light' : 'dark');
  }, [isDark, setTheme]);

  const hasUnread = useMemo(
    () => activities.some((a) => a.timestamp.getTime() > lastReadTimestamp),
    [activities, lastReadTimestamp],
  );

  const walletRef = useMemoFirebase(
    () => (firestore && user ? doc(firestore, 'wallets', user.uid) : null),
    [firestore, user],
  );
  const transactionsQuery = useMemoFirebase(
    () =>
      firestore && user
        ? query(
            collection(firestore, 'users', user.uid, 'transactions'),
            orderBy('transactionDate', 'desc'),
            limit(40),
          )
        : null,
    [firestore, user],
  );

  const { data: walletData, isLoading: isWalletLoading } = useDoc<any>(walletRef);
  const { data: transactionsRaw, isLoading: areTransactionsLoading } =
    useCollection<Transaction>(transactionsQuery);
  const transactions = transactionsRaw ?? [];

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'deposits') return t.type === 'credit';
      if (activeFilter === 'withdrawals')
        return t.type === 'withdrawal' || (t.details || '').toLowerCase().includes('withdraw');
      if (activeFilter === 'transfers')
        return t.type === 'transfer' || (t.details || '').toLowerCase().includes('transfer');
      if (activeFilter === 'boxo')
        return t.source === 'boxo' || (t.serviceType || '').toLowerCase().includes('boxo');
      if (activeFilter === 'services')
        return t.type === 'payment' && t.source !== 'boxo';
      return true;
    });
  }, [transactions, activeFilter]);

  const balance = walletData?.balance ?? 0;
  const stars = walletData?.stars ?? walletData?.points ?? 0;

  const handleTopUpContinue = useCallback(async () => {
    if (!user || !firestore || creating || depositAmount < 100) return;
    setCreating(true);
    try {
      const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
        userId: user.uid,
        amount: Math.floor(depositAmount),
        type: 'TOPUP',
        status: 'PENDING',
        details: 'Wallet Deposit (EatPay)',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSheetRequestId(requestRef.id);
      setTopUpOpen(false);
      setSheetOpen(true);
    } catch {
      toast({
        variant: 'destructive',
        title: 'Top-up failed to start',
        description: 'Please try again.',
      });
    } finally {
      setCreating(false);
    }
  }, [user, firestore, creating, depositAmount, toast]);

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !firestore || withdrawing) return;
    if (withdrawAmount < 500 || withdrawAmount > balance) {
      toast({
        variant: 'destructive',
        title: 'Invalid withdrawal amount',
        description: 'Enter an amount between XAF 500 and your available balance.',
      });
      return;
    }
    if (!withdrawAccount.trim() || withdrawReason.trim().length < 3) {
      toast({
        variant: 'destructive',
        title: 'Missing details',
        description: 'Enter destination account/number and a clear withdrawal reason.',
      });
      return;
    }
    setWithdrawing(true);
    try {
      await addDoc(collection(firestore, 'users', user.uid, 'transactions'), {
        userId: user.uid,
        amount: -Math.floor(withdrawAmount),
        type: 'withdrawal',
        status: 'pending',
        details: `Withdrawal (${withdrawMethod.replace('_', ' ').toUpperCase()})`,
        reason: withdrawReason.trim(),
        method: withdrawAccount.trim(),
        transactionDate: serverTimestamp(),
      });
      setWithdrawOpen(false);
      setPaymentOutcome('confirmed');
      setWithdrawAmount(0);
      setWithdrawReason('');
      toast({
        title: 'Withdrawal requested',
        description: 'Your payout request has been logged for processing.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Withdrawal failed',
        description: 'Could not submit withdrawal request.',
      });
    } finally {
      setWithdrawing(false);
    }
  };

  const handleRedeemStars = async () => {
    if (!user) return;
    setIsRedeeming(true);
    const res = await redeemStarsAction(user.uid, starsToRedeem);
    if (res.success) {
      setPaymentOutcome('confirmed');
      toast({
        title: 'Stars redeemed!',
        description: `XAF ${(res as any).creditAmount?.toLocaleString()} added to wallet.`,
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'Redemption failed',
        description: (res as any).error,
      });
    }
    setIsRedeeming(false);
    setShowRedeem(false);
  };

  if (isUserLoading || isWalletLoading) return <LoadingSpinner />;
  if (!user) return null;

  const displayName = user.displayName || user.email?.split('@')[0] || 'User';

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-300">
      {/* Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border/70 bg-background/85 px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-3">
          <Avatar className="size-10 ring-2 ring-primary/30 ring-offset-2 ring-offset-background">
            <AvatarImage src={user.photoURL ?? undefined} />
            <AvatarFallback className="bg-primary/15 text-sm font-black text-primary">
              {displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              EatPay Wallet
            </p>
            <p className="text-sm font-extrabold text-foreground">
              Hello, {displayName.split(' ')[0]}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex size-10 items-center justify-center rounded-2xl border border-border bg-card text-foreground transition-colors hover:bg-accent"
          >
            {isDark ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} />}
          </button>
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="relative size-10 rounded-2xl border border-border bg-card hover:bg-accent"
          >
            <Link href="/user/notifications">
              <Bell size={18} />
              {hasUnread && (
                <span className="absolute right-2 top-2 size-2 animate-pulse rounded-full bg-primary" />
              )}
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pb-28 pt-5 sm:px-6">
        {/* Payment Outcome Banner Animation */}
        <AnimatePresence>
          {paymentOutcome && (
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              className={cn(
                'flex items-center justify-between rounded-2xl border p-4 shadow-lg',
                paymentOutcome === 'confirmed'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
              )}
            >
              <div className="flex items-center gap-3">
                {paymentOutcome === 'confirmed' ? (
                  <CheckCircle2 className="size-6 shrink-0 text-emerald-500" />
                ) : (
                  <XCircle className="size-6 shrink-0 text-rose-500" />
                )}
                <div>
                  <p className="text-sm font-extrabold">
                    {paymentOutcome === 'confirmed' ? 'Transaction Confirmed' : 'Payment Cancelled'}
                  </p>
                  <p className="text-xs opacity-80">
                    {paymentOutcome === 'confirmed'
                      ? 'Your ledger and transaction history have been updated.'
                      : 'No funds were deducted from your EatPay balance.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentOutcome(null)}
                className="rounded-lg p-1.5 hover:bg-black/10"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Balance Card (Theme-aware light & dark) */}
        <section className="relative overflow-hidden rounded-[2rem] border border-primary/20 bg-brand-gradient p-6 text-white shadow-glow-brand">
          <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-white/15 blur-3xl" />
          <div className="relative z-10">
            <div className="mb-1 flex items-center justify-between">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-white/75">
                Available Balance
              </p>
              <button
                type="button"
                onClick={() => setBalanceVisible((v) => !v)}
                className="rounded-full bg-white/15 p-1.5 text-white/80 hover:bg-white/25"
                aria-label={balanceVisible ? 'Hide balance' : 'Show balance'}
              >
                {balanceVisible ? <Eye size={14} /> : <EyeOff size={14} />}
              </button>
            </div>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
              {balanceVisible
                ? `XAF ${balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                : 'XAF ������'}
            </h1>
            <p className="mt-1 text-xs font-semibold text-white/75">
              � ${(balance * 0.00163).toFixed(2)} USD
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                <Wallet size={12} /> Primary XAF Account
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1 text-[11px] font-bold text-emerald-100">
                <ShieldCheck size={12} /> MariaDB Ledger Verified
              </span>
            </div>
          </div>
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-4 gap-2.5 sm:gap-3">
          {[
            {
              label: 'Deposit',
              icon: PlusCircle,
              action: () => {
                setDepositAmount(5000);
                setTopUpOpen(true);
              },
            },
            {
              label: 'Withdraw',
              icon: Download,
              action: () => setWithdrawOpen(true),
            },
            {
              label: 'Transfer',
              icon: Send,
              action: () => router.push('/profile/wallet/send'),
            },
            {
              label: 'Redeem',
              icon: Star,
              action: () => setShowRedeem(true),
            },
          ].map(({ label, icon: Icon, action }) => (
            <button
              key={label}
              type="button"
              onClick={action}
              className="group flex flex-col items-center gap-2 rounded-2xl border border-border bg-card p-3.5 shadow-sm transition-all hover:border-primary/40 hover:bg-primary/5 active:scale-95"
            >
              <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform group-hover:scale-105">
                <Icon size={20} />
              </div>
              <span className="text-xs font-extrabold text-foreground">{label}</span>
            </button>
          ))}
        </section>

        {/* EataPoints Card */}
        <section className="rounded-[1.5rem] border border-amber-500/25 bg-amber-500/10 p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="mb-1 flex items-center gap-1.5">
                <Star size={14} className="fill-amber-500 text-amber-500" />
                <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                  EataPoints Rewards
                </span>
              </div>
              <p className="text-2xl font-black text-foreground">{stars.toLocaleString()} pts</p>
              <p className="text-xs font-medium text-muted-foreground">100 points = 1 XAF</p>
            </div>
            <Button
              type="button"
              onClick={() => setShowRedeem(true)}
              className="rounded-xl bg-brand-gradient px-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm"
            >
              Redeem
            </Button>
          </div>
        </section>

        {/* Spending Chart */}
        <section className="rounded-[1.5rem] border border-border bg-card p-5 shadow-sm">
          <SpendingChart transactions={transactions} isDark={isDark} />
        </section>

        {/* Unified Transaction History (Deposits, Withdrawals, Transfers, Services, Boxo) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-muted-foreground">
              Transaction Ledger
            </p>
            <Link
              href="/profile/history"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-primary hover:underline"
            >
              Full History <ChevronRight size={14} />
            </Link>
          </div>

          {/* Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            {(
              [
                ['all', 'All'],
                ['deposits', 'Deposits'],
                ['withdrawals', 'Withdrawals'],
                ['transfers', 'Transfers'],
                ['services', 'Services'],
                ['boxo', 'Boxo Apps'],
              ] as Array<[TxFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveFilter(key)}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors',
                  activeFilter === key
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-[1.5rem] border border-border bg-card shadow-sm">
            {areTransactionsLoading ? (
              <div className="flex justify-center p-8">
                <Loader2 className="size-5 animate-spin text-primary" />
              </div>
            ) : filteredTransactions.length === 0 ? (
              <div className="p-8 text-center">
                <ReceiptText size={26} className="mx-auto mb-2 text-muted-foreground" />
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  No transactions in this category
                </p>
              </div>
            ) : (
              filteredTransactions.map((t) => {
                const isCredit = t.type === 'credit' || t.type === 'redemption';
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          'flex size-10 shrink-0 items-center justify-center rounded-2xl border',
                          isCredit
                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'border-primary/25 bg-primary/10 text-primary',
                        )}
                      >
                        {isCredit ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-foreground">
                          {t.details || t.serviceType || 'EatPay Transaction'}
                        </p>
                        {t.reason && (
                          <p className="truncate text-xs font-semibold text-amber-600 dark:text-amber-400">
                            Reason: {t.reason}
                          </p>
                        )}
                        <p className="truncate text-[11px] text-muted-foreground">
                          {t.method || t.serviceType || 'Wallet'} �{' '}
                          {t.transactionDate?.toDate
                            ? format(t.transactionDate.toDate(), 'MMM d, HH:mm')
                            : 'Recent'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={cn(
                          'text-sm font-black tabular-nums',
                          isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
                        )}
                      >
                        {isCredit ? '+' : '-'}XAF {Math.abs(t.amount).toLocaleString()}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        {t.status}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      <BottomNav />

      {/* Responsive Deposit / Add Money Modal (fits cleanly on all viewports) */}
      <Dialog open={topUpOpen} onOpenChange={setTopUpOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-[1.75rem] border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-6">
          <DialogTitle className="flex items-center justify-between text-lg font-black">
            <span>Deposit to EatPay</span>
          </DialogTitle>

          <div className="mt-3 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Amount (XAF)
              </label>
              <div className="flex items-center gap-2 rounded-2xl border border-border bg-muted/40 px-4 py-3 focus-within:border-primary">
                <span className="text-base font-black text-muted-foreground">XAF</span>
                <input
                  type="number"
                  min={100}
                  value={depositAmount || ''}
                  onChange={(e) => setDepositAmount(Math.max(0, Number(e.target.value)))}
                  placeholder="5000"
                  className="w-full bg-transparent text-2xl font-black text-foreground outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDepositAmount(amt)}
                  className={cn(
                    'rounded-xl border py-2.5 text-xs font-extrabold transition-all',
                    depositAmount === amt
                      ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                      : 'border-border bg-muted/30 text-foreground hover:border-primary/40',
                  )}
                >
                  {amt.toLocaleString()}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              Supports MTN MoMo, Orange Money, Visa, Mastercard & Maviance Smobilpay.
            </div>

            <SlideToConfirmButton
              label={
                depositAmount >= 100
                  ? `Slide to deposit XAF ${Math.floor(depositAmount).toLocaleString()}`
                  : 'Minimum XAF 100'
              }
              confirmedLabel="Launching checkout..."
              onConfirm={handleTopUpContinue}
              autoResetDelay={0}
              disabled={depositAmount < 100 || creating}
              className="h-13 w-full max-w-none border-border bg-muted text-foreground"
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Responsive Withdrawal Modal with Mandatory Reason */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-[1.75rem] border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-6">
          <DialogTitle className="text-lg font-black">Withdraw Funds</DialogTitle>
          <form onSubmit={handleWithdrawSubmit} className="mt-3 space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['mtn_momo', 'MTN MoMo', Smartphone],
                  ['orange_money', 'Orange', Smartphone],
                  ['bank', 'Bank', Building2],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setWithdrawMethod(id)}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-xs font-bold transition-colors',
                    withdrawMethod === id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-muted/30 text-muted-foreground',
                  )}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Amount (Available: XAF {balance.toLocaleString()})
              </label>
              <input
                type="number"
                min={500}
                max={balance}
                required
                value={withdrawAmount || ''}
                onChange={(e) => setWithdrawAmount(Math.max(0, Number(e.target.value)))}
                placeholder="Enter amount (min 500 XAF)"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-base font-bold text-foreground outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Phone Number / IBAN
              </label>
              <input
                type="text"
                required
                value={withdrawAccount}
                onChange={(e) => setWithdrawAccount(e.target.value)}
                placeholder="e.g. +237 670 000 000"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-semibold text-foreground outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Reason for Withdrawal (Required for Ledger Audit)
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="e.g. Personal expense, Vendor settlement..."
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-semibold text-foreground outline-none focus:border-primary"
              />
            </div>

            <Button
              type="submit"
              disabled={withdrawing}
              className="h-12 w-full rounded-xl bg-brand-gradient font-extrabold text-white"
            >
              {withdrawing ? 'Submitting...' : 'Confirm Withdrawal'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Redeem Stars Modal (Theme-aware) */}
      <Dialog open={showRedeem} onOpenChange={setShowRedeem}>
        <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-[1.75rem] border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-6">
          <DialogTitle className="flex items-center gap-2 text-lg font-black">
            <Star size={18} className="fill-amber-500 text-amber-500" />
            <span>Redeem EataPoints</span>
          </DialogTitle>
          <div className="mt-3 space-y-4">
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4">
              <p className="text-xs font-bold uppercase text-muted-foreground">Available Points</p>
              <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {stars.toLocaleString()} pts
              </p>
            </div>
            <input
              type="number"
              value={starsToRedeem || ''}
              min={100}
              step={100}
              onChange={(e) => setStarsToRedeem(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-center text-xl font-black text-foreground outline-none focus:border-primary"
            />
            <div className="grid grid-cols-4 gap-2">
              {[100, 500, 1000, 2000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setStarsToRedeem(v)}
                  className={cn(
                    'rounded-xl border py-2 text-xs font-bold',
                    starsToRedeem === v
                      ? 'border-amber-500 bg-amber-500 text-white'
                      : 'border-border bg-muted/40 text-foreground',
                  )}
                >
                  {v}
                </button>
              ))}
            </div>
            <Button
              type="button"
              onClick={handleRedeemStars}
              disabled={isRedeeming || starsToRedeem < 100 || starsToRedeem > stars}
              className="h-12 w-full rounded-xl bg-amber-500 font-extrabold text-white hover:bg-amber-600"
            >
              {isRedeeming
                ? 'Redeeming...'
                : `Redeem for XAF ${Math.floor(starsToRedeem / 100).toLocaleString()}`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {sheetRequestId && (
        <PaymentSheet
          open={sheetOpen}
          onOpenChange={(open) => {
            setSheetOpen(open);
            if (!open && !paymentOutcome) {
              setPaymentOutcome('cancelled');
            }
          }}
          amount={Math.floor(depositAmount)}
          paymentRequestId={sheetRequestId}
          walletBalance={Math.floor(balance)}
          onSuccess={() => {
            setPaymentOutcome('confirmed');
            toast({
              title: 'Deposit confirmed',
              description: 'Your EatPay balance has been updated.',
            });
          }}
        />
      )}
    </div>
  );
}