'use client';

import React, { useState } from 'react';
import { useUser, useFirestore, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, query, orderBy, limit } from 'firebase/firestore';
import {
    Users, Copy, Share2, ChevronRight, TrendingUp,
    Gift, CheckCircle2, Clock, Trophy, Star, Link2,
    MessageCircle, Twitter, Facebook,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { useCreatorTheme } from '@/components/creators/theme-context';
import Link from 'next/link';

type Referral = { id: string; name: string; email?: string; signedUpAt: any; firstBooking: boolean; earnings: number };
type LeaderEntry = { id: string; displayName: string; handle?: string; photoURL?: string; totalEarnings: number };

export default function ReferralsPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { isDark } = useCreatorTheme();
    const [copying, setCopying] = useState(false);
    const [activeTab, setActiveTab] = useState<'referrals' | 'leaderboard'>('referrals');

    const profileRef = useMemoFirebase(() =>
        user && firestore ? doc(firestore, 'influencers', user.uid) : null, [user, firestore]);
    const statsRef = useMemoFirebase(() =>
        user && firestore ? doc(firestore, 'creator_stats', user.uid) : null, [user, firestore]);
    const referralsQ = useMemoFirebase(() =>
        user && firestore ? query(collection(firestore, `creator_referrals/${user.uid}/list`), orderBy('signedUpAt', 'desc'), limit(20)) : null,
        [user, firestore]);
    const leaderboardQ = useMemoFirebase(() =>
        firestore ? query(collection(firestore, 'creator_leaderboard'), orderBy('totalEarnings', 'desc'), limit(10)) : null,
        [firestore]);

    const { data: profile }    = useDoc<any>(profileRef);
    const { data: stats }      = useDoc<any>(statsRef);
    const { data: referrals }  = useCollection<Referral>(referralsQ);
    const { data: leaderboard } = useCollection<LeaderEntry>(leaderboardQ);

    const promoCode = profile?.promoCode ?? `EATA${(user?.uid?.slice(0, 6) ?? 'LYFT47').toUpperCase()}`;
    const referralLink = `https://eatalyft.cm/signup?ref=${promoCode}`;

    /* ── Theme ── */
    const bg   = isDark ? 'bg-[#070707]'         : 'bg-[#f2f2f2]';
    const card = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const card2 = isDark ? 'bg-[#141414] border-white/[0.07]' : 'bg-gray-50 border-gray-200';
    const txt  = isDark ? 'text-white'            : 'text-gray-900';
    const sub  = isDark ? 'text-white/50'         : 'text-gray-500';
    const sub2 = isDark ? 'text-white/25'         : 'text-gray-400';
    const div  = isDark ? 'border-white/[0.07]'   : 'border-gray-200';

    const copyLink = async () => {
        if (copying) return;
        setCopying(true);
        try { await navigator.clipboard.writeText(referralLink); } catch {}
        toast({ title: 'Copied!', description: 'Referral link copied to clipboard' });
        setTimeout(() => setCopying(false), 2000);
    };

    const SHARE_CHANNELS = [
        { label: 'WhatsApp', color: '#25D366', icon: MessageCircle, action: () => window.open(`https://wa.me/?text=${encodeURIComponent(`Use my EataLyft code ${promoCode} and earn rewards! 🚀 ${referralLink}`)}`, '_blank') },
        { label: 'Twitter',  color: '#1da1f2', icon: Twitter,        action: () => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Earn with EataLyft! Use my code ${promoCode} 🚀 ${referralLink}`)}`, '_blank') },
        { label: 'Facebook', color: '#1877f2', icon: Facebook,       action: () => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}`, '_blank') },
        { label: 'Copy Link', color: '#f20d0d', icon: Link2,         action: copyLink },
    ];

    const mockReferrals: Referral[] = [
        { id: '1', name: 'Amina Bello',    firstBooking: true,  earnings: 1500, signedUpAt: { seconds: Date.now() / 1000 - 86400 } },
        { id: '2', name: 'Jean-Paul M.',   firstBooking: true,  earnings: 1000, signedUpAt: { seconds: Date.now() / 1000 - 172800 } },
        { id: '3', name: 'Fatou Diop',     firstBooking: false, earnings: 500,  signedUpAt: { seconds: Date.now() / 1000 - 259200 } },
    ];
    const displayReferrals = (referrals && referrals.length > 0) ? referrals : mockReferrals;

    const mockLeaderboard: LeaderEntry[] = [
        { id: '1', displayName: 'King David',    totalEarnings: 785000 },
        { id: '2', displayName: 'Queen Esther',  totalEarnings: 612000 },
        { id: '3', displayName: 'Young Boss',    totalEarnings: 487500 },
        { id: '4', displayName: 'Afro Queen',    totalEarnings: 412000 },
        { id: '5', displayName: 'Tech Guru',     totalEarnings: 380000 },
    ];
    const displayLeaderboard = (leaderboard && leaderboard.length > 0) ? leaderboard : mockLeaderboard;

    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>

            {/* Header */}
            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <p className={cn('text-xl font-black', txt)}>Referrals <span className="text-[#f20d0d]">&amp; Leaderboard</span></p>
                <p className={cn('text-[11px] mt-0.5', sub)}>Share your code and track your network</p>
            </header>

            <div className="max-w-2xl lg:max-w-4xl mx-auto px-4 sm:px-5 lg:px-8 py-6 space-y-5">

                {/* Stats summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                        { label: 'Total Signups', value: (stats?.signups  ?? 0).toLocaleString(), icon: Users },
                        { label: 'Total Invites', value: (stats?.invites  ?? 0).toLocaleString(), icon: Share2 },
                        { label: 'Earned',        value: `${(stats?.totalEarnings ?? 0).toLocaleString()} F`, icon: TrendingUp },
                        { label: 'My Rank',       value: profile?.rank ? `#${profile.rank}` : '—', icon: Trophy },
                    ].map(({ label, value, icon: Icon }) => (
                        <div key={label} className={cn('rounded-2xl border p-4 text-center', card)}>
                            <Icon size={16} className="text-[#f20d0d] mx-auto mb-2" />
                            <p className={cn('text-lg font-black', txt)}>{value}</p>
                            <p className={cn('text-[10px] font-bold uppercase tracking-widest mt-0.5', sub)}>{label}</p>
                        </div>
                    ))}
                </div>

                {/* Referral link card */}
                <div className={cn('rounded-2xl border p-5', card)}>
                    <p className={cn('text-sm font-black mb-4', txt)}>Your Referral Link</p>
                    <div className={cn('flex items-center gap-3 rounded-xl border px-4 py-3 mb-4', div, isDark ? 'bg-[#1a1a1a]' : 'bg-gray-50')}>
                        <p className={cn('flex-1 text-xs font-mono truncate', sub)}>{referralLink}</p>
                        <button onClick={copyLink}
                            className={cn('shrink-0 size-7 rounded-lg flex items-center justify-center transition-colors',
                                copying ? 'text-emerald-400' : isDark ? 'text-white/40 hover:text-white' : 'text-gray-400 hover:text-gray-700')}>
                            {copying ? <CheckCircle2 size={14} /> : <Copy size={14} />}
                        </button>
                    </div>
                    <p className={cn('text-[11px] font-bold uppercase tracking-widest mb-3', sub)}>Share via</p>
                    <div className="grid grid-cols-4 gap-3">
                        {SHARE_CHANNELS.map(({ label, color, icon: Icon, action }) => (
                            <button key={label} onClick={action}
                                className={cn('flex flex-col items-center gap-1.5 rounded-xl py-3 border transition-all active:scale-95', div, isDark ? 'bg-[#141414] hover:bg-[#1a1a1a]' : 'bg-gray-50 hover:bg-gray-100')}>
                                <Icon size={18} style={{ color }} />
                                <span className={cn('text-[9px] font-black uppercase tracking-widest', sub)}>{label}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* Tabs */}
                <div className={cn('flex rounded-xl border p-1', card, div)}>
                    {(['referrals', 'leaderboard'] as const).map(tab => (
                        <button key={tab} onClick={() => setActiveTab(tab)}
                            className={cn('flex-1 py-2.5 rounded-lg text-[11px] font-black uppercase tracking-widest transition-all',
                                activeTab === tab
                                    ? 'bg-[#f20d0d] text-white shadow-lg shadow-[#f20d0d]/20'
                                    : isDark ? 'text-white/40 hover:text-white' : 'text-gray-400 hover:text-gray-700')}>
                            {tab === 'referrals' ? 'My Referrals' : 'Leaderboard'}
                        </button>
                    ))}
                </div>

                {/* Referrals tab */}
                {activeTab === 'referrals' && (
                    <div className={cn('rounded-2xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                        {displayReferrals.map(r => (
                            <div key={r.id} className={cn('flex items-center gap-3 px-4 py-3.5', isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-gray-50')}>
                                <Avatar className="size-9 shrink-0">
                                    <AvatarFallback className="bg-[#f20d0d]/20 text-[#f20d0d] text-xs font-black">
                                        {r.name.charAt(0)}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                    <p className={cn('text-[12px] font-black', txt)}>{r.name}</p>
                                    <p className={cn('text-[10px]', sub2)}>
                                        {r.signedUpAt?.seconds ? format(new Date(r.signedUpAt.seconds * 1000), 'd MMM yyyy') : '—'}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className={cn('text-[12px] font-black', txt)}>{r.earnings.toLocaleString()} FCFA</p>
                                    <span className={cn('inline-flex items-center gap-1 text-[9px] font-black',
                                        r.firstBooking ? 'text-emerald-400' : 'text-amber-400')}>
                                        {r.firstBooking ? <><CheckCircle2 size={9} /> Booked</> : <><Clock size={9} /> Pending</>}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Leaderboard tab */}
                {activeTab === 'leaderboard' && (
                    <div className={cn('rounded-2xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                        {displayLeaderboard.map((entry, idx) => (
                            <div key={entry.id} className={cn(
                                'flex items-center gap-3 px-4 py-3.5 transition-colors',
                                idx < 3 ? 'bg-[#f20d0d]/5' : isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-gray-50'
                            )}>
                                <div className={cn('w-7 text-center shrink-0 font-black text-[13px]',
                                    idx === 0 ? 'text-yellow-400' : idx === 1 ? 'text-slate-300' : idx === 2 ? 'text-amber-600' : sub)}>
                                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                                </div>
                                <Avatar className="size-9 shrink-0">
                                    <AvatarImage src={entry.photoURL} />
                                    <AvatarFallback className="bg-[#f20d0d]/20 text-[#f20d0d] text-xs font-black">
                                        {entry.displayName.charAt(0)}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1 min-w-0">
                                    <p className={cn('text-[12px] font-black', txt)}>{entry.displayName}</p>
                                    {entry.handle && <p className={cn('text-[10px]', sub2)}>@{entry.handle}</p>}
                                </div>
                                <p className={cn('text-[12px] font-black shrink-0', idx < 3 ? 'text-[#f20d0d]' : txt)}>
                                    {entry.totalEarnings.toLocaleString()}{' '}
                                    <span className={cn('text-[9px]', sub)}>FCFA</span>
                                </p>
                                {idx < 3 && <Star size={12} className={idx === 0 ? 'fill-yellow-400 text-yellow-400' : idx === 1 ? 'fill-slate-300 text-slate-300' : 'fill-amber-600 text-amber-600'} />}
                            </div>
                        ))}
                    </div>
                )}

            </div>
        </div>
    );
}
