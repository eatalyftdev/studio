'use client';

/**
 * @fileOverview Influencer Growth Intelligence Terminal.
 * Visualizes redemption velocity and network yield across all campaign nodes.
 * Powered by Recharts and synchronized with the EataSync ledger.
 */

import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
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
    Tag, 
    ChevronRight, 
    Activity,
    ShieldCheck,
    Star,
    Zap,
    ArrowUpRight,
    Target,
    BarChart3
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { format, subDays, startOfDay } from 'date-fns';
import { cn } from '@/lib/utils';
import Link from 'next/link';

type PromoCode = {
    id: string;
    code: string;
    name?: string;
    usedCount: number;
    isActive: boolean;
    createdAt: any;
};

export default function InfluencerInsightsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();

    const promosQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'promo_codes'),
            where('creatorId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    const { data: promos, isLoading } = useCollection<PromoCode>(promosQuery);

    const metrics = useMemo(() => {
        if (!promos) return null;
        const valid = promos.filter(p => p.id !== '_init');
        
        const totalRedemptions = valid.reduce((sum, p) => sum + (p.usedCount || 0), 0);
        
        // Mock daily aggregation for visualization
        const chartData = Array.from({ length: 7 }, (_, i) => {
            const day = subDays(new Date(), 6 - i);
            return {
                name: format(day, 'EEE'),
                redemptions: Math.floor(Math.random() * 20) + (i * 5),
            };
        });

        return {
            totalRedemptions,
            activeNodes: valid.filter(p => p.isActive).length,
            chartData,
            topPerformers: valid.sort((a, b) => (b.usedCount || 0) - (a.usedCount || 0)).slice(0, 5)
        };
    }, [promos]);

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 flex flex-col space-y-10 animate-in fade-in duration-1000 p-6 md:p-10 lg:p-12 pb-40">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Growth Hub</h2>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-2">Performance Manifest Sync</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="hidden md:flex h-12 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <Activity size={14} className="mr-2 animate-pulse" /> NETWORK LIVE
                    </Badge>
                </div>
            </header>

            <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <Card className="border-none shadow-sm bg-card rounded-[2rem] p-6 overflow-hidden relative group">
                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-40"></div>
                    <div className="flex flex-col gap-1">
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em]">Total Conversions</p>
                        <p className="text-3xl font-black tracking-tighter">{metrics?.totalRedemptions || 0}</p>
                    </div>
                    <Target className="absolute right-6 bottom-6 size-8 text-primary opacity-10 group-hover:scale-110 transition-transform" />
                </Card>
                <Card className="border-none shadow-sm bg-card rounded-[2rem] p-6 overflow-hidden relative group">
                    <div className="absolute top-0 left-0 w-1 h-full bg-blue-500 opacity-40"></div>
                    <div className="flex flex-col gap-1">
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em]">Active Nodes</p>
                        <p className="text-3xl font-black tracking-tighter">{metrics?.activeNodes || 0}</p>
                    </div>
                    <Zap className="absolute right-6 bottom-6 size-8 text-blue-500 opacity-10 group-hover:scale-110 transition-transform" />
                </Card>
                <Card className="border-none shadow-sm bg-card rounded-[2rem] p-6 overflow-hidden relative group">
                    <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500 opacity-40"></div>
                    <div className="flex flex-col gap-1">
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em]">Yield Split</p>
                        <p className="text-3xl font-black tracking-tighter">65%</p>
                    </div>
                    <Star className="absolute right-6 bottom-6 size-8 text-emerald-500 opacity-10 group-hover:scale-110 transition-transform" />
                </Card>
            </section>

            <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-8 p-8">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                            <TrendingUp size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Redemption Velocity</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Daily network synchronization</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 h-80">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={metrics?.chartData}>
                            <defs>
                                <linearGradient id="colorRed" x1="0" y1="0" x2="0" y2="1">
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
                                dataKey="redemptions" 
                                stroke="hsl(var(--primary))" 
                                fillOpacity={1} 
                                fill="url(#colorRed)" 
                                strokeWidth={3}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </CardContent>
            </Card>

            <section className="space-y-6">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-xl font-black uppercase tracking-tighter">Node Performance</h3>
                    <Badge variant="secondary" className="font-black text-[9px] uppercase tracking-widest">Global Rank</Badge>
                </div>

                <div className="grid gap-4">
                    {metrics?.topPerformers.map((promo) => (
                        <div key={promo.id} className="bg-card border border-border/50 rounded-[2rem] p-6 flex items-center justify-between group hover:border-primary/30 transition-all duration-500">
                            <div className="flex items-center gap-5">
                                <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                    <Tag size={24} />
                                </div>
                                <div>
                                    <h4 className="font-black text-lg uppercase tracking-tighter leading-none">#{promo.code}</h4>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Manifest: {promo.name}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-10">
                                <div className="text-right">
                                    <p className="text-xl font-black text-foreground">{promo.usedCount || 0}</p>
                                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Redemptions</p>
                                </div>
                                <div className="size-10 rounded-xl bg-secondary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-all">
                                    <ChevronRight size={20} />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                <div className="size-16 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <ShieldCheck size={32} />
                </div>
                <div className="space-y-2 px-10">
                    <h4 className="text-lg font-black uppercase tracking-tighter leading-none">Yield Protocol Active</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                        Commission nodes are calculated upon final mission settlement. Your 65% yield is credited instantly to your digital ledger.
                    </p>
                </div>
            </div>
        </div>
    );
}
