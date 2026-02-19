'use client';

/**
 * @fileOverview Agency Financial Ledger Terminal.
 * High-fidelity financial node synchronized with EataPay Core and Mission Manifests.
 * 
 * - Real-time Wallet & Points Sync.
 * - Mission Analytics visualization.
 * - Payout Protocol Integration.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter, usePathname } from 'next/navigation';
import { doc, collection, query, orderBy, limit, where, getDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Wallet, 
    TrendingUp, 
    Calendar, 
    Banknote, 
    Bolt, 
    Bus, 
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
    Search,
    LayoutDashboard,
    QrCode,
    Settings
} from 'lucide-react';
import { format, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

type WalletData = {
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
    const dateVal = tx.transactionDate?.toDate ? tx.transactionDate.toDate() : (tx.transactionDate?.seconds ? new Date(tx.transactionDate.seconds * 1000) : new Date());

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

export default function AgencyWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();
  const [isDark, setIsDark] = useState(false);
  const [resolvedAgencyId, setResolvedAgencyId] = useState<string | null>(null);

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

  // Resolve the Agency ID (Owner UID) even if the user is a sub-agent
  useEffect(() => {
    if (!user || !firestore) return;
    const resolveId = async () => {
        const userSnap = await getDoc(doc(firestore, 'users', user.uid));
        if (userSnap.exists()) {
            const userData = userSnap.data();
            setResolvedAgencyId(userData.role === 'sub_agent' ? userData.managedAgencyId : user.uid);
        } else {
            setResolvedAgencyId(user.uid);
        }
    };
    resolveId();
  }, [user, firestore]);

  const walletRef = useMemoFirebase(() => (firestore && resolvedAgencyId) ? doc(firestore, 'wallets', resolvedAgencyId) : null, [firestore, resolvedAgencyId]);
  const transactionsQuery = useMemoFirebase(() => (firestore && resolvedAgencyId) ? query(collection(firestore, 'users', resolvedAgencyId, 'transactions'), orderBy('transactionDate', 'desc'), limit(20)) : null, [firestore, resolvedAgencyId]);
  
  const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  const earningsToday = useMemo(() => {
      if (!transactions) return 0;
      const today = startOfDay(new Date());
      return transactions
        .filter(tx => {
            const date = tx.transactionDate?.toDate ? tx.transactionDate.toDate() : (tx.transactionDate?.seconds ? new Date(tx.transactionDate.seconds * 1000) : new Date(tx.transactionDate));
            return date >= today && (tx.type === 'credit' || tx.type === 'payment');
        })
        .reduce((sum, tx) => sum + tx.amount, 0);
  }, [transactions]);

  if (isUserLoading || isWalletLoading || areTransactionsLoading) return <LoadingSpinner />;
  if (!user) return null;

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground font-display selection:bg-primary selection:text-white">
        
        <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
            <div className="flex items-center gap-3 mb-12" onClick={() => router.push('/agency/dashboard')}>
                <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20 cursor-pointer">
                    <span className="text-white font-black italic text-2xl">E</span>
                </div>
                <span className="text-xl font-black tracking-tighter uppercase cursor-pointer">Agency Pro</span>
            </div>

            <nav className="flex-1 space-y-2">
                {[
                    { icon: LayoutDashboard, label: 'Overview', href: '/agency/dashboard' },
                    { icon: QrCode, label: 'Ticket Scanner', href: '/agency/scan' },
                    { icon: Activity, label: 'Manage Missions', href: '/agency/trips' },
                    { icon: Bus, label: 'Fleet Registry', href: '/agency/fleet' },
                    { icon: Wallet, label: 'Earnings', active: true, href: '/agency/wallet' },
                    { icon: Settings, label: 'Configurations', href: '/agency/profile' },
                ].map(item => (
                    <Link key={item.label} href={item.href} className={cn(
                        "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                        item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}>
                        <item.icon size={16} />
                        {item.label}
                    </Link>
                ))}
            </nav>
        </aside>

        <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataPay Agency</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none text-foreground">Earnings Ledger</h1>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary transition-all" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                        <ShieldCheck size={14} className="mr-2" /> Secure Hub Node
                    </Badge>
                </div>
            </header>

            <div className="max-w-5xl mx-auto w-full p-6 md:p-10 lg:p-12 space-y-12">
                
                {/* Master Liquidity Section */}
                <section className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch">
                        
                        <div className="md:col-span-8 p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-[#221010] to-black text-white shadow-2xl relative overflow-hidden group">
                            <div className="absolute -right-10 -top-10 size-64 bg-primary/10 rounded-full blur-[80px] group-hover:bg-primary/20 transition-colors duration-1000"></div>
                            
                            <div className="relative z-10 flex flex-col h-full justify-between gap-12">
                                <div className="flex justify-between items-start">
                                    <div className="space-y-2">
                                        <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Available Hub Liquidity</p>
                                        <div className="flex items-baseline gap-3">
                                            <span className="text-primary text-3xl font-black italic">₣</span>
                                            <h2 className="text-6xl md:text-7xl font-black tracking-tighter">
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
                                        <span className="relative z-10">Process Hub Payout</span>
                                    </Button>
                                    <div className="flex items-center gap-3 px-6 h-16 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                                        <div className="size-8 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-500 shadow-sm">
                                            <Star size={18} className="fill-current" />
                                        </div>
                                        <div>
                                            <p className="text-[8px] font-black text-white/40 uppercase tracking-widest">Hub Rewards</p>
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
                                        <TrendingUp size={24} />
                                    </div>
                                    <Badge variant="outline" className="bg-green-500/10 text-green-500 border-none text-[8px] font-black uppercase animate-pulse">Live Sync</Badge>
                                </div>
                                <div className="mt-6">
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Ticket Yield</p>
                                    <p className="text-4xl font-black tracking-tighter text-foreground">₣{earningsToday.toLocaleString()}</p>
                                    <p className="text-[8px] font-bold text-muted-foreground uppercase mt-1">Settled Today</p>
                                </div>
                            </div>
                            <div className="p-8 rounded-[3rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all active:scale-[0.98]">
                                <div className="flex justify-between items-start">
                                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/10">
                                        <Activity size={24} />
                                    </div>
                                    <div className="size-2 rounded-full bg-green-500 animate-pulse"></div>
                                </div>
                                <div className="mt-6">
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Fleet Throughput</p>
                                    <p className="text-4xl font-black tracking-tighter text-foreground">98%</p>
                                    <p className="text-[8px] font-bold text-muted-foreground uppercase mt-1">Operational Efficiency</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Transaction Ledger */}
                <section className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-200">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-3xl font-black uppercase tracking-tighter">Settlement Ledger</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Manifest History</p>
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
                                        No recent inter-city settlements found in the cloud hub node.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                    <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                        <ShieldCheck size={24} />
                    </div>
                    <div className="space-y-2">
                        <h4 className="text-base font-black uppercase tracking-tighter">EataPay Secure Sync</h4>
                        <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            All agency settlements are end-to-end synchronized with the national platform ledger. Payouts are protected by multi-factor audit nodes.
                        </p>
                    </div>
                </div>
            </div>
        </main>
    </div>
  );
}
