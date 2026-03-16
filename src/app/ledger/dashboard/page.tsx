
'use client';

/**
 * @fileOverview Global Accounting Command Hub.
 * Real-time oversight of ecosystem liquidity, transaction volume, and yield splits.
 */

import React, { useMemo } from 'react';
import { 
    AreaChart, 
    Area, 
    XAxis, 
    CartesianGrid, 
    ResponsiveContainer, 
    YAxis 
} from 'recharts';
import {
  DollarSign,
  TrendingUp,
  Activity,
  ShieldCheck,
  Zap,
  ChevronRight,
  Receipt,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  PieChart,
  BarChart3,
  Scale,
  RefreshCw,
  FileText,
  CreditCard
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { format, subDays } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

type Transaction = {
    id: string;
    amount: number;
    fee: number;
    totalAmount: number;
    type: string;
    status: string;
    transactionDate: any;
    serviceType?: string;
};

type Wallet = {
    id: string;
    balance: number;
    userId: string;
};

type PayoutRequest = {
    id: string;
    amount: number;
    status: string;
};

const StatCard = ({ title, value, detail, trend, icon: Icon, color, trendValue }: { title: string, value: string, detail: string, trend: 'up' | 'down', icon: React.ElementType, color: string, trendValue?: string }) => (
    <Card className="border-none shadow-sm hover:shadow-xl transition-all duration-700 group bg-card h-full rounded-[2.5rem] overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
        <CardContent className="p-8 flex flex-col h-full justify-between relative z-10">
            <div className="flex justify-between items-start mb-6">
                <div className={cn("size-14 rounded-2xl flex items-center justify-center text-white shadow-2xl transition-all duration-700 group-hover:scale-110", color)}>
                    <Icon className="size-7" />
                </div>
                <Badge variant="outline" className={cn(
                    "h-6 px-3 rounded-lg text-[10px] font-black uppercase tracking-tighter border",
                    trend === 'up' ? "text-green-500 bg-green-500/10 border-green-500/20" : "text-destructive bg-destructive/10 border-destructive/20"
                )}>
                    {trend === 'up' ? <ArrowUpRight className="size-3 mr-1" /> : <ArrowDownRight className="size-3 mr-1" />} {trendValue || 'Live'}
                </Badge>
            </div>
            <div>
                <h3 className="text-3xl md:text-4xl font-black tracking-tighter text-foreground leading-none">{value}</h3>
                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-3 opacity-60">{title}</p>
            </div>
            <p className="text-[9px] text-muted-foreground mt-6 flex items-center gap-2 uppercase tracking-widest font-bold opacity-40">
                <Activity size={10} className="text-primary" /> {detail}
            </p>
        </CardContent>
    </Card>
);

export default function AccountingDashboard() {
    const firestore = useFirestore();

    const transactionsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(100));
    }, [firestore]);

    const walletsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'wallets'), limit(500));
    }, [firestore]);

    const payoutsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'payout_requests'), orderBy('requestedAt', 'desc'), limit(50));
    }, [firestore]);

    const { data: transactions, isLoading: txLoading } = useCollection<Transaction>(transactionsQuery);
    const { data: wallets, isLoading: walletsLoading } = useCollection<Wallet>(walletsQuery);
    const { data: payouts, isLoading: payoutsLoading } = useCollection<PayoutRequest>(payoutsQuery);

    const metrics = useMemo(() => {
        if (!transactions) return { totalVolume: 0, totalFees: 0, activeNodes: 0, chartData: [], pendingPayouts: 0 };
        
        const valid = transactions.filter(t => t.id !== '_init');
        const totalVolume = valid.reduce((sum, t) => sum + (t.totalAmount || t.amount || 0), 0);
        const totalFees = valid.reduce((sum, t) => sum + (t.fee || 0), 0);

        const salesByDay: Record<string, number> = {};
        for (let i = 6; i >= 0; i--) {
            const d = format(subDays(new Date(), i), 'EEE');
            salesByDay[d] = 0;
        }

        valid.slice(0, 50).forEach(t => {
            const date = t.transactionDate?.toDate ? t.transactionDate.toDate() : (t.transactionDate?.seconds ? new Date(t.transactionDate.seconds * 1000) : new Date());
            const day = format(date, 'EEE');
            if (salesByDay[day] !== undefined) salesByDay[day] += (t.totalAmount || t.amount || 0);
        });

        const chartData = Object.entries(salesByDay).map(([name, value]) => ({ name, value }));

        return { totalVolume, totalFees, activeNodes: valid.length, chartData };
    }, [transactions]);

    const systemLiquidity = useMemo(() => {
        if (!wallets) return 0;
        return wallets.filter(w => w.id !== '_init').reduce((sum, w) => sum + (w.balance || 0), 0);
    }, [wallets]);

    const pendingPayouts = useMemo(() => {
        if (!payouts) return 0;
        return payouts.filter(p => p.id !== '_init' && p.status === 'pending').reduce((sum, p) => sum + (p.amount || 0), 0);
    }, [payouts]);

    if (txLoading || walletsLoading || payoutsLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 space-y-10 p-8 md:p-12 animate-in fade-in duration-1000">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <Scale size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Account Hub</h2>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-2">Global Ecosystem Settlement Oversight</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary animate-pulse">
                        <Activity size={14} className="mr-2" /> Live Ledger Sync
                    </Badge>
                </div>
            </header>

            {/* Top Metrics Ledger */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard 
                    title="Ecosystem Volume" 
                    value={`₣${metrics.totalVolume.toLocaleString()}`} 
                    detail="Total gross mission value" 
                    trend="up" 
                    trendValue="Live"
                    icon={PieChart} 
                    color="bg-primary shadow-primary/30" 
                />
                <StatCard 
                    title="Protocol Revenue" 
                    value={`₣${metrics.totalFees.toLocaleString()}`} 
                    detail="2% platform surcharge audit" 
                    trend="up" 
                    trendValue="Live"
                    icon={Zap} 
                    color="bg-blue-500 shadow-blue-500/30" 
                />
                <StatCard 
                    title="Settlement Nodes" 
                    value={metrics.activeNodes.toString()} 
                    detail="Total verified transactions" 
                    trend="up" 
                    trendValue="Live"
                    icon={Receipt} 
                    color="bg-emerald-500 shadow-emerald-500/30" 
                />
                <StatCard 
                    title="System Liquidity" 
                    value={`₣${systemLiquidity.toLocaleString()}`} 
                    detail="Combined wallet reserve audit" 
                    trend="up" 
                    trendValue="Live"
                    icon={Wallet} 
                    color="bg-amber-500 shadow-amber-500/30" 
                />
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                {/* Volume Velocity Chart */}
                <Card className="lg:col-span-8 border-none shadow-sm flex flex-col bg-card overflow-hidden rounded-[2.5rem]">
                    <CardHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Volume Velocity</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-60">7-Day Transaction Node Performance</CardDescription>
                    </CardHeader>
                    <CardContent className="p-8 h-80">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={metrics.chartData}>
                                <defs>
                                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/30" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 'bold' }} className="uppercase font-black" />
                                <YAxis hide />
                                <Area type="monotone" dataKey="value" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#colorValue)" strokeWidth={4} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                {/* Audit Context Sidebar */}
                <div className="lg:col-span-4 space-y-8">
                    <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden group">
                        <CardHeader className="bg-[#1c2434] text-white p-8 relative overflow-hidden">
                            <div className="absolute -right-4 -bottom-4 opacity-10 transition-transform group-hover:scale-110 duration-[2000ms]">
                                <ShieldCheck size={180} className="stroke-[3px]" />
                            </div>
                            <div className="relative z-10 space-y-4">
                                <div className="size-12 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/10 shadow-xl">
                                    <BarChart3 size={24} className="text-primary" />
                                </div>
                                <div>
                                    <CardTitle className="text-xl font-black uppercase tracking-tighter leading-none">Audit Protocol</CardTitle>
                                    <p className="text-[9px] font-bold text-white/60 uppercase tracking-[0.3em] mt-2">Node Version AM-04-ACC</p>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent className="p-8 space-y-6">
                            <div className="space-y-4">
                                <Link href="/ledger/reports">
                                    <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/50 border border-border/50 cursor-pointer hover:bg-secondary transition-all shadow-inner active:scale-95">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm"><FileText size={20} /></div>
                                            <div>
                                                <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Reporting</p>
                                                <p className="text-sm font-black uppercase tracking-tighter leading-none mt-1">Export Ledger</p>
                                            </div>
                                        </div>
                                        <ChevronRight size={16} className="text-muted-foreground" />
                                    </div>
                                </Link>
                                <Link href="/ledger/settlements">
                                    <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/50 border border-border/50 cursor-pointer hover:bg-secondary transition-all shadow-inner active:scale-95">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm"><TrendingUp size={20} /></div>
                                            <div>
                                                <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Settlements</p>
                                                <p className="text-sm font-black uppercase tracking-tighter leading-none mt-1">Payout Audit</p>
                                            </div>
                                        </div>
                                        <ChevronRight size={16} className="text-muted-foreground" />
                                    </div>
                                </Link>
                                <Link href="/ledger/transactions">
                                    <div className="flex items-center justify-between p-4 rounded-2xl bg-secondary/50 border border-border/50 cursor-pointer hover:bg-secondary transition-all shadow-inner active:scale-95">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm"><CreditCard size={20} /></div>
                                            <div>
                                                <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Registry</p>
                                                <p className="text-sm font-black uppercase tracking-tighter leading-none mt-1">All Transactions</p>
                                            </div>
                                        </div>
                                        <ChevronRight size={16} className="text-muted-foreground" />
                                    </div>
                                </Link>
                            </div>

                            {/* Pending Payouts Alert */}
                            {pendingPayouts > 0 && (
                                <div className="p-5 rounded-2xl bg-orange-500/10 border border-orange-500/20">
                                    <div className="flex items-center gap-3">
                                        <div className="size-2 rounded-full bg-orange-500 animate-pulse"></div>
                                        <p className="text-[9px] font-black uppercase tracking-widest text-orange-500">Pending Settlements</p>
                                    </div>
                                    <p className="text-xl font-black tracking-tighter text-foreground mt-2">₣{pendingPayouts.toLocaleString()}</p>
                                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 mt-1">Awaiting Authorization</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                        <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                            <ShieldCheck size={24} />
                        </div>
                        <h4 className="text-[10px] font-black uppercase tracking-widest text-foreground">Integrity Shield Active</h4>
                        <p className="text-[8px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            The accounting terminal is synchronized with the national financial core. Access is end-to-end encrypted.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
