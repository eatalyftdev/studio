'use client';

import React, { useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, where, orderBy, doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Area, AreaChart, XAxis, YAxis, Tooltip as ReTooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, Tag, ChevronRight, Activity, ShieldCheck, Target, Zap, Sun, Moon, Users, BarChart2 } from 'lucide-react';
import { format, subDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import { useCreatorTheme } from '@/components/creators/theme-context';

type PromoCode = { id: string; code: string; name?: string; usedCount: number; isActive: boolean; createdAt: any };

function ChartTooltip({ active, payload, isDark }: any) {
    if (!active || !payload?.length) return null;
    return (
        <div className={cn('px-3 py-2 rounded-xl text-xs font-bold shadow-xl border',
            isDark ? 'bg-[#1a1a1a] border-white/10 text-white' : 'bg-white border-gray-200 text-gray-900')}>
            <span className="text-[#f20d0d]">{payload[0].value} redemptions</span>
        </div>
    );
}

export default function GrowthPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { isDark, toggleTheme } = useCreatorTheme();

    const promosQuery = useMemoFirebase(() =>
        (user && firestore) ? query(collection(firestore, 'promo_codes'), where('creatorId', '==', user.uid), orderBy('createdAt', 'desc')) : null,
        [user, firestore]);
    const statsRef = useMemoFirebase(() => (user && firestore) ? doc(firestore, 'creator_stats', user.uid) : null, [user, firestore]);

    const { data: promos, isLoading } = useCollection<PromoCode>(promosQuery);
    const { data: stats } = useDoc<any>(statsRef);

    const metrics = useMemo(() => {
        const valid = (promos || []).filter(p => p.id !== '_init');
        const totalRedemptions = valid.reduce((s, p) => s + (p.usedCount || 0), 0);
        const chartData = stats?.earningsTrend
            ? stats.earningsTrend.map((d: any) => ({ day: d.day, redemptions: Math.round(d.amount / 1000) }))
            : Array.from({ length: 7 }, (_, i) => ({ day: format(subDays(new Date(), 6 - i), 'EEE'), redemptions: Math.floor(Math.random() * 20) }));
        return {
            totalRedemptions, activeNodes: valid.filter(p => p.isActive).length,
            chartData,
            topPerformers: [...valid].sort((a, b) => (b.usedCount || 0) - (a.usedCount || 0)).slice(0, 5),
            conversionRate: stats?.conversions ?? 0,
            totalInvites:   stats?.invites ?? 0,
        };
    }, [promos, stats]);

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    const bg   = isDark ? 'bg-[#070707]'         : 'bg-[#f2f2f2]';
    const card = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const txt  = isDark ? 'text-white'            : 'text-gray-900';
    const sub  = isDark ? 'text-white/40'         : 'text-gray-400';
    const sub2 = isDark ? 'text-white/25'         : 'text-gray-400';
    const div  = isDark ? 'divide-white/[0.05]'   : 'divide-gray-100';

    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>

            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4 flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <div>
                    <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Creators Hub</p>
                    <h1 className={cn('text-xl font-black mt-0.5', txt)}>Growth</h1>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={toggleTheme}
                        className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                            isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                        {isDark ? <Sun size={15} /> : <Moon size={15} />}
                    </button>
                    <div className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-full border',
                        isDark ? 'bg-[#f20d0d]/10 border-[#f20d0d]/20' : 'bg-red-50 border-red-200')}>
                        <Activity size={10} className="text-[#f20d0d] animate-pulse" />
                        <span className="text-[10px] font-black text-[#f20d0d] uppercase tracking-widest">Live</span>
                    </div>
                </div>
            </header>

            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">

                {/* Stat cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                        { label: 'Total Conversions', value: metrics.totalRedemptions, icon: Target,   color: 'text-[#f20d0d]', bg: 'bg-[#f20d0d]/10', border: 'border-[#f20d0d]/20' },
                        { label: 'Active Nodes',       value: metrics.activeNodes,      icon: Zap,      color: 'text-blue-400',   bg: 'bg-blue-500/10',  border: 'border-blue-500/20' },
                        { label: 'Total Invites',      value: metrics.totalInvites,     icon: Users,    color: 'text-emerald-400',bg: 'bg-emerald-500/10',border: 'border-emerald-500/20' },
                        { label: 'Conversion Rate',    value: `${metrics.conversionRate.toFixed(1)}%`, icon: BarChart2, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
                    ].map(({ label, value, icon: Icon, color, bg: iBg, border: iBorder }, i) => (
                        <motion.div key={label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                            className={cn('relative rounded-2xl border p-4', card)}>
                            <div className={cn('size-8 rounded-xl flex items-center justify-center mb-3 border', iBg, iBorder)}>
                                <Icon size={14} className={color} />
                            </div>
                            <p className={cn('text-2xl font-black leading-none', txt)}>{value}</p>
                            <p className={cn('text-[9px] font-bold uppercase tracking-widest mt-1', sub)}>{label}</p>
                        </motion.div>
                    ))}
                </div>

                {/* Chart */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
                    className={cn('rounded-3xl border overflow-hidden', card)}>
                    <div className={cn('flex items-center gap-3 px-6 py-5 border-b', isDark ? 'border-white/[0.06]' : 'border-gray-100')}>
                        <div className="size-9 rounded-xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center">
                            <TrendingUp size={15} className="text-[#f20d0d]" />
                        </div>
                        <div>
                            <p className={cn('text-[13px] font-black', txt)}>Redemption Velocity</p>
                            <p className={cn('text-[10px] uppercase tracking-widest', sub)}>7-day network activity</p>
                        </div>
                    </div>
                    <div className="p-6 h-56">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={metrics.chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="growthGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%"  stopColor="#f20d0d" stopOpacity={0.35} />
                                        <stop offset="95%" stopColor="#f20d0d" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <XAxis dataKey="day" tick={{ fill: isDark ? 'rgba(255,255,255,0.3)' : '#9ca3af', fontSize: 10, fontWeight: 900 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: isDark ? 'rgba(255,255,255,0.3)' : '#9ca3af', fontSize: 10 }} axisLine={false} tickLine={false} />
                                <ReTooltip content={<ChartTooltip isDark={isDark} />} cursor={{ stroke: isDark ? 'rgba(255,255,255,0.1)' : '#e5e7eb', strokeWidth: 1 }} />
                                <Area type="monotone" dataKey="redemptions" stroke="#f20d0d" strokeWidth={2.5} fill="url(#growthGrad)"
                                    dot={{ fill: '#f20d0d', r: 3, strokeWidth: 0 }}
                                    activeDot={{ r: 5, fill: '#f20d0d', stroke: '#fff', strokeWidth: 2 }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </motion.div>

                {/* Top performers */}
                {metrics.topPerformers.length > 0 && (
                    <div className="space-y-3">
                        <p className={cn('text-[10px] font-black uppercase tracking-[0.3em]', sub)}>Top Performing Codes</p>
                        <div className={cn('rounded-2xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                            {metrics.topPerformers.map((promo, i) => (
                                <motion.div key={promo.id}
                                    initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.06 }}
                                    className={cn('flex items-center gap-4 px-4 py-3.5 transition-colors',
                                        isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-gray-50')}>
                                    <div className="size-8 rounded-lg bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center shrink-0">
                                        <Tag size={13} className="text-[#f20d0d]" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className={cn('text-[12px] font-black', txt)}>#{promo.code}</p>
                                        {promo.name && <p className={cn('text-[10px] truncate', sub)}>{promo.name}</p>}
                                    </div>
                                    <div className="text-right">
                                        <p className={cn('text-[13px] font-black', txt)}>{promo.usedCount || 0}</p>
                                        <p className={cn('text-[9px] uppercase tracking-widest', sub2)}>Uses</p>
                                    </div>
                                    <ChevronRight size={14} className={sub2} />
                                </motion.div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Protocol badge */}
                <div className={cn('rounded-2xl border p-6 text-center space-y-3', card)}>
                    <div className={cn('size-10 rounded-xl flex items-center justify-center mx-auto border',
                        isDark ? 'bg-white/5 border-white/10' : 'bg-gray-100 border-gray-200')}>
                        <ShieldCheck size={16} className="text-[#f20d0d]" />
                    </div>
                    <p className={cn('text-[12px] font-black', txt)}>Yield Protocol Active</p>
                    <p className={cn('text-[10px] max-w-sm mx-auto leading-relaxed', sub)}>
                        Your 65% commission yield is calculated on final mission settlement and credited instantly to your EataPay ledger.
                    </p>
                </div>
            </div>
        </div>
    );
}
