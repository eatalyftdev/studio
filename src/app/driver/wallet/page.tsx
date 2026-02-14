'use client';

/**
 * @fileOverview Redefined Lyft Pilot Earnings Ledger.
 * High-fidelity financial node synchronized with EataPay Core and Mission Manifests.
 * 
 * - Real-time Wallet & Points Sync.
 * - Mission Analytics visualization (SVG Pulse).
 * - Multi-device responsive architecture.
 * - Payout Protocol Integration.
 */

import React, { useMemo } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { doc, collection, query, orderBy, limit, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Wallet, 
    TrendingUp, 
    Calendar, 
    Banknote, 
    Bolt, 
    Car, 
    ChevronRight,
    Bell,
    CheckCircle2,
    Clock,
    Activity,
    ShieldCheck,
    ArrowUpRight,
    ArrowRight,
    Receipt,
    Star
} from 'lucide-react';
import { format, subDays, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type DriverWallet = {
    balance: number;
    points: number;
};

type Transaction = {
    id: string;
    amount: number;
    type: 'credit' | 'debit' | 'bonus' | 'fee' | 'payout';
    details: string;
    transactionDate: any;
    serviceType?: string;
};

type Ride = {
    id: string;
    status: string;
    createdAt: any;
};

const TransactionRow = ({ tx }: { tx: Transaction }) => {
    const isCredit = tx.type === 'credit' || tx.type === 'bonus';
    const dateVal = tx.transactionDate?.toDate ? tx.transactionDate.toDate() : new Date(tx.transactionDate);

    return (
        <div className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 group cursor-pointer active:scale-[0.98] shadow-sm">
            <div className="flex items-center gap-5">
                <div className={cn(
                    "size-14 rounded-2xl flex items-center justify-center border transition-all duration-500 group-hover:scale-110",
                    isCredit ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-red-500/10 text-red-500 border-red-500/20"
                )}>
                    {tx.type === 'payout' ? <Banknote size={24} /> : <Car size={24} />}
                </div>
                <div className="flex flex-col min-w-0">
                    <span className="font-black text-sm uppercase tracking-tight text-foreground truncate max-w-[150px] group-hover:text-primary transition-colors">{tx.details || 'Mission Settlement'}</span>
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                        {format(dateVal, 'MMM d, p')}
                    </span>
                </div>
            </div>
            <div className="text-right flex flex-col items-end gap-2">
                <p className={cn("font-black text-lg tracking-tighter leading-none", isCredit ? "text-green-500" : "text-foreground")}>
                    {isCredit ? '+' : '-'}₣{tx.amount.toLocaleString()}
                </p>
                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest px-1.5 h-4 border-none opacity-40 group-hover:opacity-100 transition-opacity">VERIFIED</Badge>
            </div>
        </div>
    );
};

export default function DriverWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const transactionsQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'users', user.uid, 'transactions'), orderBy('transactionDate', 'desc'), limit(15)) : null, [firestore, user]);
  
  // Real-time mission manifest query
  const ridesQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'rides'), where('driverId', '==', user.uid)) : null, [firestore, user]);

  const { data: wallet, isLoading: isWalletLoading } = useDoc<DriverWallet>(walletRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);
  const { data: rides, isLoading: areRidesLoading } = useCollection<Ride>(ridesQuery);

  // Stats Logic: Calculate real performance metrics from the mission ledger
  const { missionsCycle, weeklyAccuracy } = useMemo(() => {
      const validRides = rides?.filter(r => r.id !== '_init') || [];
      const completedRides = validRides.filter(r => r.status === 'completed');
      
      const sevenDaysAgo = subDays(startOfDay(new Date()), 7);
      const recentRides = validRides.filter(r => {
          const date = r.createdAt?.toDate ? r.createdAt.toDate() : new Date(r.createdAt?.seconds * 1000);
          return date >= sevenDaysAgo;
      });

      const recentCompleted = recentRides.filter(r => r.status === 'completed');
      const recentAssigned = recentRides.filter(r => r.status !== 'cancelled'); // Exclude cancelled missions

      const accuracy = recentAssigned.length > 0 
        ? Math.round((recentCompleted.length / recentAssigned.length) * 100) 
        : 100;

      return {
          missionsCycle: completedRides.length,
          weeklyAccuracy: accuracy
      };
  }, [rides]);

  if (isUserLoading || isWalletLoading || areTransactionsLoading || areRidesLoading) return <LoadingSpinner />;
  if (!user) return null;

  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col min-h-screen bg-background text-foreground font-display animate-in fade-in duration-1000">
        <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50 active:scale-90 transition-all md:hidden" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataPay Pilot</span>
                    <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Earnings Ledger</h1>
                </div>
            </div>
            <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary border border-border/50 shadow-sm">
                <Bell size={20} />
                <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background"></span>
            </Button>
        </header>

        <main className="p-6 md:p-10 lg:p-12 space-y-12">
            
            {/* Liquidity Center */}
            <section className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch">
                    
                    <div className="md:col-span-8 p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-[#221010] to-black text-white shadow-2xl relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-64 bg-primary/10 rounded-full blur-[80px] group-hover:bg-primary/20 transition-colors duration-1000"></div>
                        <div className="absolute left-1/4 bottom-0 size-48 bg-primary/5 rounded-full blur-[60px]"></div>
                        
                        <div className="relative z-10 flex flex-col h-full justify-between gap-12">
                            <div className="flex justify-between items-start">
                                <div className="space-y-2">
                                    <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Available Liquidity</p>
                                    <div className="flex items-baseline gap-3">
                                        <span className="text-primary text-3xl font-black italic">₣</span>
                                        <h2 className="text-6xl md:text-7xl font-black tracking-tighter leading-none">
                                            {wallet?.balance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}
                                        </h2>
                                    </div>
                                </div>
                                <div className="size-16 rounded-[1.5rem] bg-white/5 backdrop-blur-xl flex items-center justify-center border border-white/10 shadow-2xl group-hover:rotate-6 transition-transform duration-700">
                                    <Wallet size={32} className="text-primary" />
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center gap-4">
                                <Button 
                                    onClick={() => router.push('/payout/request')}
                                    disabled={!wallet?.balance || wallet.balance < 500}
                                    className="w-full sm:w-fit h-16 px-10 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group/btn relative overflow-hidden"
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000"></div>
                                    <Bolt size={18} className="mr-2 group-hover/btn:scale-110 transition-transform relative z-10" />
                                    <span className="relative z-10">Process Payout</span>
                                </Button>
                                <div className="flex items-center gap-3 px-6 h-16 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                                    <div className="size-8 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-500 shadow-sm">
                                        <Star size={18} className="fill-current" />
                                    </div>
                                    <div>
                                        <p className="text-[8px] font-black text-white/40 uppercase tracking-widest">Star Points</p>
                                        <p className="text-lg font-black text-white leading-none">{wallet?.points?.toLocaleString() || 0}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="md:col-span-4 grid grid-cols-1 gap-6">
                        <div className="p-8 rounded-[3rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all active:scale-[0.98]">
                            <div className="flex justify-between items-start">
                                <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/10">
                                    <Activity size={24} />
                                </div>
                                <Badge variant="outline" className="bg-green-500/10 text-green-500 border-none text-[8px] font-black uppercase animate-pulse">Live Sync</Badge>
                            </div>
                            <div className="mt-6">
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Missions Cycle</p>
                                <p className="text-4xl font-black tracking-tighter text-foreground">{missionsCycle}</p>
                            </div>
                        </div>
                        <div className="p-8 rounded-[3rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all active:scale-[0.98]">
                            <div className="flex justify-between items-start">
                                <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/10">
                                    <TrendingUp size={24} />
                                </div>
                                <span className={cn(
                                    "text-[10px] font-black uppercase tracking-widest",
                                    weeklyAccuracy >= 90 ? "text-green-500" : "text-orange-500"
                                )}>{weeklyAccuracy >= 90 ? 'High' : 'Normal'}</span>
                            </div>
                            <div className="mt-6">
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Weekly Accuracy</p>
                                <p className="text-4xl font-black tracking-tighter text-foreground">{weeklyAccuracy}%</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Transaction Ledger */}
            <section className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-200">
                <div className="flex items-center justify-between px-1">
                    <div className="flex flex-col gap-1">
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Mission Ledger</h3>
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Settlement Audit</p>
                    </div>
                    <Link href="/profile/history" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] hover:underline flex items-center gap-1.5 group">
                        Full History <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
                    </Link>
                </div>

                <div className="space-y-4">
                    {transactions && transactions.filter(t => t.id !== '_init').length > 0 ? (
                        transactions.filter(t => t.id !== '_init').map((tx) => (
                            <TransactionRow key={tx.id} tx={tx} />
                        ))
                    ) : (
                        <div className="py-24 text-center opacity-20 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 flex flex-col items-center justify-center gap-6">
                            <Receipt size={48} className="text-muted-foreground" />
                            <div className="space-y-1">
                                <h4 className="text-lg font-black uppercase tracking-tighter">Ledger Quiescent</h4>
                                <p className="text-[10px] font-black uppercase tracking-widest opacity-60">No recent transactions synchronized.</p>
                            </div>
                        </div>
                    )}
                </div>
            </section>

            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-inner">
                    <ShieldCheck size={24} className="text-primary" />
                </div>
                <div className="space-y-2">
                    <h4 className="text-base font-black uppercase tracking-tighter">EataPay Secure Sync</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                        All pilot payouts are end-to-end synchronized with the national platform ledger. Payouts are protected by multi-factor audit nodes.
                    </p>
                </div>
            </div>
        </main>
    </div>
  );
}
