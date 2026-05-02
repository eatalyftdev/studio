'use client';

import React, { useState, useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, doc, addDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
    Tag, Plus, Loader2, Zap, X, Sparkles, Search, CheckCircle2,
    ShieldCheck, Users, ToggleLeft, ToggleRight, Sun, Moon,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { useCreatorTheme } from '@/components/creators/theme-context';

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
    const { isDark, toggleTheme } = useCreatorTheme();
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'active' | 'paused'>('all');

    const promosQuery = useMemoFirebase(() =>
        (firestore && user) ? query(collection(firestore, 'promo_codes'), where('creatorId', '==', user.uid), orderBy('createdAt', 'desc')) : null,
        [firestore, user]);

    const { data: promos, isLoading } = useCollection<PromoCode>(promosQuery);

    const displayed = useMemo(() => {
        let list = (promos || []).filter(p => p.id !== '_init');
        if (filter === 'active') list = list.filter(p => p.isActive);
        if (filter === 'paused') list = list.filter(p => !p.isActive);
        if (search.trim()) { const q = search.toLowerCase(); list = list.filter(p => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)); }
        return list;
    }, [promos, filter, search]);

    const totalRedemptions = useMemo(() => displayed.reduce((s, p) => s + (p.usedCount || 0), 0), [displayed]);

    const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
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
            maxUsesPerUser: 1, isActive: true,
            applicableServices: selectedServices, creatorId: user.uid, usedCount: 0,
            createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        };
        try {
            const ref = await addDoc(collection(firestore, 'promo_codes'), data);
            await updateDoc(ref, { id: ref.id });
            toast({ title: 'Campaign deployed 🚀', description: 'Promo is now live.' });
            setIsCreateOpen(false);
            (e.target as HTMLFormElement).reset();
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        } finally { setIsSaving(false); }
    };

    const handleToggle = async (promo: PromoCode) => {
        if (!firestore) return;
        try {
            await updateDoc(doc(firestore, 'promo_codes', promo.id), { isActive: !promo.isActive, updatedAt: serverTimestamp() });
            toast({ title: promo.isActive ? 'Campaign paused' : 'Campaign activated' });
        } catch (err) {
            toast({ title: 'Error', description: (err as Error).message, variant: 'destructive' });
        }
    };

    /* Theme */
    const bg   = isDark ? 'bg-[#070707]'         : 'bg-[#f2f2f2]';
    const card = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const txt  = isDark ? 'text-white'            : 'text-gray-900';
    const sub  = isDark ? 'text-white/40'         : 'text-gray-400';
    const sub2 = isDark ? 'text-white/25'         : 'text-gray-400';

    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>

            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4 flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <div>
                    <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Creators Hub</p>
                    <h1 className={cn('text-xl font-black mt-0.5', txt)}>Campaigns</h1>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={toggleTheme}
                        className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                            isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                        {isDark ? <Sun size={15} /> : <Moon size={15} />}
                    </button>
                    <button onClick={() => setIsCreateOpen(true)}
                        className="h-9 px-4 rounded-xl bg-[#f20d0d] hover:bg-[#d40b0b] text-white font-black text-[10px] uppercase tracking-widest flex items-center gap-1.5 shadow-lg shadow-[#f20d0d]/20 transition-all active:scale-95">
                        <Plus size={14} /> New
                    </button>
                </div>
            </header>

            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">

                {/* Summary cards */}
                <div className="grid grid-cols-3 gap-3">
                    {[
                        { label: 'Total',        value: (promos?.filter(p=>p.id!=='_init')||[]).length,              icon: Tag,          color: 'text-[#f20d0d]', bg: 'bg-[#f20d0d]/10', border: 'border-[#f20d0d]/20' },
                        { label: 'Active',        value: (promos?.filter(p=>p.id!=='_init'&&p.isActive)||[]).length,  icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
                        { label: 'Redemptions',   value: totalRedemptions,                                            icon: Users,        color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' },
                    ].map(({ label, value, icon: Icon, color, bg: iBg, border: iBorder }, i) => (
                        <motion.div key={label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                            className={cn('rounded-2xl border p-4', card)}>
                            <div className={cn('size-8 rounded-xl flex items-center justify-center mb-3 border', iBg, iBorder)}>
                                <Icon size={14} className={color} />
                            </div>
                            <p className={cn('text-2xl font-black leading-none', txt)}>{value}</p>
                            <p className={cn('text-[9px] font-bold mt-1 uppercase tracking-widest', sub)}>{label}</p>
                        </motion.div>
                    ))}
                </div>

                {/* Search & filter */}
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search size={14} className={cn('absolute left-3.5 top-1/2 -translate-y-1/2', sub)} />
                        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search campaigns…"
                            className={cn('w-full h-11 pl-9 pr-4 rounded-xl text-sm font-bold outline-none border transition-colors',
                                isDark ? 'bg-[#0f0f0f] border-white/[0.07] text-white placeholder:text-white/25 focus:border-[#f20d0d]/40' : 'bg-white border-gray-200 text-gray-900 placeholder:text-gray-400 focus:border-[#f20d0d]/40')} />
                    </div>
                    <div className="flex gap-2">
                        {(['all', 'active', 'paused'] as const).map(f => (
                            <button key={f} onClick={() => setFilter(f)}
                                className={cn('h-11 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all touch-manipulation',
                                    filter === f ? 'bg-[#f20d0d] text-white shadow-lg shadow-[#f20d0d]/20'
                                        : isDark ? 'bg-[#0f0f0f] border border-white/[0.07] text-white/40 hover:text-white' : 'bg-white border border-gray-200 text-gray-400 hover:text-gray-700')}>
                                {f}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Campaign list */}
                {isLoading ? (
                    <div className="flex justify-center py-16"><Loader2 className="animate-spin size-6 text-[#f20d0d]" /></div>
                ) : displayed.length === 0 ? (
                    <div className="py-20 flex flex-col items-center gap-5 text-center">
                        <div className="size-16 rounded-2xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center">
                            <Tag size={26} className="text-[#f20d0d]" />
                        </div>
                        <div>
                            <p className={cn('text-lg font-black', sub)}>No campaigns found</p>
                            <p className={cn('text-sm mt-1', sub2)}>{search ? 'Try a different search' : 'Deploy your first campaign'}</p>
                        </div>
                        {!search && (
                            <button onClick={() => setIsCreateOpen(true)}
                                className="px-6 py-3 rounded-xl bg-[#f20d0d] hover:bg-[#d40b0b] text-white text-sm font-black uppercase tracking-widest transition-all active:scale-95 shadow-lg shadow-[#f20d0d]/20">
                                Create Campaign
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <AnimatePresence>
                            {displayed.map((promo, i) => (
                                <motion.div key={promo.id}
                                    initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                                    className={cn('relative border rounded-2xl p-5 overflow-hidden transition-all duration-300', card,
                                        isDark ? 'hover:border-white/15' : 'hover:border-gray-300')}>
                                    <div className={cn('absolute top-0 left-0 right-0 h-px',
                                        promo.isActive ? 'bg-gradient-to-r from-transparent via-[#f20d0d]/50 to-transparent'
                                            : 'bg-gradient-to-r from-transparent via-white/10 to-transparent')} />
                                    <div className="flex items-start justify-between mb-4">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-black text-[#f20d0d] font-mono tracking-widest">#{promo.code}</span>
                                                <div className={cn('size-1.5 rounded-full', promo.isActive ? 'bg-emerald-400 animate-pulse' : isDark ? 'bg-white/20' : 'bg-gray-300')} />
                                            </div>
                                            <h3 className={cn('text-[15px] font-black leading-tight', txt)}>{promo.name}</h3>
                                        </div>
                                        <div className="text-right">
                                            <p className={cn('text-2xl font-black leading-none', txt)}>
                                                {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `${promo.discountValue.toLocaleString()} FCFA`}
                                            </p>
                                            <p className={cn('text-[9px] uppercase tracking-widest mt-0.5', sub2)}>Discount</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 mb-4">
                                        {promo.applicableServices.map(s => (
                                            <span key={s} className={cn('px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest border',
                                                isDark ? 'bg-white/5 border-white/10 text-white/40' : 'bg-gray-100 border-gray-200 text-gray-400')}>{s}</span>
                                        ))}
                                    </div>
                                    <div className={cn('flex items-center justify-between pt-3 border-t', isDark ? 'border-white/[0.06]' : 'border-gray-100')}>
                                        <div className="flex items-center gap-4">
                                            {[
                                                { l: 'Uses',    v: promo.usedCount || 0 },
                                                { l: 'Limit',   v: promo.maxUses || '∞' },
                                                ...(promo.createdAt?.toDate ? [{ l: 'Created', v: format(promo.createdAt.toDate(), 'MMM d') }] : []),
                                            ].map(({ l, v }, idx) => (
                                                <React.Fragment key={l}>
                                                    {idx > 0 && <div className={cn('w-px h-5', isDark ? 'bg-white/10' : 'bg-gray-200')} />}
                                                    <div>
                                                        <p className={cn('text-[8px] font-black uppercase tracking-widest', sub2)}>{l}</p>
                                                        <p className={cn('text-sm font-black', txt)}>{v}</p>
                                                    </div>
                                                </React.Fragment>
                                            ))}
                                        </div>
                                        <button onClick={() => handleToggle(promo)}
                                            className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all touch-manipulation active:scale-95 border',
                                                promo.isActive
                                                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20'
                                                    : isDark ? 'bg-white/5 text-white/30 border-white/10 hover:bg-emerald-500/10 hover:text-emerald-400 hover:border-emerald-500/20'
                                                    : 'bg-gray-100 text-gray-400 border-gray-200 hover:bg-emerald-50 hover:text-emerald-600 hover:border-emerald-200')}>
                                            {promo.isActive ? <ToggleRight size={12} /> : <ToggleLeft size={12} />}
                                            {promo.isActive ? 'Active' : 'Paused'}
                                        </button>
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                )}

                <div className={cn('flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest', isDark ? 'text-white/15' : 'text-gray-300')}>
                    <ShieldCheck size={10} /> EataLyft Creator Protocol · All codes verified
                </div>
            </div>

            {/* Deploy Modal */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-md w-full mx-auto [&>button]:hidden">
                    <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                        className={cn('relative rounded-[2rem] overflow-hidden shadow-2xl border', isDark ? 'bg-[#141414] border-white/10' : 'bg-white border-gray-200')}>
                        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[#f20d0d]/60 to-transparent" />
                        <div className={cn('flex items-center justify-between p-5 border-b', isDark ? 'border-white/[0.06]' : 'border-gray-100')}>
                            <div className="flex items-center gap-3">
                                <div className="size-9 rounded-xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center">
                                    <Sparkles size={15} className="text-[#f20d0d] animate-pulse" />
                                </div>
                                <div>
                                    <h2 className={cn('text-[15px] font-black', isDark ? 'text-white' : 'text-gray-900')}>New Campaign</h2>
                                    <p className={cn('text-[9px] uppercase tracking-widest', isDark ? 'text-white/30' : 'text-gray-400')}>Deploy promo code</p>
                                </div>
                            </div>
                            <button onClick={() => setIsCreateOpen(false)}
                                className={cn('size-8 rounded-xl flex items-center justify-center transition-colors',
                                    isDark ? 'bg-white/5 hover:bg-white/10 text-white/50' : 'bg-gray-100 hover:bg-gray-200 text-gray-500')}>
                                <X size={14} />
                            </button>
                        </div>
                        <form onSubmit={handleCreate} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto no-scrollbar">
                            {[
                                { n: 'code', label: 'Voucher Code *', placeholder: 'e.g. ZAYNE50', cls: 'uppercase tracking-widest font-black text-lg' },
                                { n: 'name', label: 'Campaign Name *', placeholder: 'Summer Mobility Special', cls: 'font-bold' },
                            ].map(({ n, label, placeholder, cls }) => (
                                <div key={n} className="space-y-1.5">
                                    <Label className={cn('text-[9px] font-black uppercase tracking-widest', isDark ? 'text-white/40' : 'text-gray-400')}>{label}</Label>
                                    <Input name={n} required placeholder={placeholder}
                                        className={cn('h-12 rounded-xl border', cls, isDark ? 'bg-[#1c1c1c] border-white/10 text-white placeholder:text-white/20 focus:border-[#f20d0d]/50' : 'bg-gray-50 border-gray-200 text-gray-900 focus:border-[#f20d0d]/50')} />
                                </div>
                            ))}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label className={cn('text-[9px] font-black uppercase tracking-widest', isDark ? 'text-white/40' : 'text-gray-400')}>Type</Label>
                                    <Select name="discountType" defaultValue="percentage">
                                        <SelectTrigger className={cn('h-12 rounded-xl border text-xs font-bold', isDark ? 'bg-[#1c1c1c] border-white/10 text-white' : 'bg-gray-50 border-gray-200 text-gray-900')}>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className={cn('rounded-xl', isDark ? 'bg-[#1a1a1a] border-white/10' : 'bg-white border-gray-200')}>
                                            <SelectItem value="percentage" className={cn('font-bold', isDark ? 'text-white' : 'text-gray-900')}>Percentage (%)</SelectItem>
                                            <SelectItem value="fixed"      className={cn('font-bold', isDark ? 'text-white' : 'text-gray-900')}>Fixed (FCFA)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className={cn('text-[9px] font-black uppercase tracking-widest', isDark ? 'text-white/40' : 'text-gray-400')}>Value</Label>
                                    <Input name="discountValue" type="number" defaultValue={10} required
                                        className={cn('h-12 rounded-xl border font-black text-xl', isDark ? 'bg-[#1c1c1c] border-white/10 text-white focus:border-[#f20d0d]/50' : 'bg-gray-50 border-gray-200 text-gray-900 focus:border-[#f20d0d]/50')} />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[9px] font-black text-[#f20d0d] uppercase tracking-widest">Applies To</Label>
                                <div className="grid grid-cols-2 gap-2">
                                    {SERVICES.map(s => (
                                        <label key={s} className={cn('flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer hover:border-[#f20d0d]/30 transition-all',
                                            isDark ? 'bg-[#1c1c1c] border-white/10' : 'bg-gray-50 border-gray-200')}>
                                            <Checkbox name={`service-${s}`} defaultChecked className="border-white/30" />
                                            <span className={cn('text-[10px] font-black uppercase tracking-widest', isDark ? 'text-white/50' : 'text-gray-500')}>{s}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <Label className={cn('text-[9px] font-black uppercase tracking-widest', isDark ? 'text-white/40' : 'text-gray-400')}>Max Uses (optional)</Label>
                                <Input name="maxUses" type="number" placeholder="Unlimited"
                                    className={cn('h-12 rounded-xl border font-bold', isDark ? 'bg-[#1c1c1c] border-white/10 text-white placeholder:text-white/20 focus:border-[#f20d0d]/50' : 'bg-gray-50 border-gray-200 text-gray-900 focus:border-[#f20d0d]/50')} />
                            </div>
                            <button type="submit" disabled={isSaving}
                                className="w-full h-14 rounded-xl bg-[#f20d0d] hover:bg-[#d40b0b] disabled:opacity-40 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation flex items-center justify-center gap-2 shadow-lg shadow-[#f20d0d]/20">
                                {isSaving ? <><Loader2 size={16} className="animate-spin" /> Deploying…</> : <><Zap size={16} /> Deploy Campaign</>}
                            </button>
                        </form>
                    </motion.div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
