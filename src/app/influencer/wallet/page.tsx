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
import TransactionLedger from '@/components/shared/transaction-ledger';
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

                    <TransactionLedger uid={user!.uid} />
                </section>
            </main>
        </div>
    );
}
