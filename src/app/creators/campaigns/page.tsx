'use client';

import React, { useState, useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, doc, addDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
    Tag, Plus, Loader2, Zap, X, Sparkles, Search, CheckCircle2, Clock, ShieldCheck,
    ChevronDown, BarChart3, Users, ToggleLeft, ToggleRight, Edit3,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';

type PromoCode = {
    id: string; code: string; name: string;
    discountType: 'percentage' | 'fixed'; discountValue: number;
    usedCount: number; maxUses?: number | null; isActive: boolean;
    applicableServices: string[]; createdAt: any;
};

const SERVICES = ['Rides', 'Food', 'Parcels', 'Bus'];

export default function CampaignsPage() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all');

    const promosQuery = useMemoFirebase(() =>
        (firestore && user)
            ? query(collection(firestore, 'promo_codes'), where('creatorId', '==', user.uid), orderBy('createdAt', 'desc'))
            : null,
        [firestore, user]);

    const { data: promos, isLoading } = useCollection<PromoCode>(promosQuery);

    const displayed = useMemo(() => {
        let list = (promos || []).filter(p => p.id !== '_init');
        if (filter === 'active') list = list.filter(p => p.isActive);
        if (filter === 'paused') list = list.filter(p => !p.isActive);
        if (search.trim()) {
            const q = search.toLowerCase();
            list = list.filter(p => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q));
        }
        return list;
    }, [promos, filter, search]);

    const totalRedemptions = useMemo(() => displayed.reduce((s, p) => s + (p.usedCount || 0), 0), [displayed]);

    const handleCreatePromo = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!user || !firestore || isSaving) return;
        setIsSaving(true);
        const fd = new FormData(e.currentTarget);
        const selectedServices = SERVICES.filter(s => fd.get(`service-${s}`) === 'on');
        const data = {
            code: (fd.get('code') as string).toUpperCase(),
            name: fd.get('name') as string,
            discountType: fd.get('discountType') as string,
            discountValue: Number(fd.get('discountValue')),
            maxUses: Number(fd.get('maxUses')) || null,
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
            toast({ title: 'Campaign Deployed 🚀', description: 'Promo node is now live.' });
            setIsCreateOpen(false);
            (e.target as HTMLFormElement).reset();
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        } finally {
            setIsSaving(false);
        }
    };

    const handleToggle = async (promo: PromoCode) => {
        if (!firestore) return;
        try {
            await updateDoc(doc(firestore, 'promo_codes', promo.id), {
                isActive: !promo.isActive,
                updatedAt: serverTimestamp(),
            });
            toast({ title: promo.isActive ? 'Campaign paused' : 'Campaign activated' });
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        }
    };

    return (
        <div className="min-h-screen bg-[#070707] text-white pb-32 lg:pb-10">

            {/* ─── HEADER ─── */}
            <header className="sticky top-0 z-30 bg-[#070707]/80 backdrop-blur-xl border-b border-white/[0.06] px-5 md:px-8 py-4 flex items-center justify-between">
                <div>
                    <p className="text-[10px] font-black text-fuchsia-400 uppercase tracking-[0.3em]">Creator Studio</p>
                    <h1 className="text-xl font-black text-white mt-0.5">Campaigns</h1>
                </div>
                <Button onClick={() => setIsCreateOpen(true)} size="sm"
                    className="h-9 px-4 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:opacity-90 font-black text-[10px] uppercase tracking-widest gap-1.5 shadow-lg shadow-fuchsia-500/20 border-0">
                    <Plus size={14} /> New Campaign
                </Button>
            </header>

            <div className="max-w-5xl mx-auto px-5 md:px-8 py-6 space-y-6">

                {/* ─── SUMMARY CARDS ─── */}
                <div className="grid grid-cols-3 gap-4">
                    {[
                        { label: 'Total Campaigns', value: (promos?.filter(p=>p.id!=='_init')||[]).length, icon: Tag, color: 'fuchsia' },
                        { label: 'Active',          value: (promos?.filter(p=>p.id!=='_init'&&p.isActive)||[]).length, icon: CheckCircle2, color: 'emerald' },
                        { label: 'Redemptions',     value: totalRedemptions, icon: Users, color: 'blue' },
                    ].map(({ label, value, icon: Icon, color }) => (
                        <div key={label} className="rounded-2xl bg-[#111] border border-white/[0.07] p-4 md:p-5">
                            <div className={cn('size-8 rounded-xl flex items-center justify-center mb-3',
                                color === 'fuchsia' ? 'bg-fuchsia-500/15 text-fuchsia-400' :
                                color === 'emerald' ? 'bg-emerald-500/15 text-emerald-400' :
                                'bg-blue-500/15 text-blue-400')}>
                                <Icon size={14} />
                            </div>
                            <p className="text-2xl font-black text-white leading-none">{value}</p>
                            <p className="text-[10px] font-bold text-white/40 mt-1 uppercase tracking-widest">{label}</p>
                        </div>
                    ))}
                </div>

                {/* ─── SEARCH & FILTER ─── */}
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search campaigns…"
                            className="w-full h-11 pl-9 pr-4 rounded-xl bg-[#111] border border-white/[0.07] text-white text-sm font-bold placeholder:text-white/25 outline-none focus:border-fuchsia-500/40 transition-colors" />
                    </div>
                    <div className="flex gap-2">
                        {(['all', 'active', 'paused'] as const).map(f => (
                            <button key={f} onClick={() => setFilter(f)}
                                className={cn('h-11 px-4 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all touch-manipulation',
                                    filter === f
                                        ? 'bg-fuchsia-600 text-white shadow-lg shadow-fuchsia-500/20'
                                        : 'bg-[#111] border border-white/[0.07] text-white/40 hover:text-white hover:border-white/15'
                                )}>
                                {f}
                            </button>
                        ))}
                    </div>
                </div>

                {/* ─── CAMPAIGN LIST ─── */}
                {isLoading ? (
                    <div className="flex justify-center py-16"><Loader2 className="animate-spin size-6 text-fuchsia-500" /></div>
                ) : displayed.length === 0 ? (
                    <div className="py-20 flex flex-col items-center gap-5 text-center">
                        <div className="size-16 rounded-2xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center">
                            <Tag size={26} className="text-fuchsia-400" />
                        </div>
                        <div>
                            <p className="text-lg font-black text-white/50">No campaigns found</p>
                            <p className="text-sm text-white/25 mt-1">{search ? 'Try a different search' : 'Deploy your first campaign to get started'}</p>
                        </div>
                        {!search && (
                            <button onClick={() => setIsCreateOpen(true)}
                                className="px-6 py-3 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-sm font-black uppercase tracking-widest transition-all active:scale-95 touch-manipulation shadow-lg shadow-fuchsia-500/20">
                                Create Campaign
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <AnimatePresence>
                            {displayed.map((promo, i) => (
                                <motion.div key={promo.id}
                                    initial={{ opacity: 0, y: 16 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: i * 0.05 }}
                                    className="relative bg-[#111] border border-white/[0.07] rounded-2xl p-5 overflow-hidden group hover:border-white/15 transition-all duration-300">
                                    {/* Top line */}
                                    <div className={cn('absolute top-0 left-0 right-0 h-px',
                                        promo.isActive
                                            ? 'bg-gradient-to-r from-transparent via-fuchsia-500/50 to-transparent'
                                            : 'bg-gradient-to-r from-transparent via-white/10 to-transparent'
                                    )} />

                                    <div className="flex items-start justify-between mb-4">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-black text-fuchsia-400 font-mono tracking-widest">#{promo.code}</span>
                                                <div className={cn('size-1.5 rounded-full', promo.isActive ? 'bg-emerald-400 animate-pulse' : 'bg-white/20')} />
                                            </div>
                                            <h3 className="text-[15px] font-black text-white leading-tight">{promo.name}</h3>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-2xl font-black text-white leading-none">
                                                {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `XAF ${promo.discountValue}`}
                                            </p>
                                            <p className="text-[9px] text-white/25 uppercase tracking-widest mt-0.5">Discount</p>
                                        </div>
                                    </div>

                                    {/* Services */}
                                    <div className="flex flex-wrap gap-1.5 mb-4">
                                        {promo.applicableServices.map(s => (
                                            <span key={s} className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[9px] font-black text-white/40 uppercase tracking-widest">{s}</span>
                                        ))}
                                    </div>

                                    {/* Stats + toggle */}
                                    <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
                                        <div className="flex items-center gap-4">
                                            <div>
                                                <p className="text-[9px] font-black text-white/25 uppercase tracking-widest">Uses</p>
                                                <p className="text-sm font-black text-white">{promo.usedCount || 0}</p>
                                            </div>
                                            <div className="w-px h-6 bg-white/10" />
                                            <div>
                                                <p className="text-[9px] font-black text-white/25 uppercase tracking-widest">Limit</p>
                                                <p className="text-sm font-black text-white">{promo.maxUses || '∞'}</p>
                                            </div>
                                            {promo.createdAt?.toDate && (
                                                <>
                                                    <div className="w-px h-6 bg-white/10" />
                                                    <div>
                                                        <p className="text-[9px] font-black text-white/25 uppercase tracking-widest">Created</p>
                                                        <p className="text-[11px] font-bold text-white/50">{format(promo.createdAt.toDate(), 'MMM d')}</p>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                        <button onClick={() => handleToggle(promo)}
                                            className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all touch-manipulation active:scale-95',
                                                promo.isActive
                                                    ? 'bg-emerald-500/10 text-emerald-400 hover:bg-red-500/10 hover:text-red-400 border border-emerald-500/20 hover:border-red-500/20'
                                                    : 'bg-white/5 text-white/30 hover:bg-emerald-500/10 hover:text-emerald-400 border border-white/10 hover:border-emerald-500/20'
                                            )}>
                                            {promo.isActive ? <ToggleRight size={12} /> : <ToggleLeft size={12} />}
                                            {promo.isActive ? 'Active' : 'Paused'}
                                        </button>
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                )}

                {/* Security note */}
                <div className="flex items-center justify-center gap-2 text-[9px] font-black text-white/15 uppercase tracking-widest">
                    <ShieldCheck size={10} /> EataLyft Creator Protocol · All codes verified
                </div>
            </div>

            {/* ═══ DEPLOY MODAL ═══ */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-md w-full mx-auto [&>button]:hidden">
                    <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                        className="relative bg-[#141414] border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl">
                        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-fuchsia-500/60 to-transparent" />
                        <div className="flex items-center justify-between p-5 border-b border-white/[0.06]">
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center">
                                    <Sparkles size={15} className="text-fuchsia-400 animate-pulse" />
                                </div>
                                <div>
                                    <h2 className="text-[15px] font-black text-white">New Campaign</h2>
                                    <p className="text-[9px] text-white/30 uppercase tracking-widest">Deploy promo node</p>
                                </div>
                            </div>
                            <button onClick={() => setIsCreateOpen(false)}
                                className="size-8 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors touch-manipulation">
                                <X size={14} className="text-white/50" />
                            </button>
                        </div>
                        <form onSubmit={handleCreatePromo} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto no-scrollbar">
                            <div className="space-y-1.5">
                                <Label className="text-[9px] font-black text-white/40 uppercase tracking-widest">Voucher Code *</Label>
                                <Input name="code" required placeholder="e.g. ZAYNE50"
                                    className="h-12 rounded-xl bg-[#1c1c1c] border-white/10 font-black text-lg uppercase tracking-widest focus:border-fuchsia-500/50 text-white placeholder:text-white/20" />
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[9px] font-black text-white/40 uppercase tracking-widest">Campaign Name *</Label>
                                <Input name="name" required placeholder="Summer Mobility Special"
                                    className="h-12 rounded-xl bg-[#1c1c1c] border-white/10 font-bold focus:border-fuchsia-500/50 text-white placeholder:text-white/20" />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label className="text-[9px] font-black text-white/40 uppercase tracking-widest">Type</Label>
                                    <Select name="discountType" defaultValue="percentage">
                                        <SelectTrigger className="h-12 rounded-xl bg-[#1c1c1c] border-white/10 text-white text-xs font-bold">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="rounded-xl bg-[#1a1a1a] border-white/10">
                                            <SelectItem value="percentage" className="font-bold text-white">Percentage (%)</SelectItem>
                                            <SelectItem value="fixed" className="font-bold text-white">Fixed (XAF)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-[9px] font-black text-white/40 uppercase tracking-widest">Value</Label>
                                    <Input name="discountValue" type="number" defaultValue={10} required
                                        className="h-12 rounded-xl bg-[#1c1c1c] border-white/10 font-black text-xl focus:border-fuchsia-500/50 text-white" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[9px] font-black text-fuchsia-400 uppercase tracking-widest">Applies To</Label>
                                <div className="grid grid-cols-2 gap-2">
                                    {SERVICES.map(s => (
                                        <label key={s} className="flex items-center gap-2.5 p-3 rounded-xl bg-[#1c1c1c] border border-white/10 cursor-pointer hover:border-fuchsia-500/30 transition-all">
                                            <Checkbox name={`service-${s}`} defaultChecked className="border-white/30" />
                                            <span className="text-[10px] font-black text-white/50 uppercase tracking-widest">{s}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <Label className="text-[9px] font-black text-white/40 uppercase tracking-widest">Max Uses (optional)</Label>
                                <Input name="maxUses" type="number" placeholder="Unlimited"
                                    className="h-12 rounded-xl bg-[#1c1c1c] border-white/10 font-bold focus:border-fuchsia-500/50 text-white placeholder:text-white/20" />
                            </div>
                            <button type="submit" disabled={isSaving}
                                className="w-full h-14 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:opacity-90 disabled:opacity-40 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation flex items-center justify-center gap-2 shadow-lg shadow-fuchsia-500/20">
                                {isSaving ? <><Loader2 size={16} className="animate-spin" /> Deploying…</> : <><Zap size={16} /> Deploy Campaign</>}
                            </button>
                        </form>
                    </motion.div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
