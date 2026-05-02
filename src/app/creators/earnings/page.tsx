'use client';

import React, { useMemo } from 'react';
import { useUser, useDoc, useCollection, useMemoFirebase, useFirestore } from '@/firebase';
import { doc, collection, query, orderBy, limit, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
    Wallet, TrendingUp, ArrowRight, ShieldCheck, ArrowDownLeft, ArrowUpRight,
    ReceiptText, Loader2, CheckCircle2, Clock, AlertTriangle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type WalletData = { balance: number; points: number };
type Transaction = {
    id: string; amount: number; influencerYield?: number;
    type: string; details: string; transactionDate: any; status: string;
};

const STATUS_CONFIG: Record<string, { icon: React.ElementType; label: string; cls: string }> = {
    success:    { icon: CheckCircle2,  label: 'Success',    cls: 'text-emerald-400' },
    completed:  { icon: CheckCircle2,  label: 'Completed',  cls: 'text-emerald-400' },
    pending:    { icon: Clock,         label: 'Pending',    cls: 'text-amber-400' },
    processing: { icon: Clock,         label: 'Processing', cls: 'text-amber-400' },
    failed:     { icon: AlertTriangle, label: 'Failed',     cls: 'text-red-400' },
};

export default function EarningsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();

    const walletRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'wallets', user.uid) : null,
        [firestore, user]);

    const transactionsQuery = useMemoFirebase(() =>
        (firestore && user) ? query(
            collection(firestore, 'transactions'),
            where('userId', '==', user.uid),
            orderBy('transactionDate', 'desc'),
            limit(30)
        ) : null,
        [firestore, user]);

    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
    const { data: transactions, isLoading: areTxLoading } = useCollection<Transaction>(transactionsQuery);

    const creditTx = useMemo(() => (transactions || []).filter(t => t.type === 'credit' && (t.status === 'success' || t.status === 'completed')), [transactions]);
    const totalEarned = useMemo(() => creditTx.reduce((s, t) => s + (t.influencerYield || t.amount || 0), 0), [creditTx]);

    if (isUserLoading || isWalletLoading) return <LoadingSpinner />;
    if (!user) return null;

    return (
        <div className="min-h-screen bg-[#070707] text-white pb-32 lg:pb-10">

            {/* ─── HEADER ─── */}
            <header className="sticky top-0 z-30 bg-[#070707]/80 backdrop-blur-xl border-b border-white/[0.06] px-5 md:px-8 py-4 flex items-center justify-between">
                <div>
                    <p className="text-[10px] font-black text-fuchsia-400 uppercase tracking-[0.3em]">Creator Studio</p>
                    <h1 className="text-xl font-black text-white mt-0.5">Earnings</h1>
                </div>
                <Badge variant="outline" className="h-9 px-4 rounded-xl font-black text-[9px] uppercase tracking-[0.2em] bg-transparent border-fuchsia-500/20 text-fuchsia-400">
                    <ShieldCheck size={12} className="mr-1.5 animate-pulse" /> Secure
                </Badge>
            </header>

            <div className="max-w-4xl mx-auto px-5 md:px-8 py-6 space-y-6">

                {/* ─── HERO BALANCE CARD ─── */}
                <div className="relative overflow-hidden rounded-3xl p-7 md:p-10 bg-gradient-to-br from-[#1a0030] via-[#14002a] to-[#070707] border border-fuchsia-900/30 shadow-2xl">
                    <div className="absolute -top-16 -right-16 size-64 rounded-full bg-fuchsia-500/15 blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-8 -left-8 size-40 rounded-full bg-pink-600/10 blur-2xl pointer-events-none" />
                    <div className="relative z-10">
                        <p className="text-[10px] font-black text-fuchsia-400/60 uppercase tracking-[0.4em] mb-1">Withdrawable Balance</p>
                        <div className="flex items-baseline gap-2 mb-1">
                            <span className="text-fuchsia-400 text-xl font-black">XAF</span>
                            <span className="text-5xl md:text-6xl font-black text-white tracking-tight leading-none">
                                {(wallet?.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                        </div>
                        <p className="text-[11px] text-white/30 font-bold mb-6">All-time earned: XAF {totalEarned.toLocaleString()}</p>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <button
                                onClick={() => router.push('/payout/request')}
                                disabled={!wallet?.balance || wallet.balance < 500}
                                className="flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-fuchsia-500/25 hover:opacity-90">
                                Process Settlement <ArrowRight size={16} />
                            </button>
                            <Link href="/creators/campaigns"
                                className="flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-white/5 border border-white/10 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation hover:bg-white/10">
                                View Campaigns <TrendingUp size={14} />
                            </Link>
                        </div>
                    </div>
                </div>

                {/* ─── STAT ROW ─── */}
                <div className="grid grid-cols-3 gap-4">
                    {[
                        { label: 'Total Earned',   value: `XAF ${totalEarned.toLocaleString()}`, color: 'fuchsia' },
                        { label: 'Points',         value: (wallet?.points || 0).toLocaleString(), color: 'amber' },
                        { label: 'Transactions',   value: (transactions?.length || 0).toString(), color: 'blue' },
                    ].map(({ label, value, color }) => (
                        <div key={label} className="rounded-2xl bg-[#111] border border-white/[0.07] p-4">
                            <p className="text-lg font-black text-white leading-none mb-1">{value}</p>
                            <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest">{label}</p>
                        </div>
                    ))}
                </div>

                {/* ─── TRANSACTION HISTORY ─── */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-[10px] font-black text-white/30 uppercase tracking-[0.3em]">Transaction History</p>
                        <Link href="/profile/history"
                            className="text-[10px] font-black text-fuchsia-400 hover:text-fuchsia-300 transition-colors uppercase tracking-widest">
                            Full History →
                        </Link>
                    </div>

                    <div className="rounded-2xl bg-[#0e0e0e] border border-white/[0.07] overflow-hidden divide-y divide-white/[0.05]">
                        {areTxLoading ? (
                            <div className="flex justify-center p-8"><Loader2 className="animate-spin size-5 text-fuchsia-500" /></div>
                        ) : !transactions?.length ? (
                            <div className="p-10 flex flex-col items-center gap-3 text-center">
                                <ReceiptText size={24} className="text-white/20" />
                                <p className="text-sm font-black text-white/30">No transactions yet</p>
                            </div>
                        ) : (
                            transactions.slice(0, 20).map(tx => {
                                const isCredit = tx.type === 'credit';
                                const cfg = STATUS_CONFIG[tx.status] ?? STATUS_CONFIG.pending;
                                const StatusIcon = cfg.icon;
                                return (
                                    <div key={tx.id} className="flex items-center gap-3 px-4 py-3.5 hover:bg-white/[0.02] transition-colors">
                                        <div className={cn('size-10 rounded-2xl flex items-center justify-center shrink-0 border',
                                            isCredit ? 'bg-fuchsia-500/10 border-fuchsia-500/20' : 'bg-white/5 border-white/10')}>
                                            {isCredit
                                                ? <ArrowDownLeft size={14} className="text-fuchsia-400" />
                                                : <ArrowUpRight size={14} className="text-white/30" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-[13px] font-black text-white truncate">{tx.details || (isCredit ? 'Yield Credit' : 'Payment')}</p>
                                            <p className="text-[10px] text-white/30 mt-0.5">
                                                {tx.transactionDate?.toDate ? format(tx.transactionDate.toDate(), 'MMM d, hh:mm aa') : ''}
                                            </p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className={cn('text-[13px] font-black', isCredit ? 'text-fuchsia-400' : 'text-white/50')}>
                                                {isCredit ? '+' : '-'}XAF {Math.abs(tx.influencerYield || tx.amount || 0).toLocaleString()}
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
                </div>

                {/* Security */}
                <div className="flex items-center justify-center gap-2 text-[9px] font-black text-white/15 uppercase tracking-widest">
                    <ShieldCheck size={10} /> EataPay Yield Ledger · End-to-end encrypted
                </div>
            </div>
        </div>
    );
}
