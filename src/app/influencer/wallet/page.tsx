'use client';

/**
 * @fileOverview Influencer Yield Ledger.
 * High-fidelity financial node for tracking redemption yields and payouts.
 * Synchronized with the root transactions collection for 65/35 split auditing.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useDoc, useCollection, useMemoFirebase, useFirestore, useAuth } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter, usePathname } from 'next/navigation';
import { doc, collection, query, orderBy, limit, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { 
    ArrowLeft, 
    Wallet, 
    TrendingUp, 
    Clock, 
    CheckCircle2, 
    Zap, 
    Bell, 
    ChevronRight,
    Activity,
    ShieldCheck,
    ArrowUpRight,
    ArrowRight,
    Receipt,
    Star,
    Banknote,
    Bolt
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import Link from 'next/link';

type WalletData = {
    balance: number;
    points: number;
};

type Transaction = {
    id: string;
    amount: number;
    influencerYield?: number;
    type: string;
    details: string;
    transactionDate: any;
    status: string;
    promoId?: string;
};

export default function InfluencerWalletPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();

    const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
    
    // Query root transactions where influencerId matches
    const transactionsQuery = useMemoFirebase(() => (firestore && user) ? query(
        collection(firestore, 'transactions'), 
        where('influencerId', '==', user.uid),
        orderBy('transactionDate', 'desc'), 
        limit(20)
    ) : null, [firestore, user]);
    
    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
    const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

    if (isUserLoading || isWalletLoading || areTransactionsLoading) return <LoadingSpinner />;
    if (!user) return null;

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground font-display selection:bg-primary selection:text-white transition-colors duration-700 pb-40 text-foreground">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataPay Hub</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Yield Ledger</h1>
                    </div>
                </div>
                <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2 animate-pulse" /> Secure Terminal
                </Badge>
            </header>

            <main className="max-w-5xl mx-auto w-full p-6 md:p-10 lg:p-12 space-y-12">
                <section className="p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-primary to-black text-white shadow-2xl relative overflow-hidden group">
                    <div className="absolute -right-10 -top-10 size-64 bg-primary/10 rounded-full blur-[80px] group-hover:scale-110 transition-transform duration-1000"></div>
                    <div className="relative z-10 space-y-1">
                        <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Withdrawable Yield</p>
                        <div className="flex items-baseline gap-3">
                            <span className="text-primary text-xl font-black italic">₣</span>
                            <h2 className="text-6xl md:text-7xl font-black tracking-tighter leading-none">
                                {wallet?.balance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}
                            </h2>
                        </div>
                        <div className="pt-8 flex flex-col sm:flex-row gap-4">
                            <Button 
                                onClick={() => router.push('/payout/request')}
                                disabled={!wallet?.balance || wallet.balance < 500}
                                className="h-16 px-10 rounded-2xl bg-white text-primary hover:bg-slate-100 font-black uppercase tracking-[0.2em] text-[11px] shadow-xl group/btn"
                            >
                                Process Settlement
                                <ArrowRight size={18} className="ml-2 transition-transform group-hover/btn:translate-x-1" />
                            </Button>
                        </div>
                    </div>
                </section>

                <section className="space-y-8">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-3xl font-black uppercase tracking-tighter">Yield Sync</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">Real-time reward audit</p>
                        </div>
                    </div>

                    <div className="flex flex-col gap-4">
                        {transactions?.filter(t => t.id !== '_init').map((tx) => (
                            <div key={tx.id} className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 group shadow-sm active:scale-[0.98]">
                                <div className="flex items-center gap-5">
                                    <div className={cn(
                                        "size-14 rounded-2xl flex items-center justify-center border transition-all duration-500 group-hover:scale-110",
                                        (tx.type === 'credit' || tx.type === 'promo_reward_split') ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-red-500/10 text-red-500 border-red-500/20"
                                    )}>
                                        <TrendingUp size={24} />
                                    </div>
                                    <div>
                                        <p className="font-black text-sm uppercase tracking-tight text-foreground">{tx.details || (tx.type === 'promo_reward_split' ? 'Campaign Reward' : 'Adjustment')}</p>
                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{tx.transactionDate ? format(tx.transactionDate.toDate(), 'MMM d, p') : 'Processing'}</p>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <p className="text-lg font-black text-green-500 tracking-tighter leading-none">+₣{(tx.influencerYield || tx.amount).toLocaleString()}</p>
                                    <Badge variant="outline" className="text-[8px] font-black uppercase border-none opacity-40 mt-2">Verified Yield</Badge>
                                </div>
                            </div>
                        ))}
                        {(!transactions || transactions.filter(t => t.id !== '_init').length === 0) && (
                            <div className="py-24 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 flex flex-col items-center justify-center gap-6">
                                <Receipt size={48} className="text-muted-foreground mb-6" />
                                <div className="space-y-1">
                                    <h4 className="text-lg font-black uppercase tracking-tighter text-foreground">Ledger Quiescent</h4>
                                    <p className="text-[10px] font-black uppercase tracking-widest">No yield nodes synchronized in current cycle.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            </main>
        </div>
    );
}
