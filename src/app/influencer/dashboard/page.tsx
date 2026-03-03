'use client';

/**
 * @fileOverview Influencer Growth Terminal.
 * Centralized node for managing promo campaigns and yield analytics.
 */

import React, { useState, useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, where, orderBy, doc, addDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Activity, 
    Star, 
    Wallet, 
    Plus, 
    Zap, 
    TrendingUp, 
    Tag, 
    Users, 
    ShieldCheck, 
    ArrowRight,
    Search,
    ChevronRight,
    CheckCircle2,
    Clock,
    X,
    Sparkles,
    Camera,
    Loader2
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription, 
    DialogFooter 
} from '@/components/ui/dialog';
import { 
    Select, 
    SelectContent, 
    SelectItem, 
    SelectTrigger, 
    SelectValue 
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import Link from 'next/link';

type PromoCode = {
    id: string;
    code: string;
    name: string;
    discountType: 'percentage' | 'fixed';
    discountValue: number;
    usedCount: number;
    maxUses?: number;
    isActive: boolean;
    applicableServices: string[];
    createdAt: any;
};

const SERVICES = ['Rides', 'Food', 'Parcels', 'Bus'];

export default function InfluencerDashboard() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // 1. Fetch Performance Data
    const influencerRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'influencers', user.uid) : null, [firestore, user]);
    const promosQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'promo_codes'), where('creatorId', '==', user.uid), orderBy('createdAt', 'desc')) : null, [firestore, user]);

    const { data: profile, isLoading: isProfileLoading } = useDoc<any>(influencerRef);
    const { data: promos, isLoading: arePromosLoading } = useCollection<PromoCode>(promosQuery);

    const metrics = useMemo(() => {
        if (!promos) return { totalRedemptions: 0, activeCampaigns: 0 };
        const valid = promos.filter(p => p.id !== '_init');
        return {
            totalRedemptions: valid.reduce((sum, p) => sum + (p.usedCount || 0), 0),
            activeCampaigns: valid.filter(p => p.isActive).length
        };
    }, [promos]);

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
            const docRef = await addDoc(collection(firestore, 'promo_codes'), data);
            await updateDoc(docRef, { id: docRef.id });
            toast({ title: "Campaign Deployed 🚀", description: "Your promo node is now live in the ecosystem." });
            setIsCreateOpen(false);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    if (isProfileLoading || arePromosLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 flex flex-col animate-in fade-in duration-1000">
            {/* Header Protocol */}
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 bg-secondary/30 relative">
                        <Avatar className="size-full rounded-xl">
                            <AvatarImage src={user?.photoURL || ''} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary uppercase">{user?.displayName?.[0]}</AvatarFallback>
                        </Avatar>
                        <div className="absolute -bottom-1 -right-1 size-4 rounded-full border-2 border-background bg-green-500 animate-pulse"></div>
                    </div>
                    <div className="flex flex-col min-w-0">
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">{user?.displayName?.split(' ')[0] || 'Influencer'} Hub</h1>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mt-1.5 flex items-center gap-1.5">
                            <Activity size={10} className="animate-pulse" /> 
                            Creator Node Live
                        </span>
                    </div>
                </div>
                <Button onClick={() => setIsCreateOpen(true)} className="rounded-2xl h-11 px-6 font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2 group">
                    <Plus className="size-4 group-hover:rotate-90 transition-transform duration-500" />
                    New Campaign
                </Button>
            </header>

            <main className="max-w-5xl mx-auto w-full p-6 md:p-10 space-y-12 pb-40">
                {/* 1. Metric Registry */}
                <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="p-8 rounded-[2.5rem] bg-gradient-to-br from-[#1c2434] via-primary to-black text-white shadow-2xl relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-48 bg-white/5 rounded-full blur-[60px] group-hover:scale-110 transition-transform duration-1000"></div>
                        <div className="relative z-10 space-y-1">
                            <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Available Yield</p>
                            <div className="flex items-baseline gap-2">
                                <span className="text-primary text-xl font-black italic">₣</span>
                                <h2 className="text-4xl font-black tracking-tighter leading-none">{profile?.balance?.toLocaleString() || '0'}</h2>
                            </div>
                            <Button variant="ghost" className="mt-6 h-8 text-[8px] font-black uppercase tracking-widest text-white/60 hover:text-white group/btn p-0" asChild>
                                <Link href="/influencer/wallet">Audit Ledger <ArrowRight className="size-3 ml-1 group-hover/btn:translate-x-1 transition-transform"/></Link>
                            </Button>
                        </div>
                    </div>

                    <div className="p-8 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all active:scale-[0.98]">
                        <div className="flex justify-between items-start">
                            <div className="size-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 shadow-sm"><Users size={20} /></div>
                            <Badge className="bg-blue-500/10 text-blue-500 border-none text-[8px] font-black uppercase">Grid Growth</Badge>
                        </div>
                        <div className="mt-6">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">Redemptions</p>
                            <p className="text-3xl font-black tracking-tighter text-foreground">{metrics.totalRedemptions}</p>
                        </div>
                    </div>

                    <div className="p-8 rounded-[2.5rem] bg-card border border-border/50 shadow-sm flex flex-col justify-between group hover:border-primary/30 transition-all active:scale-[0.98]">
                        <div className="flex justify-between items-start">
                            <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 shadow-sm"><Tag size={20} /></div>
                            <div className="size-2 rounded-full bg-green-500 animate-pulse"></div>
                        </div>
                        <div className="mt-6">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">Active Nodes</p>
                            <p className="text-3xl font-black tracking-tighter text-foreground">{metrics.activeCampaigns}</p>
                        </div>
                    </div>
                </section>

                {/* 2. Campaign Manifest */}
                <section className="space-y-8">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex flex-col gap-1">
                            <h3 className="text-2xl font-black uppercase tracking-tighter">My Campaigns</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Node Manifest</p>
                        </div>
                        <div className="relative group max-w-xs">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input className="h-10 pl-11 rounded-xl bg-secondary/50 border-none shadow-inner font-bold text-[10px] uppercase tracking-widest" placeholder="Filter codes..." />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {promos?.filter(p => p.id !== '_init').map((promo) => (
                            <div key={promo.id} className="bg-card border border-border/50 rounded-[2.5rem] p-8 shadow-sm hover:shadow-xl transition-all duration-700 relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent"></div>
                                <div className="flex justify-between items-start mb-8">
                                    <div className="space-y-1">
                                        <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 font-black text-[10px] tracking-widest uppercase px-3 h-6 mb-2">#{promo.code}</Badge>
                                        <h4 className="text-xl font-black uppercase tracking-tighter leading-none">{promo.name}</h4>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-2xl font-black text-foreground tracking-tighter leading-none">
                                            {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `₣${promo.discountValue}`}
                                        </p>
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Value Node</span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-2 mb-8">
                                    {promo.applicableServices.map(s => (
                                        <Badge key={s} variant="secondary" className="text-[8px] h-5 font-black uppercase px-2 bg-secondary/50 border-none">{s}</Badge>
                                    ))}
                                </div>

                                <div className="pt-6 border-t border-border/10 flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Redemptions</span>
                                            <p className="text-lg font-black leading-none mt-1">{promo.usedCount || 0}</p>
                                        </div>
                                        <div className="w-px h-6 bg-border/50"></div>
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Grid Limit</span>
                                            <p className="text-lg font-black leading-none mt-1">{promo.maxUses || '∞'}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className={cn("size-1.5 rounded-full", promo.isActive ? "bg-green-500 animate-pulse" : "bg-slate-400")}></div>
                                        <span className={cn("text-[9px] font-black uppercase tracking-widest", promo.isActive ? "text-green-500" : "text-muted-foreground opacity-40")}>
                                            {promo.isActive ? 'ACTIVE' : 'PAUSED'}
                                        </span>
                                    </div>
                                </div>
                                <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-1000"></div>
                            </div>
                        ))}

                        {promos?.filter(p => p.id !== '_init').length === 0 && (
                            <div className="col-span-full py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                                <Tag size={64} className="text-muted-foreground" />
                                <div className="space-y-2">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Manifest Inactive</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                                        Deploy your first campaign node to start accumulating ecosystem yields.
                                    </p>
                                </div>
                                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => setIsCreateOpen(true)}>
                                    Initialize Campaign
                                </Button>
                            </div>
                        )}
                    </div>
                </section>

                <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                    <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                        <ShieldCheck size={32} />
                    </div>
                    <div className="space-y-2">
                        <h4 className="text-lg font-black uppercase tracking-tighter leading-none">Security Core Active</h4>
                        <p className="text-[10px] text-muted-foreground font-medium px-10 leading-relaxed uppercase tracking-widest opacity-60">
                            Creator codes are end-to-end synchronized. Yields are calculated during final mission settlement and credited instantly to your EataPay node.
                        </p>
                    </div>
                </div>
            </main>

            {/* Campaign Deployment Dialog */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Sparkles className="text-primary size-6 animate-pulse" /> New Campaign Node
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Deploy a custom promo code to your network.</DialogDescription>
                    </DialogHeader>
                    
                    <form onSubmit={handleCreatePromo} className="p-8 space-y-8 max-h-[70vh] overflow-y-auto no-scrollbar">
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Voucher Code (Unique)</Label>
                            <Input name="code" required placeholder="e.g. ZAYNE50" className="h-14 rounded-2xl bg-secondary/50 border-none font-black text-2xl uppercase tracking-widest shadow-inner px-6" />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Campaign Headline</Label>
                            <Input name="name" required placeholder="Summer Mobility Special" className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" />
                        </div>

                        <div className="grid grid-cols-2 gap-6">
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Yield Type</Label>
                                <Select name="discountType" defaultValue="percentage">
                                    <SelectTrigger className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner text-xs uppercase tracking-widest">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl">
                                        <SelectItem value="percentage" className="py-3 font-bold uppercase text-[9px] tracking-widest">Percentage (%)</SelectItem>
                                        <SelectItem value="fixed" className="py-3 font-bold uppercase text-[9px] tracking-widest">Fixed (₣)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Yield Value</Label>
                                <Input name="discountValue" type="number" defaultValue={10} required className="h-14 rounded-2xl bg-secondary/50 border-none font-black text-2xl px-6 shadow-inner" />
                            </div>
                        </div>

                        <div className="space-y-4">
                            <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Protocol Jurisdiction</Label>
                            <div className="grid grid-cols-2 gap-3">
                                {SERVICES.map(service => (
                                    <label key={service} className="flex items-center gap-3 p-4 rounded-2xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all group">
                                        <Checkbox name={`service-${service}`} defaultChecked={true} />
                                        <span className="text-[10px] font-black uppercase tracking-widest">{service} Hub</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Grid Load (Max Uses)</Label>
                            <Input name="maxUses" type="number" placeholder="Unlimited" className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" />
                        </div>

                        <Button type="submit" disabled={isSaving} className="w-full h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                            {isSaving ? 'Synchronizing...' : 'Deploy Campaign Node'}
                        </Button>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}