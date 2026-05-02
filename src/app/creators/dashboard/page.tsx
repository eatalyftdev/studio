'use client';

import React, { useState, useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import {
    collection, query, where, orderBy, doc,
    addDoc, serverTimestamp, updateDoc
} from 'firebase/firestore';
import {
    TrendingUp, DollarSign, Eye, Users, Star, ArrowUpRight, Sparkles,
    Tag, Activity, Plus, Loader2, CheckCircle2, X, Zap, ShieldCheck,
    ChevronRight, BarChart3, Megaphone, Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';

type PromoCode = {
    id: string; code: string; name: string;
    discountType: 'percentage' | 'fixed'; discountValue: number;
    usedCount: number; maxUses?: number; isActive: boolean;
    applicableServices: string[]; createdAt: any;
};

const SERVICES = ['Rides', 'Food', 'Parcels', 'Bus'];

const QUICK_LINKS = [
    { label: 'Analytics',   href: '/creators/analytics',  icon: BarChart3,   desc: 'Views & reach' },
    { label: 'Brand Deals', href: '/creators/collabs',    icon: Megaphone,   desc: 'Sponsorships' },
    { label: 'Earnings',    href: '/creators/earnings',   icon: DollarSign,  desc: 'Your ledger' },
    { label: 'Rewards',     href: '/creators/rewards',    icon: Star,        desc: 'Bonuses' },
];

export default function CreatorsDashboardPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const firstName = user?.displayName?.split(' ')[0] ?? 'Creator';

    const influencerRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'influencers', user.uid) : null,
        [firestore, user]);
    const walletRef = useMemoFirebase(() =>
        (firestore && user) ? doc(firestore, 'wallets', user.uid) : null,
        [firestore, user]);
    const promosQuery = useMemoFirebase(() =>
        (firestore && user)
            ? query(collection(firestore, 'promo_codes'), where('creatorId', '==', user.uid), orderBy('createdAt', 'desc'))
            : null,
        [firestore, user]);

    const { data: profile } = useDoc<any>(influencerRef);
    const { data: wallet } = useDoc<any>(walletRef);
    const { data: promos, isLoading: arePromosLoading } = useCollection<PromoCode>(promosQuery);

    const filteredPromos = useMemo(() => promos?.filter(p => p.id !== '_init') || [], [promos]);
    const metrics = useMemo(() => {
        if (!filteredPromos.length) return { totalRedemptions: 0, activeCampaigns: 0 };
        return {
            totalRedemptions: filteredPromos.reduce((s, p) => s + (p.usedCount || 0), 0),
            activeCampaigns: filteredPromos.filter(p => p.isActive).length,
        };
    }, [filteredPromos]);

    const stats = [
        { label: 'Available Balance', value: `XAF ${(wallet?.balance || 0).toLocaleString()}`, sub: 'Withdrawable yield', icon: Wallet, color: 'from-fuchsia-500 to-pink-600', href: '/creators/earnings' },
        { label: 'Redemptions',       value: metrics.totalRedemptions.toString(), sub: 'All campaigns',  icon: Users, color: 'from-blue-500 to-cyan-500',   href: '/creators/campaigns' },
        { label: 'Active Campaigns',  value: metrics.activeCampaigns.toString(), sub: 'Live promo nodes', icon: Tag,   color: 'from-amber-500 to-orange-500', href: '/creators/campaigns' },
        { label: 'Impact Score',      value: profile?.impactScore ? String(profile.impactScore) : '—', sub: 'Calculating…', icon: Star, color: 'from-violet-500 to-purple-600', href: '/creators/growth' },
    ];

    const handleCreatePromo = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!user || !firestore || isSaving) return;
        setIsSaving(true);
        const formData = new FormData(e.currentTarget);
        const selectedServices = SERVICES.filter(s => formData.get(`service-${s}`) === 'on');
        const data = {
            code: (formData.get('code') as string).toUpperCase(),
            name: formData.get('name') as string,
            discountType: formData.get('discountType') as string,
            discountValue: Number(formData.get('discountValue')),
            maxUses: Number(formData.get('maxUses')) || null,
            maxUsesPerUser: 1,
            isActive: true,
            applicableServices: selectedServices,
            creatorId: user.uid,
            usedCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        };
        try {
            const ref = await addDoc(collection(firestore, 'promo_codes'), data);
            await updateDoc(ref, { id: ref.id });
            toast({ title: 'Campaign Deployed 🚀', description: 'Your promo is now live in the ecosystem.' });
            setIsCreateOpen(false);
            (e.target as HTMLFormElement).reset();
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#070707] text-white pb-32 lg:pb-10">

            {/* ─── HEADER ─── */}
            <header className="sticky top-0 z-30 bg-[#070707]/80 backdrop-blur-xl border-b border-white/[0.06] px-5 md:px-8 py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Avatar className="size-10 ring-2 ring-fuchsia-500/30 ring-offset-2 ring-offset-[#070707]">
                        <AvatarImage src={user?.photoURL ?? undefined} />
                        <AvatarFallback className="bg-fuchsia-500/20 text-fuchsia-300 text-sm font-black">
                            {firstName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    <div>
                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest leading-none">Creator Studio</p>
                        <p className="text-sm font-black text-white mt-0.5 leading-tight">
                            Welcome back, {firstName} 👋
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-fuchsia-500/10 border border-fuchsia-500/20">
                        <span className="size-1.5 rounded-full bg-fuchsia-400 animate-pulse" />
                        <span className="text-[10px] font-black text-fuchsia-300 uppercase tracking-widest">Live</span>
                    </div>
                    <Button onClick={() => setIsCreateOpen(true)} size="sm"
                        className="hidden sm:flex h-9 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:opacity-90 font-black text-[10px] uppercase tracking-widest gap-1.5 shadow-lg shadow-fuchsia-500/20 border-0">
                        <Plus size={14} /> New Campaign
                    </Button>
                </div>
            </header>

            <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 space-y-8">

                {/* ─── STAT CARDS ─── */}
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                    {stats.map(({ label, value, sub, icon: Icon, color, href }) => (
                        <Link key={label} href={href}
                            className="group relative overflow-hidden rounded-2xl bg-[#111] border border-white/[0.07] p-5 hover:border-white/15 transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] block">
                            <div className={`absolute inset-0 bg-gradient-to-br ${color} opacity-0 group-hover:opacity-5 transition-opacity duration-300`} />
                            <div className={`size-9 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center mb-4 shadow-lg`}>
                                <Icon size={16} className="text-white" />
                            </div>
                            <p className="text-2xl font-black text-white leading-none mb-1">{value}</p>
                            <p className="text-[11px] font-bold text-white/50">{label}</p>
                            <p className="text-[10px] text-white/25 mt-0.5">{sub}</p>
                            <ArrowUpRight size={12} className="absolute top-4 right-4 text-white/20 group-hover:text-white/50 transition-colors" />
                        </Link>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                    {/* ─── CAMPAIGNS PANEL ─── */}
                    <div className="lg:col-span-2 space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-[10px] font-black text-white/30 uppercase tracking-[0.3em]">Active Campaigns</p>
                                <h2 className="text-lg font-black text-white mt-0.5">Promo Nodes</h2>
                            </div>
                            <div className="flex items-center gap-2">
                                <Link href="/creators/campaigns"
                                    className="flex items-center gap-1 text-[10px] font-black text-fuchsia-400 uppercase tracking-widest hover:text-fuchsia-300 transition-colors">
                                    See All <ChevronRight size={10} />
                                </Link>
                                <button onClick={() => setIsCreateOpen(true)}
                                    className="sm:hidden size-8 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center hover:bg-fuchsia-500/20 transition-colors touch-manipulation">
                                    <Plus size={14} className="text-fuchsia-400" />
                                </button>
                            </div>
                        </div>

                        <div className="rounded-2xl border border-white/[0.07] bg-[#0e0e0e] overflow-hidden divide-y divide-white/[0.05]">
                            {arePromosLoading ? (
                                <div className="p-8 flex justify-center">
                                    <Loader2 className="animate-spin size-5 text-fuchsia-500" />
                                </div>
                            ) : filteredPromos.length === 0 ? (
                                <div className="p-10 flex flex-col items-center gap-4 text-center">
                                    <div className="size-14 rounded-2xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center">
                                        <Tag size={22} className="text-fuchsia-400" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-black text-white/50">No campaigns yet</p>
                                        <p className="text-[11px] text-white/25 mt-1">Deploy your first promo node</p>
                                    </div>
                                    <button onClick={() => setIsCreateOpen(true)}
                                        className="px-5 py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-xs font-black uppercase tracking-widest transition-all active:scale-95 touch-manipulation">
                                        Create Campaign
                                    </button>
                                </div>
                            ) : (
                                filteredPromos.slice(0, 5).map(promo => (
                                    <div key={promo.id} className="flex items-center gap-4 px-4 py-3.5 hover:bg-white/[0.02] transition-colors group">
                                        <div className="size-9 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center shrink-0">
                                            <Tag size={14} className="text-fuchsia-400" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <p className="text-[12px] font-black text-white truncate">{promo.name}</p>
                                                <Badge className={cn('text-[8px] font-black uppercase tracking-widest border-0 h-4 px-1.5',
                                                    promo.isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/10 text-white/30')}>
                                                    {promo.isActive ? 'ACTIVE' : 'PAUSED'}
                                                </Badge>
                                            </div>
                                            <p className="text-[10px] text-white/30 font-mono mt-0.5">#{promo.code}</p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-[13px] font-black text-white">
                                                {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `XAF ${promo.discountValue}`}
                                            </p>
                                            <p className="text-[10px] text-white/25">{promo.usedCount || 0} uses</p>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {/* Creator profile CTA */}
                        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-fuchsia-900/30 to-pink-900/20 border border-fuchsia-500/20 p-5">
                            <div className="absolute -top-8 -right-8 size-32 rounded-full bg-fuchsia-500/10 blur-2xl pointer-events-none" />
                            <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                                <div>
                                    <p className="text-[10px] font-black text-fuchsia-400 uppercase tracking-widest mb-1">Profile Incomplete</p>
                                    <p className="text-sm font-black text-white">Complete your creator profile</p>
                                    <p className="text-[11px] text-white/40 mt-0.5">Brands can only contact verified profiles.</p>
                                </div>
                                <Link href="/creators/profile"
                                    className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-black text-xs uppercase tracking-widest hover:opacity-90 transition-all active:scale-95 touch-manipulation shadow-lg shadow-fuchsia-500/20">
                                    Set Up <ArrowUpRight size={12} />
                                </Link>
                            </div>
                        </div>
                    </div>

                    {/* ─── RIGHT COLUMN ─── */}
                    <div className="space-y-4">
                        {/* Quick Links */}
                        <div>
                            <p className="text-[10px] font-black text-white/30 uppercase tracking-[0.3em] mb-3">Quick Access</p>
                            <div className="space-y-2">
                                {QUICK_LINKS.map(({ label, href, icon: Icon, desc }) => (
                                    <Link key={label} href={href}
                                        className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#111] border border-white/[0.07] hover:border-fuchsia-500/25 hover:bg-fuchsia-500/5 transition-all duration-200 group">
                                        <div className="size-8 rounded-lg bg-fuchsia-500/10 flex items-center justify-center shrink-0">
                                            <Icon size={14} className="text-fuchsia-400" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-[12px] font-black text-white">{label}</p>
                                            <p className="text-[10px] text-white/30">{desc}</p>
                                        </div>
                                        <ArrowUpRight size={12} className="text-white/20 group-hover:text-fuchsia-400 transition-colors" />
                                    </Link>
                                ))}
                            </div>
                        </div>

                        {/* Ecosystem security */}
                        <div className="rounded-2xl bg-[#0e0e0e] border border-white/[0.07] p-5 text-center space-y-3">
                            <div className="size-10 rounded-xl bg-[#1a1a1a] border border-white/10 flex items-center justify-center mx-auto">
                                <ShieldCheck size={18} className="text-fuchsia-400" />
                            </div>
                            <p className="text-[11px] font-black text-white uppercase tracking-widest">Protocol Guard</p>
                            <p className="text-[10px] text-white/30 leading-relaxed">Promo codes are end-to-end encrypted. Yields settled instantly via EataPay.</p>
                        </div>

                        {/* Content empty state */}
                        <div className="rounded-2xl bg-[#0e0e0e] border border-white/[0.07] p-5 flex flex-col items-center text-center gap-3">
                            <div className="size-10 rounded-xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
                                <TrendingUp size={16} className="text-pink-400" />
                            </div>
                            <div>
                                <p className="text-[12px] font-black text-white">No Content Yet</p>
                                <p className="text-[10px] text-white/30 mt-0.5">Create content linked to EataLyft services to unlock brand deal eligibility.</p>
                            </div>
                            <Link href="/creators/content"
                                className="text-[10px] font-black text-fuchsia-400 hover:text-fuchsia-300 transition-colors flex items-center gap-1 uppercase tracking-widest">
                                Add Content <ChevronRight size={10} />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            {/* ═══ DEPLOY CAMPAIGN MODAL ═══ */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-md w-full mx-auto [&>button]:hidden">
                    <motion.div
                        initial={{ opacity: 0, y: 30, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        className="relative bg-[#141414] border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl"
                    >
                        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-fuchsia-500/60 to-transparent" />
                        <div className="flex items-center justify-between p-6 border-b border-white/[0.06]">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center">
                                    <Sparkles size={16} className="text-fuchsia-400 animate-pulse" />
                                </div>
                                <div>
                                    <h2 className="text-base font-black text-white uppercase tracking-tight">New Campaign</h2>
                                    <p className="text-[9px] text-white/30 font-bold uppercase tracking-widest">Deploy promo node</p>
                                </div>
                            </div>
                            <button onClick={() => setIsCreateOpen(false)}
                                className="size-8 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors touch-manipulation">
                                <X size={14} className="text-white/50" />
                            </button>
                        </div>

                        <form onSubmit={handleCreatePromo} className="p-6 space-y-5 max-h-[70vh] overflow-y-auto no-scrollbar">
                            <div className="space-y-1.5">
                                <Label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Voucher Code</Label>
                                <Input name="code" required placeholder="e.g. ZAYNE50"
                                    className="h-12 rounded-2xl bg-[#1c1c1c] border-white/10 font-black text-xl uppercase tracking-widest focus:border-fuchsia-500/50 text-white placeholder:text-white/20" />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Campaign Name</Label>
                                <Input name="name" required placeholder="Summer Mobility Special"
                                    className="h-12 rounded-2xl bg-[#1c1c1c] border-white/10 font-bold focus:border-fuchsia-500/50 text-white placeholder:text-white/20" />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Discount Type</Label>
                                    <Select name="discountType" defaultValue="percentage">
                                        <SelectTrigger className="h-12 rounded-2xl bg-[#1c1c1c] border-white/10 font-bold text-xs text-white">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-2xl bg-[#1a1a1a] border-white/10">
                                            <SelectItem value="percentage" className="font-bold text-white">Percentage (%)</SelectItem>
                                            <SelectItem value="fixed" className="font-bold text-white">Fixed (XAF)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Value</Label>
                                    <Input name="discountValue" type="number" defaultValue={10} required
                                        className="h-12 rounded-2xl bg-[#1c1c1c] border-white/10 font-black text-xl focus:border-fuchsia-500/50 text-white" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black text-fuchsia-400 uppercase tracking-widest">Applies To</Label>
                                <div className="grid grid-cols-2 gap-2">
                                    {SERVICES.map(s => (
                                        <label key={s} className="flex items-center gap-2.5 p-3 rounded-xl bg-[#1c1c1c] border border-white/10 cursor-pointer hover:border-fuchsia-500/30 transition-all group">
                                            <Checkbox name={`service-${s}`} defaultChecked className="border-white/30" />
                                            <span className="text-[11px] font-black text-white/60 group-hover:text-white uppercase tracking-widest">{s}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[10px] font-black text-white/40 uppercase tracking-widest">Max Uses (optional)</Label>
                                <Input name="maxUses" type="number" placeholder="Unlimited"
                                    className="h-12 rounded-2xl bg-[#1c1c1c] border-white/10 font-bold focus:border-fuchsia-500/50 text-white placeholder:text-white/20" />
                            </div>
                            <button type="submit" disabled={isSaving}
                                className="w-full h-14 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:opacity-90 disabled:opacity-40 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation shadow-xl shadow-fuchsia-500/20 flex items-center justify-center gap-2">
                                {isSaving ? <><Loader2 size={16} className="animate-spin" /> Deploying…</> : <><Zap size={16} /> Deploy Campaign</>}
                            </button>
                        </form>
                    </motion.div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
