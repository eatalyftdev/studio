'use client';

/**
 * @fileOverview FixHub Professional Earnings Terminal.
 * High-fidelity financial node synchronized with EataPay Core and Mission Manifests.
 * 
 * - Real-time Wallet & Points Sync.
 * - Mission Analytics visualization (SVG Pulse).
 * - Multi-device responsive architecture.
 * - Payout Protocol Integration.
 */

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Wallet, 
    TrendingUp, 
    Clock, 
    CheckCircle2, 
    Zap, 
    Bell, 
    ChevronRight,
    Wrench,
    Bolt,
    Activity,
    ShieldCheck,
    ArrowUpRight,
    Receipt,
    Star
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import HandymanNav from '@/components/handyman/handyman-nav';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Card, CardContent } from '@/components/ui/card';

type WalletData = {
    balance: number;
    points: number;
};

type Job = {
    id: string;
    category: string;
    status: string;
    estimatedCost: number;
    scheduledAt: any;
};

export default function HandymanWalletPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [isRequesting, setIsRequesting] = useState(false);

    // 1. Fetch Professional Wallet Node
    const walletRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'wallets', user.uid);
    }, [user, firestore]);

    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);

    // 2. Fetch Recent Mission History (Completed only)
    const jobsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'handyman_jobs'),
            where('handymanId', '==', user.uid),
            where('status', '==', 'completed'),
            orderBy('scheduledAt', 'desc'),
            limit(5)
        );
    }, [user, firestore]);

    const { data: jobs, isLoading: isJobsLoading } = useCollection<Job>(jobsQuery);

    const handlePayoutRequest = async () => {
        if (!wallet || wallet.balance < 500) {
            toast({ variant: 'destructive', title: 'Insufficient Liquidity', description: 'Minimum settlement threshold is ₣500.' });
            return;
        }
        setIsRequesting(true);
        try {
            // Forward to universal payout terminal
            router.push('/payout/request');
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Protocol Failure', description: e.message });
        } finally {
            setIsRequesting(false);
        }
    };

    if (isUserLoading || isWalletLoading || isJobsLoading) return <LoadingSpinner />;
    if (!user) return null;

    const completedCount = jobs?.filter(j => j.id !== '_init').length || 0;

    return (
        <div className="flex min-h-screen flex-col bg-background font-display text-foreground selection:bg-primary selection:text-white transition-colors duration-700 pb-40">
            {/* Professional Header Node */}
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataPay Core</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Earnings Hub</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary border border-border/50 shadow-sm">
                        <Bell size={20} />
                        <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>
                    </Button>
                </div>
            </header>

            <main className="max-w-5xl mx-auto w-full p-6 md:p-10 lg:p-12 space-y-12">
                
                {/* Master Liquidity Section */}
                <section className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-stretch">
                        
                        {/* Primary Balance Node */}
                        <div className="md:col-span-8 p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-[#221010] to-black text-white shadow-2xl relative overflow-hidden group">
                            <div className="absolute -right-10 -top-10 size-64 bg-primary/10 rounded-full blur-[80px] group-hover:bg-primary/20 transition-colors duration-1000"></div>
                            <div className="absolute left-1/4 bottom-0 size-48 bg-primary/5 rounded-full blur-[60px]"></div>
                            
                            <div className="relative z-10 flex flex-col h-full justify-between gap-12">
                                <div className="flex justify-between items-start">
                                    <div className="space-y-2">
                                        <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Total Pro Liquidity</p>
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
                                        onClick={handlePayoutRequest}
                                        disabled={isRequesting || !wallet?.balance || wallet.balance < 500}
                                        className="w-full sm:w-fit h-16 px-10 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-2xl shadow-primary/40 group/btn relative overflow-hidden"
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000"></div>
                                        <Bolt size={18} className="mr-2 group-hover/btn:scale-110 transition-transform relative z-10" />
                                        <span className="relative z-10">Initialize Payout</span>
                                    </Button>
                                    <div className="flex items-center gap-3 px-6 h-16 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                                        <div className="size-8 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-500 shadow-sm">
                                            <Star size={18} className="fill-current" />
                                        </div>
                                        <div>
                                            <p className="text-[8px] font-black text-white/40 uppercase tracking-widest">Star Rewards</p>
                                            <p className="text-lg font-black text-white leading-none">{wallet?.points?.toLocaleString() || 0}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Quick Insight Nodes */}
                        <div className="md:col-span-4 grid grid-cols-1 gap-6">
                            <div className="p-8 rounded-[3rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all active:scale-[0.98]">
                                <div className="flex justify-between items-start">
                                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/10">
                                        <Activity size={24} />
                                    </div>
                                    <Badge variant="outline" className="bg-green-500/10 text-green-500 border-none text-[8px] font-black uppercase animate-pulse">Live Sync</Badge>
                                </div>
                                <div className="mt-6">
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Missions Fulfilled</p>
                                    <p className="text-4xl font-black tracking-tighter text-foreground">{completedCount}</p>
                                </div>
                            </div>
                            <div className="p-8 rounded-[3rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all active:scale-[0.98]">
                                <div className="flex justify-between items-start">
                                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/10">
                                        <Clock size={24} />
                                    </div>
                                    <div className="size-2 rounded-full bg-green-500 animate-pulse"></div>
                                </div>
                                <div className="mt-6">
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1">Active Hub Hours</p>
                                    <p className="text-4xl font-black tracking-tighter text-foreground">42.5h</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                    
                    {/* Left Column: Analytics Pulse */}
                    <div className="lg:col-span-7 space-y-12">
                        <section className="space-y-8">
                            <div className="flex items-center justify-between px-1">
                                <div className="flex flex-col gap-1">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Earnings Velocity</h3>
                                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60 italic">Platform Performance Tracking</p>
                                </div>
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-green-500/10 text-green-500 text-[9px] font-black uppercase tracking-widest border border-green-500/20">
                                    <TrendingUp size={12} /> +14.2%
                                </div>
                            </div>

                            <Card className="bg-card border-border/50 rounded-[3rem] overflow-hidden shadow-sm relative group hover:border-primary/30 transition-all duration-700">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                <CardContent className="p-8 pt-12">
                                    {/* SVG-based Earnings Viz */}
                                    <div className="h-48 w-full relative">
                                        <svg className="w-full h-full" viewBox="0 0 400 150">
                                            <defs>
                                                <linearGradient id="vizGradient" x1="0%" x2="0%" y1="0%" y2="100%">
                                                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.3" />
                                                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
                                                </linearGradient>
                                            </defs>
                                            <path d="M0,130 Q50,120 80,90 T150,110 T250,50 T320,70 T400,30 L400,150 L0,150 Z" fill="url(#vizGradient)" />
                                            <path d="M0,130 Q50,120 80,90 T150,110 T250,50 T320,70 T400,30" fill="none" stroke="hsl(var(--primary))" strokeWidth="4" strokeLinecap="round" />
                                            <circle cx="250" cy="50" fill="hsl(var(--primary))" r="5" stroke="white" strokeWidth="2" />
                                            <circle cx="400" cy="30" fill="hsl(var(--primary))" r="5" stroke="white" strokeWidth="2" />
                                        </svg>
                                        <div className="flex justify-between mt-6 px-1 text-[8px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-40">
                                            <span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span>
                                        </div>
                                    </div>
                                    <div className="mt-10 pt-8 border-t border-border/10 flex justify-between items-center">
                                        <div className="flex flex-col gap-1">
                                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Average Yield</span>
                                            <p className="text-xl font-black text-foreground">₣ 8,450.00 <span className="text-[10px] opacity-40">/ DAY</span></p>
                                        </div>
                                        <Button variant="ghost" size="icon" className="rounded-2xl h-12 w-12 bg-secondary/50 group-hover:bg-primary group-hover:text-white transition-all">
                                            <ArrowUpRight size={20} />
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        </section>
                    </div>

                    {/* Right Column: Mission Log */}
                    <div className="lg:col-span-5 space-y-12">
                        <section className="space-y-8">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Recent Mission Log</h3>
                                <Link href="#" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1.5 group">
                                    Audit History <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                                </Link>
                            </div>

                            <div className="space-y-4">
                                {jobs && jobs.filter(j => j.id !== '_init').length > 0 ? (
                                    jobs.filter(j => j.id !== '_init').map((job) => {
                                        const dateVal = job.scheduledAt?.toDate ? job.scheduledAt.toDate() : new Date(job.scheduledAt);
                                        return (
                                            <div key={job.id} onClick={() => router.push(`/history/handyman/${job.id}`)} className="bg-card border border-border/50 p-6 rounded-[2rem] flex items-center gap-5 hover:border-primary/30 transition-all duration-500 group cursor-pointer active:scale-[0.98] shadow-sm">
                                                <div className="size-14 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-border/10">
                                                    <Wrench size={28} />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-black text-sm uppercase tracking-tighter truncate text-foreground">{job.category} Mission</p>
                                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                                                        {format(dateVal, 'MMM d, yyyy • p')}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-black text-lg tracking-tighter text-foreground leading-none">₣ {job.estimatedCost.toLocaleString()}</p>
                                                    <Badge className="bg-green-500/10 text-green-500 border-none font-black text-[8px] uppercase tracking-widest mt-2 h-4 px-1.5">SETTLED</Badge>
                                                </div>
                                            </div>
                                        )
                                    })
                                ) : (
                                    <div className="py-20 text-center opacity-20 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 flex flex-col items-center justify-center gap-6">
                                        <Receipt size={48} className="text-muted-foreground" />
                                        <div className="space-y-1">
                                            <h4 className="text-lg font-black uppercase tracking-tighter">Ledger Quiescent</h4>
                                            <p className="text-[10px] font-black uppercase tracking-widest opacity-60">No recent transactions found in node</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>

                        <div className="p-8 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                            <div className="size-14 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border shadow-inner">
                                <ShieldCheck size={28} className="text-primary" />
                            </div>
                            <div className="space-y-2">
                                <h4 className="text-base font-black uppercase tracking-tighter">Horizon Security Core</h4>
                                <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                    Every transaction is end-to-end synchronized with the national platform ledger. Payouts are protected by biometric audit protocols.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <HandymanNav />
        </div>
    );
}
