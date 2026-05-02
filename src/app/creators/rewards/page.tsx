'use client';

import { Star, Gift, Trophy, Zap, Sparkles, TrendingUp } from 'lucide-react';
import { motion } from 'framer-motion';
import { useUser, useDoc, useMemoFirebase, useFirestore } from '@/firebase';
import { doc } from 'firebase/firestore';

const REWARD_TIERS = [
    { name: 'Rising Star',    threshold: '0 – 4,999',     icon: Star,    color: 'from-slate-400 to-slate-500',   bg: 'bg-slate-500/10', border: 'border-slate-500/20' },
    { name: 'Content Creator', threshold: '5K – 24,999',  icon: Zap,     color: 'from-fuchsia-400 to-pink-500',  bg: 'bg-fuchsia-500/10', border: 'border-fuchsia-500/20' },
    { name: 'Influencer Pro', threshold: '25K – 99,999',  icon: TrendingUp, color: 'from-amber-400 to-orange-500', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
    { name: 'Elite Creator',  threshold: '100K+',         icon: Trophy,  color: 'from-yellow-400 to-amber-400',  bg: 'bg-yellow-500/10', border: 'border-yellow-500/20' },
];

export default function RewardsPage() {
    const { user } = useUser();
    const firestore = useFirestore();

    const walletRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'wallets', user.uid) : null,
        [firestore, user]);
    const { data: wallet } = useDoc<any>(walletRef);
    const stars = wallet?.stars || wallet?.points || 0;

    return (
        <div className="min-h-screen bg-[#070707] text-white pb-32 lg:pb-10">
            <header className="sticky top-0 z-30 bg-[#070707]/80 backdrop-blur-xl border-b border-white/[0.06] px-5 md:px-8 py-4">
                <p className="text-[10px] font-black text-fuchsia-400 uppercase tracking-[0.3em]">Creator Studio</p>
                <h1 className="text-xl font-black text-white mt-0.5">Rewards</h1>
            </header>
            <div className="max-w-4xl mx-auto px-5 md:px-8 py-6 space-y-6">

                {/* Stars balance card */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                    className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1a0030] via-[#14002a] to-[#070707] border border-fuchsia-900/30 p-7">
                    <div className="absolute -top-12 -right-12 size-48 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />
                    <div className="absolute opacity-5 -bottom-4 -right-4 rotate-12"><Star size={180} /></div>
                    <div className="relative z-10 flex items-center justify-between gap-4">
                        <div>
                            <p className="text-[10px] font-black text-amber-400/60 uppercase tracking-[0.4em] mb-1">EataPoints Balance</p>
                            <p className="text-5xl font-black text-white leading-none">{stars.toLocaleString()}</p>
                            <p className="text-[11px] text-white/30 mt-1">100 points = XAF 1</p>
                        </div>
                        <div className="size-16 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                            <Star size={28} className="text-amber-400 fill-amber-400 animate-pulse" />
                        </div>
                    </div>
                </motion.div>

                {/* Creator Tiers */}
                <div className="space-y-3">
                    <p className="text-[10px] font-black text-white/30 uppercase tracking-[0.3em]">Creator Tiers</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {REWARD_TIERS.map(({ name, threshold, icon: Icon, color, bg, border }, i) => (
                            <motion.div key={name} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
                                className={`rounded-2xl ${bg} border ${border} p-5 flex items-center gap-4`}>
                                <div className={`size-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center shadow-lg`}>
                                    <Icon size={18} className="text-white" />
                                </div>
                                <div>
                                    <p className="text-[13px] font-black text-white">{name}</p>
                                    <p className="text-[10px] text-white/40">{threshold} followers</p>
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>

                {/* Coming soon perks */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
                    className="rounded-3xl bg-[#0e0e0e] border border-white/[0.07] p-7 text-center space-y-4">
                    <div className="size-14 rounded-2xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center mx-auto">
                        <Gift size={22} className="text-fuchsia-400" />
                    </div>
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-fuchsia-500/10 border border-fuchsia-500/20">
                        <Sparkles size={12} className="text-fuchsia-400 animate-pulse" />
                        <span className="text-[10px] font-black text-fuchsia-300 uppercase tracking-widest">More Rewards Launching Soon</span>
                    </div>
                    <p className="text-[12px] text-white/40 max-w-sm mx-auto leading-relaxed">
                        Performance bonuses, exclusive brand gifts, early access drops, and VIP event invitations are coming for top creators.
                    </p>
                </motion.div>
            </div>
        </div>
    );
}
