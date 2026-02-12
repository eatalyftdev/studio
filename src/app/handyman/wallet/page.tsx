
'use client';

/**
 * @fileOverview FixHub Professional Earnings Dashboard.
 * Synchronized with the EataPay financial core and mission history.
 * 
 * - Real-time Wallet Sync.
 * - Mission Analytics visualization.
 * - Payout Request Protocol.
 */

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, serverTimestamp } from 'firebase/firestore';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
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
    Sparkles,
    Activity
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import HandymanNav from '@/components/handyman/handyman-nav';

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

    const walletRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'wallets', user.uid);
    }, [user, firestore]);

    const jobsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'handyman_jobs'),
            where('handymanId', '==', user.uid),
            where('status', '==', 'completed'),
            orderBy('scheduledAt', 'desc'),
            limit(10)
        );
    }, [user, firestore]);

    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
    const { data: jobs, isLoading: isJobsLoading } = useCollection<Job>(jobsQuery);

    const handlePayoutRequest = async () => {
        if (!wallet || wallet.balance < 500) {
            toast({ variant: 'destructive', title: 'Insufficient Funds', description: 'Minimum payout is ₣500.' });
            return;
        }
        setIsRequesting(true);
        try {
            const requestRef = collection(firestore!, 'payout_requests');
            await addDocumentNonBlocking(requestRef, {
                userId: user!.uid,
                amount: wallet.balance,
                status: 'pending',
                role: 'handyman',
                requestedAt: serverTimestamp(),
            });
            toast({ title: 'Payout Dispatched', description: 'Your request has been sent to the admin terminal for approval.' });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Protocol Failure', description: e.message });
        } finally {
            setIsRequesting(false);
        }
    };

    if (isUserLoading || isWalletLoading || isJobsLoading) return <LoadingSpinner />;

    const completedCount = jobs?.filter(j => j.id !== '_init').length || 0;

    return (
        <div className="min-h-screen bg-background-dark text-slate-100 font-display selection:bg-primary selection:text-white pb-40">
            {/* iOS Status Bar Spacer */}
            <div className="h-12 w-full flex justify-between items-end px-6 pb-2 opacity-40">
                <span className="text-[10px] font-black">9:41</span>
                <div className="flex gap-1.5 items-center">
                    <Activity size={10} className="text-primary animate-pulse" />
                </div>
            </div>

            <main className="max-w-md mx-auto px-6 space-y-10">
                {/* Header */}
                <header className="flex justify-between items-center">
                    <div>
                        <h1 className="text-3xl font-black uppercase tracking-tighter">Earnings</h1>
                        <p className="text-[9px] text-primary font-black uppercase tracking-[0.3em] mt-1 opacity-80">EATALYFT Partner Node</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="rounded-full size-11 bg-white/5 border border-white/5">
                            <Bell size={20} />
                        </Button>
                        <div className="size-11 rounded-2xl p-0.5 border-2 border-primary/30 overflow-hidden shadow-xl">
                            <Avatar className="size-full rounded-xl">
                                <AvatarImage src={user?.photoURL || ''} className="object-cover" />
                                <AvatarFallback className="font-black bg-secondary text-primary">{user?.displayName?.[0]}</AvatarFallback>
                            </Avatar>
                        </div>
                    </div>
                </header>

                {/* Main Balance Node */}
                <section className="bg-[#2d1616] p-8 rounded-[2.5rem] border border-white/5 shadow-2xl relative overflow-hidden group">
                    <div className="absolute -right-10 -top-10 size-48 bg-primary/10 rounded-full blur-[80px]"></div>
                    <div className="relative z-10 flex justify-between items-start mb-10">
                        <div className="space-y-1">
                            <p className="text-white/40 text-[9px] font-black uppercase tracking-[0.4em]">Total Liquid Balance</p>
                            <h2 className="text-5xl font-black tracking-tighter leading-none">₣ {wallet?.balance?.toLocaleString() || '0.00'}</h2>
                        </div>
                        <Button 
                            onClick={handlePayoutRequest}
                            disabled={isRequesting || !wallet?.balance || wallet.balance <= 0}
                            className="h-14 px-6 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/30 active:scale-95 transition-all group/btn"
                        >
                            <Bolt size={16} className="mr-2 group-hover/btn:scale-110 transition-transform" />
                            Payout
                        </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-6 border-t border-white/10 pt-6">
                        <div className="flex flex-col gap-1">
                            <span className="text-white/30 text-[8px] font-black uppercase tracking-[0.2em]">Pending Node</span>
                            <span className="text-lg font-black tracking-tighter">₣ 0.00</span>
                        </div>
                        <div className="flex flex-col gap-1 border-l border-white/10 pl-6">
                            <span className="text-white/30 text-[8px] font-black uppercase tracking-[0.2em]">Next Sync</span>
                            <span className="text-lg font-black tracking-tighter">MON, 12 OCT</span>
                        </div>
                    </div>
                </section>

                {/* Timeframe Registry */}
                <div className="flex bg-[#3a1a1a]/50 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                    {['Day', 'Week', 'Month'].map((tab) => (
                        <button key={tab} className={cn(
                            "flex-1 py-3 text-[9px] font-black uppercase tracking-widest rounded-xl transition-all duration-500",
                            tab === 'Week' ? "bg-primary text-white shadow-lg" : "text-white/40 hover:text-white"
                        )}>
                            {tab}
                        </button>
                    ))}
                </div>

                {/* Analytics Pulse */}
                <section className="bg-[#2d1616] p-6 rounded-[2.5rem] border border-white/5 shadow-sm space-y-8">
                    <div className="flex justify-between items-end px-1">
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-widest text-white/80">Earnings Velocity</h3>
                            <p className="text-[9px] text-white/30 font-bold uppercase tracking-widest mt-1 italic">Oct 5 - Oct 11</p>
                        </div>
                        <div className="flex items-center gap-1 text-green-500 text-[10px] font-black uppercase tracking-widest bg-green-500/10 px-2 py-1 rounded-lg border border-green-500/20 animate-pulse">
                            <TrendingUp size={12} />
                            +12.4%
                        </div>
                    </div>
                    
                    {/* SVG Analytics Node */}
                    <div className="h-40 w-full relative">
                        <svg className="w-full h-full" viewBox="0 0 400 150">
                            <defs>
                                <linearGradient id="chartGradient" x1="0%" x2="0%" y1="0%" y2="100%">
                                    <stop offset="0%" stopColor="#f20d0d" stopOpacity="0.4" />
                                    <stop offset="100%" stopColor="#f20d0d" stopOpacity="0" />
                                </linearGradient>
                            </defs>
                            <path d="M0,130 Q50,120 80,90 T150,110 T250,50 T320,70 T400,30 L400,150 L0,150 Z" fill="url(#chartGradient)" />
                            <path d="M0,130 Q50,120 80,90 T150,110 T250,50 T320,70 T400,30" fill="none" stroke="#f20d0d" strokeWidth="4" strokeLinecap="round" />
                            <circle cx="250" cy="50" fill="#f20d0d" r="5" stroke="#2d1616" strokeWidth="2" />
                            <circle cx="400" cy="30" fill="#f20d0d" r="5" stroke="#2d1616" strokeWidth="2" />
                        </svg>
                        <div className="flex justify-between mt-4 px-1 text-[8px] font-black text-white/30 uppercase tracking-[0.2em]">
                            <span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span>
                        </div>
                    </div>
                </section>

                {/* Stats Ledger */}
                <section className="grid grid-cols-2 gap-4">
                    <div className="bg-[#2d1616] p-6 rounded-[2.5rem] border border-white/5 flex flex-col gap-3 group hover:border-primary/30 transition-all">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary transition-transform group-hover:scale-110"><CheckCircle2 size={24} /></div>
                        <div>
                            <p className="text-3xl font-black tracking-tighter">{completedCount}</p>
                            <p className="text-[8px] font-black text-white/30 uppercase tracking-[0.2em]">Tasks Verified</p>
                        </div>
                    </div>
                    <div className="bg-[#2d1616] p-6 rounded-[2.5rem] border border-white/5 flex flex-col gap-3 group hover:border-primary/30 transition-all">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary transition-transform group-hover:scale-110"><Clock size={24} /></div>
                        <div>
                            <p className="text-3xl font-black tracking-tighter">42.5h</p>
                            <p className="text-[8px] font-black text-white/30 uppercase tracking-[0.2em]">Active Nodes</p>
                        </div>
                    </div>
                </section>

                {/* Mission History Log */}
                <section className="space-y-6">
                    <div className="flex justify-between items-center px-1">
                        <h3 className="text-lg font-black uppercase tracking-tighter text-white">Recent Missions</h3>
                        <Button variant="link" className="text-primary text-[10px] font-black uppercase tracking-widest h-auto p-0 group">
                            View All <ChevronRight size={12} className="ml-1 group-hover:translate-x-1 transition-transform" />
                        </Button>
                    </div>

                    <div className="space-y-4">
                        {jobs?.filter(j => j.id !== '_init').map((job) => (
                            <div key={job.id} className="bg-[#2d1616]/40 border border-white/5 p-5 rounded-[2rem] flex items-center gap-5 hover:bg-white/5 transition-colors group">
                                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm group-hover:bg-primary group-hover:text-white transition-all duration-500">
                                    <Wrench size={28} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-black text-sm uppercase tracking-tighter truncate">{job.category} Mission</p>
                                    <p className="text-[9px] font-bold text-white/30 uppercase tracking-widest mt-1">Ref: #{job.id.substring(0,6).toUpperCase()}</p>
                                </div>
                                <div className="text-right">
                                    <p className="font-black text-lg tracking-tighter">₣ {job.estimatedCost.toLocaleString()}</p>
                                    <span className="text-[8px] bg-green-500/10 text-green-500 px-2 py-0.5 rounded-lg border border-green-500/20 uppercase font-black tracking-widest mt-1 inline-block">Paid</span>
                                </div>
                            </div>
                        ))}
                        {(!jobs || jobs.filter(j => j.id !== '_init').length === 0) && (
                            <div className="py-12 text-center opacity-20 grayscale flex flex-col items-center gap-4">
                                <Sparkles size={48} />
                                <p className="text-[10px] font-black uppercase tracking-[0.3em]">Ledger Quiescent</p>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            <HandymanNav />
        </div>
    );
}
