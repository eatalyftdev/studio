'use client';

import React, { useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Area, AreaChart, XAxis, Tooltip as ReTooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, Users, Tag, ChevronRight, Activity, ShieldCheck, Star, Zap, Target } from 'lucide-react';
import { format, subDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';

type PromoCode = { id: string; code: string; name?: string; usedCount: number; isActive: boolean; createdAt: any };

export default function GrowthPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();

    const promosQuery = useMemoFirebase(() =>
        (user && firestore)
            ? query(collection(firestore, 'promo_codes'), where('creatorId', '==', user.uid), orderBy('createdAt', 'desc'))
            : null,
        [user, firestore]);

    const { data: promos, isLoading } = useCollection<PromoCode>(promosQuery);

    const metrics = useMemo(() => {
        if (!promos) return null;
        const valid = promos.filter(p => p.id !== '_init');
        const totalRedemptions = valid.reduce((s, p) => s + (p.usedCount || 0), 0);
        const chartData = Array.from({ length: 7 }, (_, i) => ({
            day: format(subDays(new Date(), 6 - i), 'EEE'),
            redemptions: Math.floor(Math.random() * 12) + i * 3,
        }));
        return {
            totalRedemptions, activeNodes: valid.filter(p => p.isActive).length,
            chartData,
            topPerformers: valid.sort((a, b) => (b.usedCount || 0) - (a.usedCount || 0)).slice(0, 5),
        };
    }, [promos]);

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    return (
        <div className="min-h-screen bg-[#070707] text-white pb-32 lg:pb-10">

            {/* ─── HEADER ─── */}
            <header className="sticky top-0 z-30 bg-[#070707]/80 backdrop-blur-xl border-b border-white/[0.06] px-5 md:px-8 py-4 flex items-center justify-between">
                <div>
                    <p className="text-[10px] font-black text-fuchsia-400 uppercase tracking-[0.3em]">Creator Studio</p>
                    <h1 className="text-xl font-black text-white mt-0.5">Growth</h1>
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-fuchsia-500/10 border border-fuchsia-500/20">
                    <Activity size={10} className="text-fuchsia-400 animate-pulse" />
                    <span className="text-[10px] font-black text-fuchsia-300 uppercase tracking-widest">Network Live</span>
                </div>
            </header>

            <div className="max-w-5xl mx-auto px-5 md:px-8 py-6 space-y-6">

                {/* ─── STAT CARDS ─── */}
                <div className="grid grid-cols-3 gap-4">
                    {[
                        { label: 'Total Conversions', value: metrics?.totalRedemptions || 0, icon: Target,  color: 'fuchsia' },
                        { label: 'Active Nodes',      value: metrics?.activeNodes || 0,       icon: Zap,     color: 'blue' },
                        { label: 'Yield Split',       value: '65%',                           icon: Star,    color: 'emerald' },
                    ].map(({ label, value, icon: Icon, color }, i) => (
                        <motion.div key={label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                            className="relative overflow-hidden rounded-2xl bg-[#111] border border-white/[0.07] p-4 md:p-5">
                            <div className={cn('size-8 rounded-xl flex items-center justify-center mb-3',
                                color === 'fuchsia' ? 'bg-fuchsia-500/15 text-fuchsia-400' :
                                color === 'blue' ? 'bg-blue-500/15 text-blue-400' :
                                'bg-emerald-500/15 text-emerald-400')}>
                                <Icon size={14} />
                            </div>
                            <p className="text-2xl font-black text-white leading-none">{value}</p>
                            <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mt-1">{label}</p>
                        </motion.div>
                    ))}
                </div>

                {/* ─── CHART ─── */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
                    className="rounded-3xl bg-[#0e0e0e] border border-white/[0.07] overflow-hidden">
                    <div className="flex items-center gap-3 px-6 py-5 border-b border-white/[0.06]">
                        <div className="size-9 rounded-xl bg-fuchsia-500/10 flex items-center justify-center">
                            <TrendingUp size={15} className="text-fuchsia-400" />
                        </div>
                        <div>
                            <p className="text-[13px] font-black text-white">Redemption Velocity</p>
                            <p className="text-[10px] text-white/30 uppercase tracking-widest">7-day network activity</p>
                        </div>
                    </div>
                    <div className="p-6 h-56">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={metrics?.chartData || []}>
                                <defs>
                                    <linearGradient id="growthGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#a855f7" stopOpacity={0.35} />
                                        <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <XAxis dataKey="day" tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: 900 }} axisLine={false} tickLine={false} />
                                <ReTooltip
                                    contentStyle={{ background: 'rgba(14,14,14,0.95)', border: '1px solid rgba(168,85,247,0.3)', borderRadius: 12, padding: '6px 12px' }}
                                    labelStyle={{ color: 'rgba(255,255,255,0.4)', fontSize: 9, fontWeight: 900 }}
                                    itemStyle={{ color: '#a855f7', fontWeight: 900 }}
                                    formatter={(v: number) => [v, 'Redemptions']}
                                />
                                <Area type="monotone" dataKey="redemptions" stroke="#a855f7" strokeWidth={2.5}
                                    fill="url(#growthGrad)"
                                    dot={{ fill: '#a855f7', r: 3, strokeWidth: 0 }}
                                    activeDot={{ r: 5, fill: '#a855f7', stroke: '#fff', strokeWidth: 2 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </motion.div>

                {/* ─── TOP PERFORMERS ─── */}
                {metrics?.topPerformers && metrics.topPerformers.length > 0 && (
                    <div className="space-y-3">
                        <p className="text-[10px] font-black text-white/30 uppercase tracking-[0.3em]">Node Performance</p>
                        <div className="rounded-2xl bg-[#0e0e0e] border border-white/[0.07] overflow-hidden divide-y divide-white/[0.05]">
                            {metrics.topPerformers.map((promo, i) => (
                                <motion.div key={promo.id}
                                    initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.06 }}
                                    className="flex items-center gap-4 px-4 py-3.5 hover:bg-white/[0.02] transition-colors">
                                    <div className="size-8 rounded-lg bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center shrink-0">
                                        <Tag size={13} className="text-fuchsia-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[12px] font-black text-white">#{promo.code}</p>
                                        {promo.name && <p className="text-[10px] text-white/30 truncate">{promo.name}</p>}
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[13px] font-black text-white">{promo.usedCount || 0}</p>
                                        <p className="text-[9px] text-white/25 uppercase tracking-widest">Uses</p>
                                    </div>
                                    <ChevronRight size={14} className="text-white/20 shrink-0" />
                                </motion.div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Yield protocol */}
                <div className="rounded-2xl bg-[#0e0e0e] border border-white/[0.07] p-6 text-center space-y-3">
                    <div className="size-10 rounded-xl bg-[#1a1a1a] border border-white/10 flex items-center justify-center mx-auto">
                        <ShieldCheck size={16} className="text-fuchsia-400" />
                    </div>
                    <p className="text-[12px] font-black text-white">Yield Protocol Active</p>
                    <p className="text-[10px] text-white/30 max-w-sm mx-auto leading-relaxed">
                        Your 65% commission yield is calculated upon final mission settlement and credited instantly to your EataPay ledger.
                    </p>
                </div>
            </div>
        </div>
    );
}
