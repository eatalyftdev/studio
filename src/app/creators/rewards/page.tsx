'use client';

import React, { useState } from 'react';
import { useUser, useDoc, useCollection, useMemoFirebase, useFirestore } from '@/firebase';
import { doc, collection, query, orderBy, addDoc, serverTimestamp } from 'firebase/firestore';
import {
    Star, Gift, Trophy, Zap, Sparkles, TrendingUp, CheckCircle2,
    Lock, Clock, Sun, Moon, ChevronRight, Loader2, X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCreatorTheme } from '@/components/creators/theme-context';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent } from '@/components/ui/dialog';

/* ─── Reward catalog (static + dynamic) ── */
const CATALOG = [
    { id: 'r1', type: 'cash',    title: 'Cash Bonus',           desc: '5,000 FCFA credited to your wallet',     value: '5,000 FCFA',    points: 500,   icon: Zap,       color: 'text-[#f20d0d]',  bg: 'bg-[#f20d0d]/10',  border: 'border-[#f20d0d]/20' },
    { id: 'r2', type: 'credit',  title: 'Free Ride Credit',     desc: 'One free ride anywhere in Cameroon',     value: '1 Free Ride',   points: 300,   icon: Star,      color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/20' },
    { id: 'r3', type: 'food',    title: 'Free Food Order',      desc: 'Any order up to 3,000 FCFA free',        value: '3,000 FCFA',    points: 250,   icon: Gift,      color: 'text-emerald-400',bg: 'bg-emerald-500/10',border: 'border-emerald-500/20' },
    { id: 'r4', type: 'tier',    title: 'Silver Tier Boost',    desc: 'Skip directly to Silver tier status',    value: 'Silver Tier',   points: 1000,  icon: Trophy,    color: 'text-slate-300',  bg: 'bg-slate-400/10',  border: 'border-slate-400/20' },
    { id: 'r5', type: 'cash',    title: 'Big Cash Reward',      desc: '50,000 FCFA credited to your wallet',    value: '50,000 FCFA',   points: 4500,  icon: Zap,       color: 'text-[#f20d0d]',  bg: 'bg-[#f20d0d]/10',  border: 'border-[#f20d0d]/20' },
    { id: 'r6', type: 'deal',    title: 'Brand Deal Eligibility','desc': 'Unlock brand partnership applications', value: 'Brand Deal',    points: 2000,  icon: Sparkles,  color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/20' },
    { id: 'r7', type: 'parcel',  title: 'Free Parcel Delivery', desc: '3 free parcel deliveries',               value: '3 Deliveries',  points: 400,   icon: Gift,      color: 'text-violet-400', bg: 'bg-violet-500/10', border: 'border-violet-500/20' },
    { id: 'r8', type: 'tier',    title: 'Gold Tier Upgrade',    desc: 'Elevate to Gold creator status',         value: 'Gold Tier',     points: 8000,  icon: Trophy,    color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20' },
];

const TIERS = [
    { name: 'Bronze',  min: 0,       max: 49999,   color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20', emoji: '🥉', perks: ['Promo code access', 'Basic referral bonuses', 'Community access'] },
    { name: 'Silver',  min: 50000,   max: 199999,  color: 'text-slate-300',  bg: 'bg-slate-400/10',  border: 'border-slate-400/20',  emoji: '🥈', perks: ['All Bronze perks', 'Priority support', 'Bonus 5% cashout rate', 'Monthly cash bonus'] },
    { name: 'Gold',    min: 200000,  max: 499999,  color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', emoji: '🏆', perks: ['All Silver perks', 'Brand deal eligibility', '10% cashout bonus', 'Dedicated account manager'] },
    { name: 'Diamond', min: 500000,  max: Infinity, color: 'text-blue-400',  bg: 'bg-blue-500/10',   border: 'border-blue-500/20',   emoji: '💎', perks: ['All Gold perks', 'VIP brand partnerships', '15% cashout bonus', 'EataLyft Ambassador status'] },
];

export default function RewardsPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { isDark, toggleTheme } = useCreatorTheme();
    const [tab, setTab] = useState<'catalog' | 'tiers' | 'requests'>('catalog');
    const [requesting, setRequesting] = useState<string | null>(null);
    const [confirmItem, setConfirmItem] = useState<typeof CATALOG[0] | null>(null);

    const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
    const statsRef  = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'creator_stats', user.uid) : null, [firestore, user]);
    const requestsQ = useMemoFirebase(() =>
        (firestore && user) ? query(collection(firestore, `creator_requests/${user.uid}/list`), orderBy('createdAt', 'desc')) : null,
        [firestore, user]);

    const { data: wallet } = useDoc<any>(walletRef);
    const { data: stats }  = useDoc<any>(statsRef);
    const { data: requests, isLoading: areRequestsLoading } = useCollection<any>(requestsQ);

    const eataPoints    = wallet?.points ?? 0;
    const totalEarnings = stats?.totalEarnings ?? wallet?.balance ?? 0;

    const currentTierName = totalEarnings >= 500000 ? 'Diamond' : totalEarnings >= 200000 ? 'Gold' : totalEarnings >= 50000 ? 'Silver' : 'Bronze';
    const currentTierIdx  = TIERS.findIndex(t => t.name === currentTierName);

    const handleRedeem = async (item: typeof CATALOG[0]) => {
        if (!user || !firestore) return;
        if (eataPoints < item.points) {
            toast({ title: 'Insufficient EataPoints', description: `You need ${item.points} points. You have ${eataPoints}.`, variant: 'destructive' });
            return;
        }
        setRequesting(item.id);
        try {
            await addDoc(collection(firestore, `creator_requests/${user.uid}/list`), {
                type: 'reward', rewardId: item.id, rewardTitle: item.title,
                pointsCost: item.points, status: 'pending',
                createdAt: serverTimestamp(),
            });
            toast({ title: 'Reward Requested! 🎉', description: `${item.title} request submitted. We'll process it within 24 hours.` });
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        } finally {
            setRequesting(null);
            setConfirmItem(null);
        }
    };

    /* Theme */
    const bg   = isDark ? 'bg-[#070707]'         : 'bg-[#f2f2f2]';
    const card = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const card2= isDark ? 'bg-[#141414] border-white/[0.07]' : 'bg-gray-50 border-gray-200';
    const txt  = isDark ? 'text-white'            : 'text-gray-900';
    const sub  = isDark ? 'text-white/50'         : 'text-gray-500';
    const sub2 = isDark ? 'text-white/25'         : 'text-gray-400';
    const div  = isDark ? 'border-white/[0.07]'   : 'border-gray-200';

    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>

            {/* Header */}
            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4 flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <div>
                    <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Creators Hub</p>
                    <h1 className={cn('text-xl font-black mt-0.5', txt)}>Rewards</h1>
                </div>
                <button onClick={toggleTheme}
                    className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                        isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                    {isDark ? <Sun size={15} /> : <Moon size={15} />}
                </button>
            </header>

            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">

                {/* EataPoints hero */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                    className={cn('relative overflow-hidden rounded-3xl border p-7', card)}>
                    <div className="absolute inset-0 bg-gradient-to-br from-amber-500/8 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute -top-12 -right-12 size-48 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
                    <div className="relative z-10 flex items-center justify-between gap-4">
                        <div>
                            <p className={cn('text-[10px] font-black uppercase tracking-[0.4em] mb-1', sub)}>EataPoints Balance</p>
                            <p className={cn('text-5xl font-black leading-none', txt)}>{eataPoints.toLocaleString()}</p>
                            <p className={cn('text-[11px] mt-1', sub)}>100 points = 1 FCFA cash value</p>
                            <div className={cn('inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-widest',
                                TIERS[currentTierIdx].bg, TIERS[currentTierIdx].border, TIERS[currentTierIdx].color)}>
                                {TIERS[currentTierIdx].emoji} {currentTierName} Creator
                            </div>
                        </div>
                        <div className="size-16 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
                            <Star size={28} className="text-amber-400 fill-amber-400 animate-pulse" />
                        </div>
                    </div>
                </motion.div>

                {/* Tabs */}
                <div className={cn('flex rounded-xl border p-1', card, div)}>
                    {([
                        { key: 'catalog',  label: 'Reward Catalog' },
                        { key: 'tiers',    label: 'Creator Tiers' },
                        { key: 'requests', label: 'My Requests' },
                    ] as const).map(({ key, label }) => (
                        <button key={key} onClick={() => setTab(key)}
                            className={cn('flex-1 py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all',
                                tab === key ? 'bg-[#f20d0d] text-white shadow-lg shadow-[#f20d0d]/20'
                                    : isDark ? 'text-white/40 hover:text-white' : 'text-gray-400 hover:text-gray-700')}>
                            {label}
                        </button>
                    ))}
                </div>

                {/* Reward Catalog */}
                {tab === 'catalog' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {CATALOG.map((item, i) => {
                            const canAfford = eataPoints >= item.points;
                            const Icon = item.icon;
                            return (
                                <motion.div key={item.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                                    className={cn('relative rounded-2xl border p-5 transition-all duration-300', card,
                                        isDark ? 'hover:border-white/15' : 'hover:border-gray-300')}>
                                    <div className="flex items-start justify-between mb-3">
                                        <div className={cn('size-10 rounded-xl flex items-center justify-center border', item.bg, item.border)}>
                                            <Icon size={18} className={item.color} />
                                        </div>
                                        <div className={cn('px-2.5 py-1 rounded-full text-[9px] font-black border', isDark ? 'bg-white/5 border-white/10 text-white/50' : 'bg-gray-100 border-gray-200 text-gray-500')}>
                                            {item.points.toLocaleString()} pts
                                        </div>
                                    </div>
                                    <h3 className={cn('text-[13px] font-black mb-0.5', txt)}>{item.title}</h3>
                                    <p className={cn('text-[11px] leading-relaxed mb-4', sub)}>{item.desc}</p>
                                    <div className={cn('flex items-center justify-between pt-3 border-t', div)}>
                                        <span className={cn('text-[12px] font-black', item.color)}>{item.value}</span>
                                        <button onClick={() => setConfirmItem(item)}
                                            disabled={!canAfford}
                                            className={cn('px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 touch-manipulation',
                                                canAfford
                                                    ? 'bg-[#f20d0d] text-white hover:bg-[#d40b0b] shadow-md shadow-[#f20d0d]/20'
                                                    : isDark ? 'bg-white/5 text-white/20 cursor-not-allowed border border-white/10' : 'bg-gray-100 text-gray-300 cursor-not-allowed border border-gray-200')}>
                                            {canAfford ? 'Redeem' : <><Lock size={10} className="inline mr-1" />Locked</>}
                                        </button>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                )}

                {/* Creator Tiers */}
                {tab === 'tiers' && (
                    <div className="space-y-4">
                        {TIERS.map((tier, i) => {
                            const isActive = tier.name === currentTierName;
                            const isPast   = i < currentTierIdx;
                            return (
                                <motion.div key={tier.name} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
                                    className={cn('rounded-2xl border p-5 transition-all', isActive ? cn(tier.bg, tier.border) : card)}>
                                    <div className="flex items-start gap-4">
                                        <div className={cn('size-12 rounded-2xl flex items-center justify-center text-2xl border shrink-0', isActive ? 'border-current' : isDark ? 'bg-white/5 border-white/10' : 'bg-gray-100 border-gray-200')}>
                                            {tier.emoji}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className={cn('text-[15px] font-black', isActive ? tier.color : txt)}>{tier.name} Creator</span>
                                                {isActive && <span className={cn('text-[9px] font-black px-2 py-0.5 rounded-full border uppercase tracking-widest', tier.bg, tier.border, tier.color)}>Current</span>}
                                                {isPast  && <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 uppercase tracking-widest">Achieved</span>}
                                            </div>
                                            <p className={cn('text-[10px] mb-3', sub)}>
                                                {tier.max === Infinity ? `${tier.min.toLocaleString()} FCFA+` : `${tier.min.toLocaleString()} – ${tier.max.toLocaleString()} FCFA earned`}
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {tier.perks.map(perk => (
                                                    <div key={perk} className={cn('flex items-center gap-1 text-[9px] font-bold', isPast || isActive ? 'text-emerald-400' : sub)}>
                                                        {isPast || isActive ? <CheckCircle2 size={10} /> : <Lock size={10} />} {perk}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                )}

                {/* My Requests */}
                {tab === 'requests' && (
                    <div className={cn('rounded-2xl border overflow-hidden divide-y', card, isDark ? 'divide-white/[0.05]' : 'divide-gray-100')}>
                        {areRequestsLoading ? (
                            <div className="flex justify-center p-8"><Loader2 className="animate-spin size-5 text-[#f20d0d]" /></div>
                        ) : !requests?.length ? (
                            <div className="p-12 flex flex-col items-center gap-3 text-center">
                                <Gift size={24} className={sub} />
                                <p className={cn('text-sm font-black', sub)}>No reward requests yet</p>
                                <p className={cn('text-[11px]', sub2)}>Redeem EataPoints from the catalog above</p>
                            </div>
                        ) : (
                            requests.map((req: any) => (
                                <div key={req.id} className={cn('flex items-center gap-3 px-4 py-3.5', isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-gray-50')}>
                                    <div className="size-9 rounded-xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center shrink-0">
                                        <Gift size={14} className="text-[#f20d0d]" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className={cn('text-[12px] font-black', txt)}>{req.rewardTitle || 'Reward Request'}</p>
                                        <p className={cn('text-[10px]', sub2)}>{req.pointsCost?.toLocaleString()} pts · {req.createdAt?.seconds ? new Date(req.createdAt.seconds * 1000).toLocaleDateString() : '—'}</p>
                                    </div>
                                    <span className={cn('px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border',
                                        req.status === 'approved' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                            : req.status === 'rejected' ? 'bg-red-500/10 border-red-500/20 text-red-400'
                                            : 'bg-amber-500/10 border-amber-500/20 text-amber-400')}>
                                        {req.status === 'pending' ? <><Clock size={8} className="inline mr-1" />Pending</> : req.status}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Redeem Confirm Modal */}
            <AnimatePresence>
                {confirmItem && (
                    <Dialog open={!!confirmItem} onOpenChange={() => setConfirmItem(null)}>
                        <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-sm w-full mx-auto [&>button]:hidden">
                            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                                className={cn('relative rounded-3xl border overflow-hidden shadow-2xl', isDark ? 'bg-[#141414] border-white/10' : 'bg-white border-gray-200')}>
                                <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#f20d0d]/60 to-transparent" />
                                <div className="p-6 text-center space-y-4">
                                    <div className={cn('size-14 rounded-2xl flex items-center justify-center border mx-auto', confirmItem.bg, confirmItem.border)}>
                                        <confirmItem.icon size={24} className={confirmItem.color} />
                                    </div>
                                    <div>
                                        <h3 className={cn('text-lg font-black', txt)}>Confirm Redemption</h3>
                                        <p className={cn('text-[12px] mt-1', sub)}>{confirmItem.title}</p>
                                    </div>
                                    <div className={cn('rounded-xl border p-3', isDark ? 'bg-[#1a1a1a] border-white/10' : 'bg-gray-50 border-gray-200')}>
                                        <p className={cn('text-[10px] font-bold uppercase tracking-widest', sub)}>Points Required</p>
                                        <p className={cn('text-2xl font-black', txt)}>{confirmItem.points.toLocaleString()} <span className="text-amber-400 text-sm">pts</span></p>
                                        <p className={cn('text-[10px] mt-0.5', sub)}>Balance after: {(eataPoints - confirmItem.points).toLocaleString()} pts</p>
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button onClick={() => setConfirmItem(null)}
                                            className={cn('h-11 rounded-xl font-black text-sm uppercase tracking-widest transition-all border',
                                                isDark ? 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10' : 'bg-gray-100 border-gray-200 text-gray-500 hover:bg-gray-200')}>
                                            Cancel
                                        </button>
                                        <button onClick={() => handleRedeem(confirmItem)} disabled={!!requesting}
                                            className="h-11 rounded-xl bg-[#f20d0d] hover:bg-[#d40b0b] text-white font-black text-sm uppercase tracking-widest transition-all active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2">
                                            {requesting === confirmItem.id ? <Loader2 size={14} className="animate-spin" /> : null}
                                            Confirm
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        </DialogContent>
                    </Dialog>
                )}
            </AnimatePresence>
        </div>
    );
}
