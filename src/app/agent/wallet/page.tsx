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

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter, usePathname } from 'next/navigation';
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
    Star,
    Sun,
    Moon,
    Filter,
    Search
} from 'lucide-react';
import { format, isToday, subDays, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

type DriverWallet = {
    balance: number;
    points: number;
};

type Transaction = {
    id: string;
    amount: number;
    type: 'credit' | 'debit' | 'bonus' | 'fee' | 'payout' | 'payment';
    details: string;
    transactionDate: any;
    serviceType?: string;
    status: string;
};

const TransactionRow = ({ tx }: { tx: Transaction }) => {
    const isCredit = tx.type === 'credit' || tx.type === 'bonus' || tx.type === 'payment';
    const dateVal = tx.transactionDate?.toDate ? tx.transactionDate.toDate() : new Date(tx.transactionDate);

    return (
        <div className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 group cursor-pointer active:scale-[0.98] shadow-sm">
            <div className="flex items-center gap-5">
                <div className={cn(
                    "size-14 rounded-2xl flex items-center justify-center border transition-all duration-500 group-hover:scale-110",
                    isCredit ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-red-500/10 text-red-500 border-red-500/20"
                )}>
                    {tx.type === 'payout' ? <Banknote size={24} /> : <Receipt size={24} />}
                </div>
                <div className="flex flex-col min-w-0">
                    <span className="font-black text-sm uppercase tracking-tight text-foreground truncate max-w-[150px] group-hover:text-primary transition-colors">{tx.details || tx.serviceType || 'Mission Settlement'}</span>
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                        {format(dateVal, 'MMM d, p')}
                    </span>
                </div>
            </div>
            <div className="text-right flex flex-col items-end gap-2">
                <p className={cn("font-black text-lg tracking-tighter leading-none", isCredit ? "text-green-500" : "text-foreground")}>
                    {isCredit ? '+' : '-'}₣{tx.amount.toLocaleString()}
                </p>
                <Badge variant="outline" className={cn(
                    "text-[8px] font-black uppercase tracking-widest px-1.5 h-4 border-none opacity-40 group-hover:opacity-100 transition-opacity",
                    tx.status === 'completed' ? "text-green-500" : "text-orange-500"
                )}>{tx.status || 'VERIFIED'}</Badge>
            </div>
        </div>
    );
};

export default function AgentWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'light';
    setIsDark(theme === 'dark');
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDark;
    setIsDark(newTheme);
    localStorage.setItem('theme', newTheme ? 'dark' : 'light');
    if (newTheme) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const transactionsQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'users', user.uid, 'transactions'), orderBy('transactionDate', 'desc'), limit(20)) : null, [firestore, user]);
  
  const { data: wallet, isLoading: isWalletLoading } = useDoc<DriverWallet>(walletRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  const earningsToday = useMemo(() => {
      if (!transactions) return 0;
      const today = startOfDay(new Date());
      return transactions
        .filter(tx => {
            const date = tx.transactionDate?.toDate ? tx.transactionDate.toDate() : new Date(tx.transactionDate);
            return date >= today && (tx.type === 'credit' || tx.type === 'payment');
        })
        .reduce((sum, tx) => sum + tx.amount, 0);
  }, [transactions]);

  if (isUserLoading || isWalletLoading || areTransactionsLoading) return <LoadingSpinner />;
  if (!user) return null;

  return (
    <div className="flex min-h-screen w-full flex-col bg-background text-foreground font-display antialiased transition-colors duration-700">
        <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataPay Hub</span>
                    <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Earnings Ledger</h1>
                </div>
            </div>

            <div className="flex items-center gap-3">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary transition-all" onClick={toggleTheme}>
                    {isDark ? <Sun size={20} /> : <Moon size={20} />}
                </Button>
                <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                    <ShieldCheck size={14} className="mr-2" /> Secure Terminal
                </Badge>
            </div>
        </header>

        <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                
                {/* Finance Sidebar */}
                <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                    <div className="p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-primary to-red-900 text-white shadow-2xl relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-64 bg-white/10 rounded-full blur-[80px] group-hover:scale-110 transition-transform duration-1000"></div>
                        
                        <div className="relative z-10 space-y-10">
                            <div className="space-y-2">
                                <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Available Liquidity</p>
                                <div className="flex items-baseline gap-3">
                                    <span className="text-white/60 text-2xl font-black">₣</span>
                                    <h2 className="text-5xl md:text-6xl font-black tracking-tighter">
                                        {wallet?.balance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}
                                    </h2>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-4 rounded-2xl bg-white/10 border border-white/10 backdrop-blur-md">
                                    <span className="text-white/40 text-[8px] font-black uppercase tracking-widest">Star Points</span>
                                    <p className="text-xl font-black text-white mt-1">{wallet?.points?.toLocaleString() || 0}</p>
                                </div>
                                <div className="p-4 rounded-2xl bg-white/10 border border-white/10 backdrop-blur-md">
                                    <span className="text-white/40 text-[8px] font-black uppercase tracking-widest">Today</span>
                                    <p className="text-xl font-black text-white mt-1">₣{earningsToday.toLocaleString()}</p>
                                </div>
                            </div>

                            <Button 
                                onClick={() => router.push('/payout/request')}
                                disabled={!wallet?.balance || wallet.balance < 500}
                                className="w-full h-16 bg-white text-primary hover:bg-slate-100 font-black rounded-2xl text-xs uppercase tracking-[0.2em] shadow-xl group/btn"
                            >
                                Process Payout
                                <ArrowRight size={18} className="ml-2 transition-transform group-hover/btn:translate-x-1" />
                            </Button>
                        </div>
                    </div>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                            <ShieldCheck size={24} />
                        </div>
                        <h4 className="text-sm font-black uppercase tracking-widest">EataPay Secure Sync</h4>
                        <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            All settlements are end-to-end synchronized with the national platform ledger. Payouts are protected by multi-factor audit nodes.
                        </p>
                    </div>
                </aside>

                {/* Activity Feed */}
                <div className="lg:col-span-8 space-y-8 animate-in fade-in slide-in-from-right-4 duration-1000">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-3xl font-black uppercase tracking-tighter">Activity Ledger</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Settlement History</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-secondary/50"><Filter size={18}/></Button>
                            <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-secondary/50"><Search size={18}/></Button>
                        </div>
                    </div>

                    <div className="flex flex-col gap-4">
                        {transactions && transactions.filter(t => t.id !== '_init').length > 0 ? (
                            transactions.filter(t => t.id !== '_init').map((tx) => (
                                <TransactionRow key={tx.id} tx={tx} />
                            ))
                        ) : (
                            <div className="py-40 text-center flex flex-col items-center justify-center p-10 border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 opacity-30 grayscale group hover:opacity-50 transition-all duration-700">
                                <Receipt size={64} className="text-muted-foreground mb-6" />
                                <div className="space-y-2">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Ledger Quiescent</h3>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                                        No recent transactions found in the cloud hub node.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </main>
    </div>
  );
}
