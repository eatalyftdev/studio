'use client';

/**
 * @fileOverview FixHub Professional Profile Terminal.
 * High-fidelity identity node for technicians.
 * 
 * - Real-time Firestore Sync.
 * - Glassmorphic design with Space Grotesk typography.
 * - Specialized professional navigation.
 */

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Edit, 
    Star, 
    ShieldCheck, 
    Award, 
    Shield, 
    Leaf, 
    ChevronRight,
    MapPin,
    Activity,
    Image as ImageIcon
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import HandymanNav from '@/components/handyman/handyman-nav';
import Image from 'next/image';

type HandymanProfile = {
    id: string;
    firstName: string;
    lastName: string;
    specialty: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
    isVerified: boolean;
    isOnline: boolean;
};

export default function HandymanProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();

    const proRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'handymen', user.uid);
    }, [user, firestore]);

    const { data: pro, isLoading: isProLoading } = useDoc<HandymanProfile>(proRef);

    const handleStatusToggle = async () => {
        if (!proRef || !pro) return;
        const newStatus = !pro.isOnline;
        try {
            await updateDoc(proRef, { 
                isOnline: newStatus, 
                availability: newStatus ? 'available' : 'offline',
                updatedAt: serverTimestamp() 
            });
            toast({ title: `Node Status: ${newStatus ? 'ACTIVE' : 'OFFLINE'}` });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Sync Error', description: e.message });
        }
    };

    if (isUserLoading || isProLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Missing</div>;

    return (
        <div className="min-h-screen bg-background-dark text-slate-100 font-display selection:bg-primary selection:text-white pb-40">
            {/* iOS Status Bar Spacer */}
            <div className="h-12 w-full"></div>

            <main className="max-w-md mx-auto px-6 space-y-10">
                {/* Header Actions */}
                <div className="flex justify-between items-center">
                    <Button variant="ghost" size="icon" className="rounded-full size-12 bg-primary/10 text-primary hover:bg-primary/20" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <h1 className="text-xl font-black uppercase tracking-[0.3em]">Profile</h1>
                    <Button variant="ghost" size="icon" className="rounded-full size-12 bg-primary text-white shadow-xl shadow-primary/30 hover:bg-red-600">
                        <Edit size={20} />
                    </Button>
                </div>

                {/* Profile Hero Section */}
                <section className="flex flex-col items-center">
                    <div className="relative">
                        <div className="size-36 rounded-full p-1 bg-gradient-to-tr from-primary to-transparent animate-in fade-in zoom-in duration-1000">
                            <Avatar className="size-full border-4 border-background-dark">
                                <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                <AvatarFallback className="font-black text-3xl bg-secondary text-primary">{pro.firstName[0]}</AvatarFallback>
                            </Avatar>
                        </div>
                        {pro.isVerified && (
                            <div className="absolute bottom-1 right-1 bg-primary text-white rounded-full p-1.5 flex items-center justify-center border-4 border-background-dark shadow-lg">
                                <ShieldCheck size={16} strokeWidth={3} />
                            </div>
                        )}
                    </div>
                    <div className="text-center mt-6 space-y-2">
                        <h2 className="text-3xl font-black uppercase tracking-tighter">{pro.firstName} {pro.lastName}</h2>
                        <div className="flex items-center justify-center gap-2">
                            <div className="flex items-center gap-1 text-primary">
                                <Star size={14} className="fill-current" />
                                <span className="font-black text-sm">{pro.rating?.toFixed(1) || '5.0'}</span>
                            </div>
                            <span className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">({pro.jobsCompleted || 0} Missions)</span>
                        </div>
                    </div>
                </section>

                {/* Expertise Manifest */}
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                    <Badge className="px-6 py-2 rounded-full bg-primary text-white text-[10px] font-black uppercase tracking-widest whitespace-nowrap border-none">
                        {pro.specialty}
                    </Badge>
                    {['Technical', 'Horizon Pro', 'Certified'].map(tag => (
                        <Badge key={tag} variant="outline" className="px-6 py-2 rounded-full bg-primary/5 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest whitespace-nowrap">
                            {tag}
                        </Badge>
                    ))}
                </div>

                {/* Bio Section */}
                <section>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-4 ml-1">Professional Bio</h3>
                    <div className="bg-white/5 backdrop-blur-xl border border-white/10 p-6 rounded-[2rem] shadow-inner">
                        <p className="text-slate-400 leading-relaxed text-sm font-medium italic">
                            "Expert technician specializing in {pro.specialty} with a track record of high-precision mission fulfillment. Part of the EataLyft FixHub elite squad since 2023. Dedicated to operational excellence."
                        </p>
                    </div>
                </section>

                {/* Certifications Grid */}
                <section>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-4 ml-1">Manifest Nodes</h3>
                    <div className="grid grid-cols-3 gap-4">
                        {[
                            { icon: Award, label: 'Master Class' },
                            { icon: Shield, label: 'Safety Core' },
                            { icon: Leaf, label: 'Efficiency' }
                        ].map((node, i) => (
                            <div key={i} className="bg-white/5 backdrop-blur-md border border-white/10 p-4 rounded-[1.5rem] flex flex-col items-center text-center gap-3 group hover:border-primary/30 transition-all">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:scale-110 transition-transform">
                                    <node.icon size={20} />
                                </div>
                                <span className="text-[8px] font-black uppercase tracking-widest leading-tight">{node.label}</span>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Service Rates Ledger */}
                <section>
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-4 ml-1">Settlement Schema</h3>
                    <div className="space-y-3">
                        {[
                            { label: 'Standard Mission', rate: pro.ratePerHour, unit: '/HR' },
                            { label: 'High Priority', rate: pro.ratePerHour * 1.5, unit: '/HR' },
                            { label: 'Emergency Node', rate: pro.ratePerHour * 2.5, unit: '/FIX' }
                        ].map((rate, i) => (
                            <div key={i} className="flex justify-between items-center p-5 rounded-[1.5rem] bg-white/5 border border-white/10 hover:bg-white/10 transition-colors">
                                <span className="text-xs font-black uppercase tracking-tighter">{rate.label}</span>
                                <div className="flex items-baseline gap-1">
                                    <span className="text-primary font-black text-xl tracking-tighter">₣{Math.round(rate.rate).toLocaleString()}</span>
                                    <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest">{rate.unit}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Work Gallery Node */}
                <section>
                    <div className="flex justify-between items-center mb-4 px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Mission Archive</h3>
                        <Link href="#" className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1 group">
                            Full Gallery <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        {[1, 2, 3, 4].map(i => (
                            <div key={i} className={cn(
                                "aspect-square rounded-[2rem] overflow-hidden border-2 border-white/5 relative group cursor-pointer",
                                i === 4 && "opacity-50"
                            )}>
                                <Image 
                                    src={`https://picsum.photos/seed/fix${i}/400/400`} 
                                    alt="Gallery" 
                                    fill 
                                    className="object-cover transition-transform duration-1000 group-hover:scale-110" 
                                />
                                {i === 4 && (
                                    <div className="absolute inset-0 flex items-center justify-center font-black text-xl text-white z-10">+12</div>
                                )}
                                <div className="absolute inset-0 bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Availability Protocol */}
                <section className="bg-white/5 backdrop-blur-xl border border-white/10 p-8 rounded-[2.5rem] flex items-center gap-6 shadow-2xl relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-green-500 to-transparent opacity-20"></div>
                    <div className="relative shrink-0">
                        <div className={cn("size-3 rounded-full animate-pulse", pro.isOnline ? "bg-green-500 shadow-[0_0_12px_rgba(34,197,94,0.8)]" : "bg-slate-500")}></div>
                    </div>
                    <div className="flex-1">
                        <p className="text-[9px] font-black text-slate-500 uppercase tracking-[0.3em] mb-1">Grid Connectivity</p>
                        <p className={cn("text-lg font-black uppercase tracking-tighter", pro.isOnline ? "text-green-500" : "text-slate-400")}>
                            {pro.isOnline ? 'Broadcasting Now' : 'Passive Mode'}
                        </p>
                    </div>
                    <Button 
                        onClick={handleStatusToggle}
                        variant="secondary" 
                        className={cn(
                            "h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[9px] border transition-all",
                            pro.isOnline ? "bg-white/5 border-white/10 text-white" : "bg-primary text-white border-none shadow-lg shadow-primary/20"
                        )}
                    >
                        {pro.isOnline ? 'Go Offline' : 'Activate Hub'}
                    </Button>
                </section>
            </main>

            <HandymanNav />
        </div>
    );
}
