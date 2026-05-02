'use client';

import React, { useMemo, useState } from 'react';
import { useUser, useDoc, useCollection, useMemoFirebase, useFirestore } from '@/firebase';
import { doc, collection, query, orderBy, limit, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
    Wallet, TrendingUp, ArrowRight, ShieldCheck, ArrowDownLeft, ArrowUpRight,
    ReceiptText, Loader2, CheckCircle2, Clock, AlertTriangle, Sun, Moon,
    DollarSign, BarChart2, Gift, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCreatorTheme } from '@/components/creators/theme-context';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';

type WalletData = { balance: number; points: number };
type Transaction = {
    id: string; amount: number; influencerYield?: number;
    type: string; details: string; transactionDate: any; status: string;
};
type Payout = { id: string; amount: number; status: string; createdAt: any; paidAt?: any };

const STATUS_CFG: Record<string, { icon: React.ElementType; label: string; cls: string }> = {
    success:    { icon: CheckCircle2,  label: 'Success',    cls: 'text-emerald-400' },
    completed:  { icon: CheckCircle2,  label: 'Completed',  cls: 'text-emerald-400' },
    paid:       { icon: CheckCircle2,  label: 'Paid',       cls: 'text-emerald-400' },
    pending:    { icon: Clock,         label: 'Pending',    cls: 'text-amber-400' },
    processing: { icon: Clock,         label: 'Processing', cls: 'text-amber-400' },
    failed:     { icon: AlertTriangle, label: 'Failed',     cls: 'text-red-400' },
};

export default function EarningsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { isDark, toggleTheme } = useCreatorTheme();
    const [tab, setTab] = useState<'transactions' | 'payouts'>('transactions');

    const walletRef    = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets',       user.uid) : null, [firestore, user]);
    const statsRef     = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'creator_stats', user.uid) : null, [firestore, user]);
    const txQ          = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'transactions'), where('userId', '==', user.uid), orderBy('transactionDate', 'desc'), limit(30)) : null, [firestore, user]);
    const payoutsQ     = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, `creator_payouts/${user.uid}/history`), orderBy('createdAt', 'desc'), limit(20)) : null, [user, firestore]);

    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
    const { data: stats }  = useDoc<any>(statsRef);
    const { data: transactions, isLoading: areTxLoading } = useCollection<Transaction>(txQ);
    const { data: payouts, isLoading: arePayoutsLoading } = useCollection<Payout>(payoutsQ);

    const creditTx    = useMemo(() => (transactions || []).filter(t => t.type === 'credit' && (t.status === 'success' || t.status === 'completed')), [transactions]);
    const totalEarned = useMemo(() => creditTx.reduce((s, t) => s + (t.influencerYield || t.amount || 0), 0), [creditTx]);

    const trendData = stats?.earningsTrend ?? Array.from({ length: 7 }, (_, i) => ({ day: i, amount: 0 }));

    if (isUserLoading || isWalletLoading) return <LoadingSpinner />;
    if (!user) return null;

    /* ── Theme ── */
    const bg    = isDark ? 'bg-[#070707]'         : 'bg-[#f2f2f2]';
    const card  = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const card2 = isDark ? 'bg-[#141414] border-white/[0.07]' : 'bg-gray-50 border-gray-200';
    const txt   = isDark ? 'text-white'            : 'text-gray-900';
    const sub   = isDark ? 'text-white/50'         : 'text-gray-500';
    const sub2  = isDark ? 'text-white/25'         : 'text-gray-400';
    const div   = isDark ? 'divide-white/[0.05]'   : 'divide-gray-100';

    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>

            {/* Header */}
            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4 flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <div>
                    <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Creators Hub</p>
                    <h1 className={cn('text-xl font-black mt-0.5', txt)}>Earnings</h1>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={toggleTheme}
                        className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                            isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                        {isDark ? <Sun size={15} /> : <Moon size={15} />}
                    </button>
                    <div className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-full border',
                        isDark ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-emerald-50 border-emerald-200')}>
                        <ShieldCheck size={11} className="text-emerald-400" />
                        <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">Secure</span>
                    </div>
                </div>
            </header>

            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">

                {/* Hero balance card */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                    className={cn('relative overflow-hidden rounded-3xl border p-7', card)}>
                    <div className="absolute inset-0 bg-gradient-to-br from-[#f20d0d]/8 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute -top-12 -right-12 size-48 rounded-full bg-[#f20d0d]/10 blur-3xl pointer-events-none" />
                    <div className="relative z-10">
                        <p className={cn('text-[10px] font-black uppercase tracking-[0.4em] mb-1', sub)}>Withdrawable Balance</p>
                        <div className="flex items-baseline gap-2 mb-1">
                            <span className="text-[#f20d0d] text-lg font-black">FCFA</span>
                            <span className={cn('text-5xl font-black tracking-tight leading-none', txt)}>
                                {(wallet?.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                        </div>
                        <p className={cn('text-[11px] font-bold mb-5', sub)}>All-time earned: FCFA {totalEarned.toLocaleString()}</p>

                        {/* Mini chart */}
                        <div className="h-14 mb-5">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={trendData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="earningsHeroGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%"  stopColor="#f20d0d" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#f20d0d" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <Area type="monotone" dataKey="amount" stroke="#f20d0d" strokeWidth={2} fill="url(#earningsHeroGrad)" dot={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3">
                            <button onClick={() => router.push('/payout/request')}
                                disabled={!wallet?.balance || wallet.balance < 500}
                                className="flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#f20d0d] hover:bg-[#d40b0b] text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-[#f20d0d]/25">
                                Request Payout <ArrowRight size={15} />
                            </button>
                            <Link href="/creators/campaigns"
                                className={cn('flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation border',
                                    isDark ? 'bg-white/5 border-white/10 text-white hover:bg-white/10' : 'bg-gray-100 border-gray-200 text-gray-700 hover:bg-gray-200')}>
                                View Campaigns <TrendingUp size={14} />
                            </Link>
                        </div>
                    </div>
                </motion.div>

                {/* Stat row */}
                <div className="grid grid-cols-3 gap-3">
                    {[
                        { label: 'Total Earned',  value: `${totalEarned >= 1000 ? (totalEarned/1000).toFixed(0)+'K' : totalEarned} FCFA`, icon: DollarSign },
                        { label: 'EataPoints',    value: (wallet?.points || 0).toLocaleString(),                 icon: Gift },
                        { label: 'Transactions',  value: (transactions?.length || 0).toString(),                 icon: BarChart2 },
                    ].map(({ label, value, icon: Icon }, i) => (
                        <motion.div key={label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                            className={cn('rounded-2xl border p-4', card)}>
                            <Icon size={14} className="text-[#f20d0d] mb-2" />
                            <p className={cn('text-base font-black leading-none', txt)}>{value}</p>
                            <p className={cn('text-[9px] font-bold uppercase tracking-widest mt-1', sub)}>{label}</p>
                        </motion.div>
                    ))}
                </div>

                {/* Tabs */}
                <div className={cn('flex rounded-xl border p-1', card, isDark ? 'border-white/[0.07]' : 'border-gray-200')}>
                    {(['transactions', 'payouts'] as const).map(t => (
                        <button key={t} onClick={() => setTab(t)}
                            className={cn('flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all',
                                tab === t ? 'bg-[#f20d0d] text-white shadow-lg shadow-[#f20d0d]/20'
                                    : isDark ? 'text-white/40 hover:text-white' : 'text-gray-400 hover:text-gray-700')}>
                            {t === 'transactions' ? 'Transaction History' : 'Payout History'}
                        </button>
                    ))}
                </div>

                {/* Transaction History */}
                {tab === 'transactions' && (
                    <div className={cn('rounded-2xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                        {areTxLoading ? (
                            <div className="flex justify-center p-8"><Loader2 className="animate-spin size-5 text-[#f20d0d]" /></div>
                        ) : !transactions?.length ? (
                            <div className="p-12 flex flex-col items-center gap-3 text-center">
                                <ReceiptText size={24} className={sub} />
                                <p className={cn('text-sm font-black', sub)}>No transactions yet</p>
                                <p className={cn('text-[11px]', sub2)}>Transactions will appear here once you start earning</p>
                            </div>
                        ) : (
                            transactions.slice(0, 20).map(tx => {
                                const isCredit = tx.type === 'credit';
                                const cfg = STATUS_CFG[tx.status] ?? STATUS_CFG.pending;
                                const StatusIcon = cfg.icon;
                                return (
                                    <div key={tx.id} className={cn('flex items-center gap-3 px-4 py-3.5 transition-colors',
                                        isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-gray-50')}>
                                        <div className={cn('size-10 rounded-2xl flex items-center justify-center shrink-0 border',
                                            isCredit ? 'bg-[#f20d0d]/10 border-[#f20d0d]/20' : isDark ? 'bg-white/5 border-white/10' : 'bg-gray-100 border-gray-200')}>
                                            {isCredit
                                                ? <ArrowDownLeft size={14} className="text-[#f20d0d]" />
                                                : <ArrowUpRight size={14} className={sub} />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={cn('text-[13px] font-black truncate', txt)}>{tx.details || (isCredit ? 'Yield Credit' : 'Payment')}</p>
                                            <p className={cn('text-[10px] mt-0.5', sub2)}>
                                                {tx.transactionDate?.toDate ? format(tx.transactionDate.toDate(), 'MMM d, hh:mm aa') : ''}
                                            </p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className={cn('text-[13px] font-black', isCredit ? 'text-[#f20d0d]' : sub)}>
                                                {isCredit ? '+' : '-'}FCFA {Math.abs(tx.influencerYield || tx.amount || 0).toLocaleString()}
                                            </p>
                                            <div className={cn('flex items-center justify-end gap-1 mt-0.5', cfg.cls)}>
                                                <StatusIcon size={10} />
                                                <span className="text-[9px] font-black uppercase tracking-widest">{cfg.label}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}

                {/* Payout History */}
                {tab === 'payouts' && (
                    <div className={cn('rounded-2xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                        {arePayoutsLoading ? (
                            <div className="flex justify-center p-8"><Loader2 className="animate-spin size-5 text-[#f20d0d]" /></div>
                        ) : !payouts?.length ? (
                            <div className="p-12 flex flex-col items-center gap-3 text-center">
                                <Wallet size={24} className={sub} />
                                <p className={cn('text-sm font-black', sub)}>No payouts yet</p>
                                <p className={cn('text-[11px]', sub2)}>Your payout history will appear here</p>
                                <button onClick={() => router.push('/payout/request')}
                                    className="mt-2 px-5 py-2.5 rounded-xl bg-[#f20d0d] text-white text-xs font-black uppercase tracking-widest hover:bg-[#d40b0b] transition-colors">
                                    Request First Payout
                                </button>
                            </div>
                        ) : (
                            payouts.map(p => {
                                const cfg = STATUS_CFG[p.status] ?? STATUS_CFG.pending;
                                const StatusIcon = cfg.icon;
                                return (
                                    <div key={p.id} className={cn('flex items-center gap-3 px-4 py-3.5 transition-colors',
                                        isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-gray-50')}>
                                        <div className="size-10 rounded-2xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center shrink-0">
                                            <Wallet size={14} className="text-[#f20d0d]" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={cn('text-[13px] font-black', txt)}>Payout Request</p>
                                            <p className={cn('text-[10px] mt-0.5', sub2)}>
                                                {p.createdAt?.seconds ? format(new Date(p.createdAt.seconds * 1000), 'MMM d, yyyy') : '—'}
                                            </p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className={cn('text-[13px] font-black', txt)}>FCFA {p.amount.toLocaleString()}</p>
                                            <div className={cn('flex items-center justify-end gap-1 mt-0.5', cfg.cls)}>
                                                <StatusIcon size={10} />
                                                <span className="text-[9px] font-black uppercase tracking-widest">{cfg.label}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}

                <div className={cn('flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest', isDark ? 'text-white/15' : 'text-gray-300')}>
                    <ShieldCheck size={10} /> EataPay Yield Ledger · End-to-end encrypted
                </div>
            </div>
        </div>
    );
}
