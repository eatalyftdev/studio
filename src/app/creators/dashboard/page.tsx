'use client';

import React, { useState, useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import {
    collection, query, orderBy, limit, doc,
} from 'firebase/firestore';
import {
    Copy, Share2, Bell, Sun, Moon, TrendingUp, TrendingDown,
    MousePointerClick, UserPlus, Send, BarChart2,
    Trophy, Crown, Medal, Lock, Gift, CheckCircle2,
    Wallet, Star, Heart, ChevronRight, Users,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format, subDays } from 'date-fns';
import {
    AreaChart, Area, XAxis, YAxis, Tooltip as ReTooltip, ResponsiveContainer,
} from 'recharts';
import { useCreatorTheme } from '@/components/creators/theme-context';

/* ─────────────────────────────────────────────────────────── types ── */
type CreatorStats = {
    clicks: number; signups: number; invites: number; conversions: number;
    totalEarnings: number; weeklyGrowthPct: number;
    earningsTrend: { day: string; amount: number }[];
    clicksGrowth: number; signupsGrowth: number; invitesGrowth: number; conversionGrowth: number;
};
type LeaderEntry = { id: string; displayName: string; handle?: string; photoURL?: string; totalEarnings: number };
type MilestoneDef = { id: string; order: number; invitesRequired: number; label: string; rewardLabel: string; rewardType: string };
type CreatorProgress = { totalInvites: number; completedMilestoneIds: string[] };
type Payout = { id: string; amount: number; status: string; createdAt: any };

/* ─────────────────────────────────────────────────────── constants ── */
const DEFAULT_MILESTONES: MilestoneDef[] = [
    { id: 'm10',  order: 1, invitesRequired: 10,  label: '10 Invites',  rewardLabel: '5,000 FCFA',    rewardType: 'cash' },
    { id: 'm50',  order: 2, invitesRequired: 50,  label: '50 Invites',  rewardLabel: '25,000 FCFA',   rewardType: 'cash' },
    { id: 'm100', order: 3, invitesRequired: 100, label: '100 Invites', rewardLabel: '250,000 FCFA',  rewardType: 'cash' },
    { id: 'm500', order: 4, invitesRequired: 500, label: '500 Invites', rewardLabel: '1.5M FCFA + Gold Tier', rewardType: 'cash+tier' },
];

const DEFAULT_CHART: { day: string; amount: number }[] = Array.from({ length: 7 }, (_, i) => ({
    day: format(subDays(new Date(), 6 - i), 'EEE'),
    amount: 0,
}));

/* ─────────────────────────────────────────────────── custom tooltip ── */
function ChartTooltip({ active, payload, isDark }: any) {
    if (!active || !payload?.length) return null;
    return (
        <div className={cn('px-3 py-2 rounded-xl text-xs font-bold shadow-xl border',
            isDark ? 'bg-[#1a1a1a] border-white/10 text-white' : 'bg-white border-gray-200 text-gray-900')}>
            <span className="text-[#f20d0d]">{(payload[0].value as number).toLocaleString()} FCFA</span>
        </div>
    );
}

/* ─────────────────────────────────────────────────── rank decoration ── */
function RankBadge({ rank }: { rank: number }) {
    if (rank === 1) return <Crown size={16} className="text-yellow-400 shrink-0" />;
    if (rank === 2) return <Medal size={16} className="text-slate-300 shrink-0" />;
    if (rank === 3) return <Medal size={16} className="text-amber-600 shrink-0" />;
    return <span className="text-[11px] font-black text-white/40 w-4 text-center shrink-0">{rank}</span>;
}

/* ══════════════════════════════════════════════════════════ PAGE ══ */
export default function CreatorsDashboardPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { isDark, toggleTheme } = useCreatorTheme();
    const [chartRange, setChartRange] = useState<'week' | 'month'>('week');
    const [copying, setCopying] = useState(false);

    const firstName = user?.displayName?.split(' ')[0] ?? 'Champion';

    /* ── Firestore refs ── */
    const statsRef     = useMemoFirebase(() => user && firestore ? doc(firestore, 'creator_stats',    user.uid) : null, [user, firestore]);
    const walletRef    = useMemoFirebase(() => user && firestore ? doc(firestore, 'wallets',           user.uid) : null, [user, firestore]);
    const profileRef   = useMemoFirebase(() => user && firestore ? doc(firestore, 'influencers',      user.uid) : null, [user, firestore]);
    const progressRef  = useMemoFirebase(() => user && firestore ? doc(firestore, 'creator_progress', user.uid) : null, [user, firestore]);

    const leaderboardQ = useMemoFirebase(() =>
        firestore ? query(collection(firestore, 'creator_leaderboard'), orderBy('totalEarnings', 'desc'), limit(5)) : null,
        [firestore]);
    const milestonesQ  = useMemoFirebase(() =>
        firestore ? query(collection(firestore, 'creator_milestones'), orderBy('order', 'asc')) : null,
        [firestore]);
    const payoutsQ     = useMemoFirebase(() =>
        user && firestore ? query(collection(firestore, `creator_payouts/${user.uid}/history`), orderBy('createdAt', 'desc'), limit(1)) : null,
        [user, firestore]);

    /* ── Data hooks ── */
    const { data: stats }      = useDoc<CreatorStats>(statsRef);
    const { data: wallet }     = useDoc<any>(walletRef);
    const { data: profile }    = useDoc<any>(profileRef);
    const { data: progress }   = useDoc<CreatorProgress>(progressRef);
    const { data: leaderboard }  = useCollection<LeaderEntry>(leaderboardQ);
    const { data: milestonesFS } = useCollection<MilestoneDef>(milestonesQ);
    const { data: payouts }      = useCollection<Payout>(payoutsQ);

    /* ── Derived values ── */
    const totalEarnings   = stats?.totalEarnings ?? wallet?.balance ?? 0;
    const weeklyGrowth    = stats?.weeklyGrowthPct ?? 0;
    const promoCode       = profile?.promoCode ?? `EATA${(user?.uid?.slice(0,6) ?? 'LYFT47').toUpperCase()}`;
    const totalInvites    = progress?.totalInvites ?? 0;
    const completedIds    = progress?.completedMilestoneIds ?? [];
    const milestones      = (milestonesFS?.length ?? 0) > 0 ? milestonesFS! : DEFAULT_MILESTONES;
    const recentPayout    = payouts?.[0];
    const chartData       = stats?.earningsTrend ?? DEFAULT_CHART;

    const nextMilestone   = useMemo(() =>
        milestones.find(m => !completedIds.includes(m.id)),
        [milestones, completedIds]);
    const nextTarget      = nextMilestone?.invitesRequired ?? 100;
    const progressPct     = Math.min(100, Math.round((totalInvites / nextTarget) * 100));

    /* ── Theme helpers ── */
    const bg    = isDark ? 'bg-[#070707]'         : 'bg-[#f2f2f2]';
    const card  = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const card2 = isDark ? 'bg-[#141414] border-white/[0.07]' : 'bg-gray-50 border-gray-200';
    const txt   = isDark ? 'text-white'            : 'text-gray-900';
    const sub   = isDark ? 'text-white/50'         : 'text-gray-500';
    const sub2  = isDark ? 'text-white/25'         : 'text-gray-400';
    const div   = isDark ? 'border-white/[0.07]'   : 'border-gray-200';

    /* ── Actions ── */
    const copyCode = async () => {
        if (copying) return;
        setCopying(true);
        try { await navigator.clipboard.writeText(promoCode); } catch {}
        toast({ title: 'Copied!', description: `${promoCode} is ready to share` });
        setTimeout(() => setCopying(false), 2000);
    };

    const shareWhatsApp = () => {
        const msg = `Use my EataLyft code ${promoCode} and get rewards on your first booking! 🚀`;
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    };

    const shareNow = async () => {
        const msg = `Use my EataLyft code ${promoCode} and get rewards on your first booking! 🚀`;
        if (navigator.share) {
            try { await navigator.share({ text: msg }); } catch {}
        } else {
            shareWhatsApp();
        }
    };

    /* ═══════════════════════════════════════════ RENDER ═════════════ */
    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>

            {/* ══ HEADER ══ */}
            <header className={cn(
                'sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4',
                'flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200'
            )}>
                <div>
                    <p className={cn('text-[22px] font-black tracking-tight leading-none', txt)}>
                        Creators <span className="text-[#f20d0d]">Hub</span>
                    </p>
                    <p className={cn('text-[11px] mt-0.5', sub)}>
                        Welcome back, {firstName}! 🔥 Keep sharing, keep earning.
                    </p>
                </div>
                <div className="flex items-center gap-2.5">
                    <button onClick={toggleTheme}
                        className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                            isDark ? 'bg-white/5 hover:bg-white/10 text-white/50' : 'bg-gray-100 hover:bg-gray-200 text-gray-500')}>
                        {isDark ? <Sun size={16} /> : <Moon size={16} />}
                    </button>
                    <div className="relative">
                        <button className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                            isDark ? 'bg-white/5 hover:bg-white/10 text-white/50' : 'bg-gray-100 hover:bg-gray-200 text-gray-500')}>
                            <Bell size={16} />
                        </button>
                        <span className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-[#f20d0d] flex items-center justify-center text-[8px] font-black text-white">3</span>
                    </div>
                    <Avatar className="size-9 ring-2 ring-[#f20d0d]/30 ring-offset-1 ring-offset-transparent">
                        <AvatarImage src={user?.photoURL ?? undefined} />
                        <AvatarFallback className="bg-[#f20d0d]/20 text-[#f20d0d] text-xs font-black">
                            {firstName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                </div>
            </header>

            <div className="max-w-2xl lg:max-w-6xl mx-auto px-4 sm:px-5 lg:px-8 py-6 space-y-5">

                {/* ══ ROW 1: Earnings hero + Promo code ══ */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                    {/* Total Earnings card */}
                    <div className={cn('rounded-2xl border p-5 relative overflow-hidden', card)}>
                        <div className="absolute inset-0 bg-gradient-to-br from-[#f20d0d]/5 to-transparent pointer-events-none" />
                        <div className="flex items-center justify-between mb-3">
                            <p className={cn('text-[11px] font-bold uppercase tracking-widest', sub)}>Total Earnings</p>
                            <button className={cn('size-6 flex items-center justify-center', sub)}>
                                <BarChart2 size={14} />
                            </button>
                        </div>
                        <p className={cn('text-3xl font-black tracking-tight leading-none', txt)}>
                            {totalEarnings.toLocaleString()} <span className="text-[#f20d0d] text-xl">FCFA</span>
                        </p>
                        <div className="flex items-center gap-1.5 mt-2">
                            {weeklyGrowth >= 0
                                ? <TrendingUp size={13} className="text-emerald-400" />
                                : <TrendingDown size={13} className="text-red-400" />}
                            <span className={cn('text-[11px] font-bold', weeklyGrowth >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                                {weeklyGrowth >= 0 ? '+' : ''}{weeklyGrowth}% this week
                            </span>
                        </div>
                        {/* Mini sparkline */}
                        <div className="mt-3 h-12">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="miniGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%"  stopColor="#f20d0d" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#f20d0d" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <Area type="monotone" dataKey="amount" stroke="#f20d0d" strokeWidth={2} fill="url(#miniGrad)" dot={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* Promo code card */}
                    <div className={cn('rounded-2xl border p-5 flex flex-col gap-4', card)}>
                        <p className={cn('text-[11px] font-bold uppercase tracking-widest', sub)}>Your Promo Code</p>
                        <div className={cn('flex items-center justify-between rounded-xl border px-4 py-3', div, isDark ? 'bg-[#1a1a1a]' : 'bg-gray-50')}>
                            <span className={cn('font-black text-xl tracking-[0.2em]', txt)}>{promoCode}</span>
                            <button onClick={copyCode}
                                className={cn('size-8 rounded-lg flex items-center justify-center transition-colors',
                                    copying ? 'text-emerald-400' : isDark ? 'text-white/40 hover:text-white' : 'text-gray-400 hover:text-gray-900')}>
                                {copying ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                            </button>
                        </div>
                        <button onClick={shareWhatsApp}
                            className="w-full h-11 rounded-xl bg-[#f20d0d] hover:bg-[#d40b0b] active:scale-95 transition-all text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#f20d0d]/20">
                            <Share2 size={15} /> Share &amp; Earn
                        </button>
                    </div>
                </div>

                {/* ══ ROW 2: Share message card ══ */}
                <div className={cn('rounded-2xl border p-5', card)}>
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                                <p className={cn('text-[11px] font-bold uppercase tracking-widest', sub)}>Share this message</p>
                                <span className="size-5 rounded-full bg-[#25D366] flex items-center justify-center text-white text-[9px] font-black">W</span>
                            </div>
                            <p className={cn('text-sm leading-relaxed', sub)}>
                                Use my EataLyft code{' '}
                                <span className="text-[#f20d0d] font-black">{promoCode}</span>{' '}
                                and get rewards on your first booking! 🚀
                            </p>
                        </div>
                        <button onClick={copyCode}
                            className={cn('size-9 shrink-0 rounded-xl flex items-center justify-center transition-colors',
                                isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                            <Copy size={14} />
                        </button>
                    </div>
                    <button onClick={shareNow}
                        className="mt-4 w-full h-11 rounded-xl bg-[#f20d0d] hover:bg-[#d40b0b] active:scale-95 transition-all text-white font-black text-sm shadow-lg shadow-[#f20d0d]/20">
                        Share Now
                    </button>
                </div>

                {/* ══ ROW 3: Stats (4 cols) ══ */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                        { label: 'Clicks',     value: (stats?.clicks     ?? 0).toLocaleString(), growth: stats?.clicksGrowth     ?? 0, icon: MousePointerClick },
                        { label: 'Signups',    value: (stats?.signups    ?? 0).toLocaleString(), growth: stats?.signupsGrowth    ?? 0, icon: UserPlus },
                        { label: 'Invites',    value: (stats?.invites    ?? 0).toLocaleString(), growth: stats?.invitesGrowth    ?? 0, icon: Send },
                        { label: 'Conversion', value: `${(stats?.conversions ?? 0).toFixed(1)}%`, growth: stats?.conversionGrowth ?? 0, icon: TrendingUp },
                    ].map(({ label, value, growth, icon: Icon }) => (
                        <div key={label} className={cn('rounded-2xl border p-4', card)}>
                            <div className="flex items-center gap-2 mb-2">
                                <Icon size={14} className={sub} />
                                <p className={cn('text-[10px] font-bold uppercase tracking-widest', sub)}>{label}</p>
                            </div>
                            <p className={cn('text-xl font-black', txt)}>{value}</p>
                            <div className="flex items-center gap-1 mt-1">
                                {growth >= 0
                                    ? <TrendingUp size={10} className="text-emerald-400" />
                                    : <TrendingDown size={10} className="text-red-400" />}
                                <span className={cn('text-[10px] font-bold', growth >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                                    {growth >= 0 ? '+' : ''}{growth}%
                                </span>
                            </div>
                        </div>
                    ))}
                </div>

                {/* ══ ROW 4: Chart + Leaderboard ══ */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                    {/* Earnings Overview chart */}
                    <div className={cn('rounded-2xl border p-5', card)}>
                        <div className="flex items-center justify-between mb-4">
                            <p className={cn('text-sm font-black', txt)}>Earnings Overview</p>
                            <div className={cn('flex items-center rounded-xl overflow-hidden border text-[10px] font-black', div)}>
                                {(['week', 'month'] as const).map(r => (
                                    <button key={r} onClick={() => setChartRange(r)}
                                        className={cn('px-3 py-1.5 transition-colors uppercase tracking-widest',
                                            chartRange === r
                                                ? 'bg-[#f20d0d] text-white'
                                                : isDark ? 'text-white/40 hover:text-white' : 'text-gray-400 hover:text-gray-700')}>
                                        {r === 'week' ? 'This Week' : 'Month'}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <ResponsiveContainer width="100%" height={180}>
                            <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="earningsGrad" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%"  stopColor="#f20d0d" stopOpacity={0.35} />
                                        <stop offset="95%" stopColor="#f20d0d" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <XAxis dataKey="day" tick={{ fontSize: 10, fill: isDark ? 'rgba(255,255,255,0.3)' : '#9ca3af' }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fontSize: 10, fill: isDark ? 'rgba(255,255,255,0.3)' : '#9ca3af' }} axisLine={false} tickLine={false}
                                    tickFormatter={v => v >= 1000 ? `${v/1000}K` : String(v)} />
                                <ReTooltip content={<ChartTooltip isDark={isDark} />} cursor={{ stroke: isDark ? 'rgba(255,255,255,0.1)' : '#e5e7eb', strokeWidth: 1 }} />
                                <Area type="monotone" dataKey="amount" stroke="#f20d0d" strokeWidth={2.5} fill="url(#earningsGrad)" dot={false} activeDot={{ r: 4, fill: '#f20d0d', stroke: 'none' }} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>

                    {/* Leaderboard */}
                    <div className={cn('rounded-2xl border p-5', card)}>
                        <div className="flex items-center justify-between mb-4">
                            <p className={cn('text-sm font-black', txt)}>Leaderboard</p>
                            <Link href="/creators/referrals" className="text-[11px] font-black text-[#f20d0d] hover:opacity-80 transition-opacity flex items-center gap-1">
                                See all <ChevronRight size={11} />
                            </Link>
                        </div>
                        <div className="space-y-3">
                            {(leaderboard && leaderboard.length > 0 ? leaderboard : [
                                { id: '1', displayName: 'King David',   totalEarnings: 785000 },
                                { id: '2', displayName: 'Queen Esther', totalEarnings: 612000 },
                                { id: '3', displayName: 'Young Boss',   totalEarnings: 487500 },
                                { id: '4', displayName: 'Afro Queen',   totalEarnings: 412000 },
                            ] as LeaderEntry[]).map((entry, idx) => (
                                <div key={entry.id} className={cn(
                                    'flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors',
                                    idx === 2 ? 'bg-[#f20d0d]/10 border border-[#f20d0d]/20' : isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-gray-50'
                                )}>
                                    <RankBadge rank={idx + 1} />
                                    <Avatar className={cn('size-8 shrink-0', idx === 0 ? 'ring-2 ring-yellow-400/50' : idx === 1 ? 'ring-2 ring-slate-300/50' : idx === 2 ? 'ring-2 ring-[#f20d0d]/50' : '')}>
                                        <AvatarImage src={entry.photoURL} />
                                        <AvatarFallback className="bg-[#f20d0d]/20 text-[#f20d0d] text-[10px] font-black">
                                            {entry.displayName.charAt(0)}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1 min-w-0">
                                        <p className={cn('text-[12px] font-black truncate', txt)}>{entry.displayName}</p>
                                        {entry.handle && <p className={cn('text-[10px]', sub2)}>@{entry.handle}</p>}
                                    </div>
                                    <p className={cn('text-[12px] font-black shrink-0', idx === 2 ? 'text-[#f20d0d]' : txt)}>
                                        {entry.totalEarnings.toLocaleString()} <span className={cn('text-[9px]', sub)}>FCFA</span>
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ══ ROW 5: Milestones + Next Reward ══ */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                    {/* Milestone track */}
                    <div className={cn('rounded-2xl border p-5', card)}>
                        <p className={cn('text-sm font-black mb-5', txt)}>Reward Milestones</p>
                        <div className="relative flex items-start justify-between">
                            {/* Connecting line */}
                            <div className={cn('absolute top-5 left-0 right-0 h-0.5', isDark ? 'bg-white/10' : 'bg-gray-200')} />
                            <div className="absolute top-5 left-0 h-0.5 bg-[#f20d0d] transition-all duration-700"
                                style={{ width: `${Math.min(100, (completedIds.length / milestones.length) * 100)}%` }} />

                            {milestones.map((m) => {
                                const done     = completedIds.includes(m.id);
                                const isNext   = m.id === nextMilestone?.id;
                                const locked   = !done && !isNext;
                                return (
                                    <div key={m.id} className="relative flex flex-col items-center gap-2 z-10" style={{ flex: '1 1 0' }}>
                                        <div className={cn(
                                            'size-10 rounded-full flex items-center justify-center border-2 transition-all',
                                            done   ? 'bg-[#f20d0d] border-[#f20d0d] text-white'
                                                   : isNext ? 'bg-[#f20d0d]/10 border-[#f20d0d] text-[#f20d0d]'
                                                   : isDark ? 'bg-[#1a1a1a] border-white/10 text-white/20'
                                                   : 'bg-gray-100 border-gray-200 text-gray-300'
                                        )}>
                                            {done   ? <CheckCircle2 size={16} />
                                                    : isNext ? <Gift size={16} />
                                                    : <Lock size={14} />}
                                        </div>
                                        <div className="text-center">
                                            <p className={cn('text-[9px] font-black', done ? 'text-[#f20d0d]' : isNext ? txt : sub2)}>{m.label}</p>
                                            <p className={cn('text-[8px] mt-0.5 font-bold',
                                                done ? 'text-emerald-400' : isNext ? 'text-[#f20d0d]' : sub2)}>
                                                {done ? 'Completed' : isNext ? 'In Progress' : 'Locked'}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Next Reward card */}
                    <div className={cn('rounded-2xl border p-5 flex flex-col gap-4', card)}>
                        <p className={cn('text-sm font-black', txt)}>Next Reward</p>
                        <div className="flex items-center gap-4">
                            <div className="size-14 rounded-2xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center shrink-0">
                                <Gift size={24} className="text-[#f20d0d]" />
                            </div>
                            <div>
                                <p className={cn('text-2xl font-black', txt)}>
                                    {nextMilestone?.rewardLabel ?? '250,000 FCFA'}
                                </p>
                                <p className={cn('text-[11px] mt-0.5', sub)}>
                                    Reach {nextMilestone?.invitesRequired ?? 100} invites to unlock
                                </p>
                            </div>
                        </div>
                        {/* Progress bar */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <span className={cn('text-[10px] font-bold', sub)}>{totalInvites} / {nextTarget} invites</span>
                                <span className="text-[10px] font-black text-[#f20d0d]">{progressPct}%</span>
                            </div>
                            <div className={cn('h-2.5 rounded-full overflow-hidden', isDark ? 'bg-white/10' : 'bg-gray-200')}>
                                <div className="h-full bg-[#f20d0d] rounded-full transition-all duration-700"
                                    style={{ width: `${progressPct}%` }} />
                            </div>
                        </div>
                        <Link href="/creators/rewards"
                            className="text-[11px] font-black text-[#f20d0d] hover:opacity-80 transition-opacity flex items-center gap-1">
                            View all rewards <ChevronRight size={11} />
                        </Link>
                    </div>
                </div>

                {/* ══ ROW 6: Referral Bonuses + Recent Payout ══ */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                    {/* Referral Bonuses */}
                    <div className={cn('rounded-2xl border p-5', card)}>
                        <p className={cn('text-sm font-black mb-4', txt)}>Referral Bonuses</p>
                        <div className="grid grid-cols-3 gap-3">
                            {[
                                { label: 'Per Signup',     value: '500',  suffix: 'FCFA' },
                                { label: 'Per Booking',    value: '1,000', suffix: 'FCFA' },
                                { label: 'Cashout Bonus',  value: '5',    suffix: '%' },
                            ].map(({ label, value, suffix }) => (
                                <div key={label} className={cn('rounded-xl p-3 text-center border', card2, div)}>
                                    <p className={cn('text-[9px] font-bold uppercase tracking-widest mb-1', sub)}>{label}</p>
                                    <p className={cn('text-lg font-black leading-none', txt)}>
                                        {value} <span className="text-[#f20d0d] text-[11px]">{suffix}</span>
                                    </p>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Recent Payout */}
                    <div className={cn('rounded-2xl border p-5 flex flex-col gap-4', card)}>
                        <p className={cn('text-sm font-black', txt)}>Recent Payout</p>
                        {recentPayout ? (
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className={cn('text-2xl font-black', txt)}>
                                        {recentPayout.amount.toLocaleString()} <span className="text-[#f20d0d] text-sm">FCFA</span>
                                    </p>
                                    <p className={cn('text-[11px] mt-1', sub)}>
                                        {recentPayout.createdAt?.seconds
                                            ? format(new Date(recentPayout.createdAt.seconds * 1000), 'd MMM, yyyy')
                                            : '—'}
                                    </p>
                                </div>
                                <span className={cn('px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest',
                                    recentPayout.status === 'paid'
                                        ? 'bg-emerald-500/15 text-emerald-400'
                                        : 'bg-amber-500/15 text-amber-400')}>
                                    {recentPayout.status}
                                </span>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className={cn('text-2xl font-black', txt)}>
                                        150,000 <span className="text-[#f20d0d] text-sm">FCFA</span>
                                    </p>
                                    <p className={cn('text-[11px] mt-1', sub)}>12 May, 2025</p>
                                </div>
                                <span className="px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-500/15 text-emerald-400">
                                    Paid
                                </span>
                            </div>
                        )}
                        <Link href="/creators/earnings"
                            className="text-[11px] font-black text-[#f20d0d] hover:opacity-80 transition-opacity flex items-center gap-1">
                            View payout history <ChevronRight size={11} />
                        </Link>
                    </div>
                </div>

                {/* ══ ROW 7: Top Creator + Total Creators ══ */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

                    {/* Top Creator social proof */}
                    <div className={cn('rounded-2xl border p-5', card)}>
                        <div className="flex items-start gap-4">
                            <div className="relative shrink-0">
                                <div className="size-14 rounded-2xl bg-[#f20d0d]/20 flex items-center justify-center">
                                    <Trophy size={24} className="text-[#f20d0d]" />
                                </div>
                                <span className="absolute -bottom-1 -right-1 px-2 py-0.5 rounded-full bg-[#f20d0d] text-[8px] font-black text-white whitespace-nowrap">
                                    Top 1 This Week
                                </span>
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className={cn('text-sm font-black', txt)}>Top Creator</p>
                                <p className="text-[#f20d0d] text-[11px] font-bold mt-0.5">@kvng_steve</p>
                                <p className={cn('text-[10px]', sub)}>2.8K followers</p>
                            </div>
                        </div>
                        <div className={cn('mt-4 rounded-xl p-3 border', card2, div)}>
                            <p className={cn('text-[12px] leading-relaxed italic', sub)}>
                                &ldquo;EataLyft changed my hustle! I earn daily just by sharing.&rdquo;
                            </p>
                            <div className="flex items-center gap-1 mt-2">
                                {[1,2,3,4,5].map(s => <Star key={s} size={11} className="fill-amber-400 text-amber-400" />)}
                                <Heart size={11} className="fill-[#f20d0d] text-[#f20d0d] ml-2" />
                            </div>
                        </div>
                    </div>

                    {/* Total Creators */}
                    <div className={cn('rounded-2xl border p-5', card)}>
                        <p className={cn('text-sm font-black mb-3', txt)}>Total Creators</p>
                        <p className={cn('text-4xl font-black', txt)}>
                            12,540<span className="text-[#f20d0d]">+</span>
                        </p>
                        <p className={cn('text-[11px] mt-1', sub)}>Active creators earning with EataLyft</p>
                        <div className="flex items-center mt-4 -space-x-2">
                            {[0,1,2,3,4].map(i => (
                                <div key={i} className="size-8 rounded-full bg-gradient-to-br from-[#f20d0d]/40 to-[#f20d0d]/20 border-2 border-[#0f0f0f] flex items-center justify-center">
                                    <Users size={12} className="text-[#f20d0d]" />
                                </div>
                            ))}
                            <div className={cn('size-8 rounded-full border-2 flex items-center justify-center text-[8px] font-black text-[#f20d0d]',
                                isDark ? 'bg-[#1a1a1a] border-[#0f0f0f]' : 'bg-gray-100 border-white')}>
                                +12K
                            </div>
                        </div>
                        <Link href="/creators/referrals"
                            className="mt-4 flex items-center gap-1 text-[11px] font-black text-[#f20d0d] hover:opacity-80 transition-opacity">
                            Join the network <ChevronRight size={11} />
                        </Link>
                    </div>
                </div>

            </div>
        </div>
    );
}
