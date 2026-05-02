'use client';

/**
 * @fileOverview LyftCare Professional Analytics Terminal.
 * High-fidelity performance node visualizing mission success and revenue growth.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Area, 
    AreaChart, 
    CartesianGrid, 
    XAxis, 
    YAxis, 
    Tooltip, 
    ResponsiveContainer 
} from 'recharts';
import { 
    ArrowLeft, 
    TrendingUp, 
    Users, 
    Wallet, 
    Baby, 
    ChevronRight, 
    FileText, 
    Activity,
    Clock,
    Target,
    LayoutDashboard,
    Settings,
    Star,
    Award,
    Zap,
    History
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { format, subDays, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import NannyNav from '@/components/nanny/nanny-nav';

type NannyJob = {
    id: string;
    status: string;
    totalCost: number;
    scheduledAt: any;
    duration?: number;
    serviceType?: string;
};

export default function NannyInsightsPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const pathname = usePathname();
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const jobsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'nanny_jobs'),
            where('nannyId', '==', user.uid),
            orderBy('scheduledAt', 'desc')
        );
    }, [user, firestore]);

    const { data: allJobs, isLoading } = useCollection<NannyJob>(jobsQuery);

    const metrics = useMemo(() => {
        if (!allJobs) return null;
        const validJobs = allJobs.filter(j => j.id !== '_init');
        
        let totalRevenue = 0;
        let totalHours = 0;
        let completedCount = 0;
        const chartData: any[] = [];

        // Daily aggregation for the last 7 days
        const dailyData: Record<string, number> = {};
        for(let i=6; i>=0; i--) {
            const d = format(subDays(new Date(), i), 'MMM d');
            dailyData[d] = 0;
        }

        validJobs.forEach(j => {
            const date = j.scheduledAt?.toDate ? format(j.scheduledAt.toDate(), 'MMM d') : 'Unknown';
            
            if (j.status === 'completed') {
                totalRevenue += (j.totalCost || 0);
                totalHours += (j.duration || 4);
                completedCount++;
                if (dailyData[date] !== undefined) {
                    dailyData[date] += j.totalCost;
                }
            }
        });

        Object.entries(dailyData).forEach(([name, yield_amt]) => {
            chartData.push({ name, yield: yield_amt });
        });

        return {
            totalRevenue,
            totalHours,
            tripsCount: completedCount,
            chartData,
            history: validJobs.slice(0, 10)
        };
    }, [allJobs]);

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className={cn("flex min-h-screen text-foreground font-display selection:bg-primary selection:text-white", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <main className="flex-1 max-w-5xl mx-auto w-full p-6 md:p-10 lg:p-12 space-y-10 pb-40">
                
                <header className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Audit Ledger</span>
                        <h1 className="text-3xl font-black uppercase tracking-tighter leading-none">Care Analytics</h1>
                    </div>
                </header>

                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    <Card className="border-none shadow-sm bg-card rounded-[2rem] p-6 overflow-hidden relative group">
                        <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-40"></div>
                        <div className="flex flex-col gap-1">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em]">Gross Yield</p>
                            <p className="text-2xl font-black tracking-tighter">₣{metrics?.totalRevenue.toLocaleString()}</p>
                        </div>
                        <Wallet className="absolute right-6 bottom-6 size-8 text-primary opacity-10 group-hover:scale-110 transition-transform" />
                    </Card>
                    <Card className="border-none shadow-sm bg-card rounded-[2rem] p-6 overflow-hidden relative group">
                        <div className="absolute top-0 left-0 w-1 h-full bg-blue-500 opacity-40"></div>
                        <div className="flex flex-col gap-1">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em]">Care Hours</p>
                            <p className="text-2xl font-black tracking-tighter">{metrics?.totalHours}h</p>
                        </div>
                        <Clock className="absolute right-6 bottom-6 size-8 text-blue-500 opacity-10 group-hover:scale-110 transition-transform" />
                    </Card>
                    <Card className="border-none shadow-sm bg-card rounded-[2rem] p-6 overflow-hidden relative group">
                        <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500 opacity-40"></div>
                        <div className="flex flex-col gap-1">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em]">Success Rate</p>
                            <p className="text-2xl font-black tracking-tighter">100%</p>
                        </div>
                        <Target className="absolute right-6 bottom-6 size-8 text-emerald-500 opacity-10 group-hover:scale-110 transition-transform" />
                    </Card>
                    <Card className="border-none shadow-sm bg-card rounded-[2rem] p-6 overflow-hidden relative group">
                        <div className="absolute top-0 left-0 w-1 h-full bg-orange-500 opacity-40"></div>
                        <div className="flex flex-col gap-1">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em]">Total Missions</p>
                            <p className="text-2xl font-black tracking-tighter">{metrics?.tripsCount}</p>
                        </div>
                        <Activity className="absolute right-6 bottom-6 size-8 text-orange-500 opacity-10 group-hover:scale-110 transition-transform" />
                    </Card>
                </section>

                <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-8 p-8">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                                    <TrendingUp size={20} />
                                </div>
                                <div>
                                    <CardTitle className="text-xl font-black uppercase tracking-tight">Revenue Pulse</CardTitle>
                                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Daily settlement node stream</CardDescription>
                                </div>
                            </div>
                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">Live RTDB</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-8 h-80">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={metrics?.chartData}>
                                <defs>
                                    <linearGradient id="colorYield" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-muted/20" />
                                <XAxis 
                                    dataKey="name" 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fontSize: 10, fontWeight: 'bold' }} 
                                    className="uppercase font-black"
                                />
                                <YAxis hide />
                                <Tooltip 
                                    contentStyle={{ borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 'bold' }}
                                />
                                <Area 
                                    type="monotone" 
                                    dataKey="yield" 
                                    stroke="hsl(var(--primary))" 
                                    fillOpacity={1} 
                                    fill="url(#colorYield)" 
                                    strokeWidth={3}
                                />
                            </AreaChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-xl font-black uppercase tracking-tighter">Mission History</h3>
                        <Link href="/nanny/history" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1.5 group">
                            Full Ledger <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </div>

                    <div className="grid gap-4">
                        {metrics?.history.map((job) => (
                            <div key={job.id} className="bg-card border border-border/50 rounded-[2rem] p-6 flex flex-col md:flex-row items-center justify-between gap-6 group hover:border-primary/30 transition-all duration-500">
                                <div className="flex items-center gap-4 flex-1">
                                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                        <Baby size={24} />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-3">
                                            <span className="font-black text-lg uppercase tracking-tighter truncate">{job.serviceType} Mission</span>
                                        </div>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                                            Ref: #{job.id.substring(0,8).toUpperCase()} • {job.scheduledAt?.toDate ? format(job.scheduledAt.toDate(), 'PPP') : 'N/A'}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-10">
                                    <div className="text-right">
                                        <p className="text-sm font-black text-primary">₣{job.totalCost.toLocaleString()}</p>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Yield</p>
                                    </div>
                                    <Badge className={cn(
                                        "uppercase font-black text-[8px] tracking-widest px-3 py-1",
                                        job.status === 'completed' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" : "bg-primary/10 text-primary border-primary/20"
                                    )}>
                                        {job.status}
                                    </Badge>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>
            </main>

            <NannyNav />
        </div>
    );
}
