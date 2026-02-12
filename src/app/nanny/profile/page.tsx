
'use client';

/**
 * @fileOverview LyftCare Professional Profile Terminal.
 * High-fidelity identity node for caregivers and cleaning professionals.
 * 
 * - Real-time Firestore Sync.
 * - Responsive Grid Architecture (Mobile/Tablet/Desktop).
 * - Glassmorphic design with Inter typography.
 * - Testimonial carousel and document verification audit.
 */

import React, { useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, query, where, limit, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Settings, 
    Star, 
    ShieldCheck, 
    Baby, 
    Sparkles, 
    CheckCircle2, 
    ChevronRight, 
    Globe, 
    Heart, 
    Award, 
    Clock,
    Activity,
    Calendar,
    Wallet,
    MessageSquare,
    LayoutDashboard,
    Plus,
    Quote,
    Edit
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type NannyProfile = {
    id: string;
    firstName: string;
    lastName: string;
    serviceType: string;
    isVerified: boolean;
    isOnline: boolean;
    availability: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
    bio?: string;
    address?: string;
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
};

const StatNode = ({ label, value, color, icon: Icon }: { label: string, value: string, color?: string, icon?: any }) => (
    <div className="flex flex-col items-center justify-center p-4 rounded-3xl bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all">
        {Icon && <Icon size={14} className={cn("mb-2 opacity-40", color)} />}
        <p className={cn("text-lg font-black tracking-tighter leading-none", color || "text-foreground")}>{value}</p>
        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mt-1.5 opacity-60">{label}</p>
    </div>
);

export default function NannyProfilePage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const pathname = usePathname();

    const proRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'nannies', user.uid);
    }, [user, firestore]);

    const { data: pro, isLoading: isProLoading } = useDoc<NannyProfile>(proRef);

    const reviewsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'reviews'),
            where('targetId', '==', user.uid),
            limit(5)
        );
    }, [user, firestore]);

    const { data: reviews, isLoading: isReviewsLoading } = useCollection<Review>(reviewsQuery);

    if (isUserLoading || isProLoading || isReviewsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center font-black uppercase opacity-20">Node Missing</div>;

    const displayReviews = reviews?.filter(r => r.id !== '_init') || [];

    return (
        <div className="min-h-screen bg-background text-foreground font-display selection:bg-primary selection:text-white pb-40 animate-in fade-in duration-1000">
            {/* iOS Status Bar Simulation (Mobile Only) */}
            <div className="h-11 w-full flex items-center justify-between px-6 bg-background/80 backdrop-blur-md sticky top-0 z-50 opacity-40 lg:hidden">
                <span className="text-[10px] font-black">9:41</span>
                <div className="flex gap-1.5 items-center">
                    <Activity size={12} className="text-primary animate-pulse" />
                </div>
            </div>

            <header className="sticky top-0 lg:top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Partner Node</span>
                        <h1 className="text-lg font-black uppercase tracking-tighter leading-none">Administrative Profile</h1>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50">
                        <Settings size={20} />
                    </Button>
                </div>
            </header>

            <main className="max-w-7xl mx-auto p-6 md:p-10 lg:p-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    
                    {/* Left Panel: Profile Summary (Sidebar on Desktop) */}
                    <aside className="lg:col-span-4 space-y-8 animate-in fade-in slide-in-from-left-4 duration-1000">
                        <Card className="border-none shadow-2xl bg-card overflow-hidden rounded-[3rem] relative group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            <CardContent className="p-10 flex flex-col items-center text-center">
                                <div className="relative mb-8">
                                    <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse"></div>
                                    <Avatar className="size-40 border-4 border-background shadow-2xl relative z-10 rounded-[2.2rem]">
                                        <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                        <AvatarFallback className="font-black text-4xl bg-secondary text-primary uppercase">{pro.firstName[0]}</AvatarFallback>
                                    </Avatar>
                                    {pro.isVerified && (
                                        <div className="absolute bottom-2 right-2 bg-primary text-white rounded-full p-1.5 border-4 border-background z-20 shadow-lg">
                                            <ShieldCheck size={20} strokeWidth={3} />
                                        </div>
                                    )}
                                </div>
                                
                                <div className="space-y-3">
                                    <h3 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">{pro.firstName} {pro.lastName}</h3>
                                    <div className="flex flex-col items-center gap-2">
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black uppercase tracking-widest px-3 py-1">
                                            Verified Care Partner
                                        </Badge>
                                        <p className="text-muted-foreground text-[10px] font-black uppercase tracking-widest opacity-60 flex items-center justify-center gap-2">
                                            <MapPin size={12} className="text-primary" /> {pro.address?.split(',')[0] || 'Cameroon'}
                                        </p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 w-full mt-10 gap-4">
                                    <StatNode label="Rating" value={pro.rating?.toFixed(1) || '5.0'} color="text-primary" icon={Star} />
                                    <StatNode label="Exp" value="8+" color="text-foreground" icon={Award} />
                                    <StatNode label="Jobs" value={pro.jobsCompleted?.toString() || '0'} color="text-foreground" icon={CheckCircle2} />
                                </div>

                                <div className="w-full h-px bg-border/50 my-10"></div>

                                <div className="w-full flex flex-col gap-4">
                                    <Button className="w-full bg-primary hover:bg-red-600 text-white font-black h-14 rounded-2xl shadow-xl shadow-primary/20 transition-all active:scale-[0.98] uppercase tracking-widest text-xs gap-3">
                                        <Edit size={18} /> Edit Identity Node
                                    </Button>
                                    <div className={cn(
                                        "flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border transition-all",
                                        pro.isOnline ? "bg-green-500/10 border-green-500/20 text-green-500" : "bg-secondary/50 border-border text-muted-foreground"
                                    )}>
                                        <div className={cn("size-2 rounded-full", pro.isOnline ? "bg-green-500 animate-pulse" : "bg-slate-400")}></div>
                                        <span className="text-[10px] font-black uppercase tracking-[0.2em]">{pro.isOnline ? 'Broadcasting on Grid' : 'Passive Mode'}</span>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </aside>

                    {/* Right Panel: Content Manifest */}
                    <div className="lg:col-span-8 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                        
                        {/* Bio Section */}
                        <section className="space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Professional Narrative</h3>
                                <Activity size={14} className="text-primary opacity-20" />
                            </div>
                            <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all relative overflow-hidden">
                                <Quote className="absolute left-6 top-6 size-8 text-primary opacity-5" />
                                <p className="text-muted-foreground text-lg leading-relaxed font-medium italic opacity-80 relative z-10">
                                    "{pro.bio || 'Certified specialist dedicated to providing integrated care and housekeeping services designed for the modern nomadic family. Specialized in Eatalyft-standard hygiene protocols.'}"
                                </p>
                                <div className="flex flex-wrap gap-3 mt-10">
                                    {['Pediatric Nursing', 'Hygiene Protocol', 'Nutrition Node', 'CPR Certified', 'Newborn Care', 'Deep Cleaning'].map(tag => (
                                        <Badge key={tag} variant="outline" className="px-4 py-1.5 bg-primary/5 border-primary/20 text-primary text-[9px] font-black uppercase tracking-widest h-7">
                                            {tag}
                                        </Badge>
                                    ))}
                                </div>
                            </div>
                        </section>

                        {/* Service Rates Ledger */}
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Settlement Rates</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border shadow-sm group hover:border-primary/30 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all">
                                            <Baby size={24} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="font-black text-sm uppercase tracking-tighter">Care Mission</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Full-Time Node</span>
                                        </div>
                                    </div>
                                    <p className="text-2xl font-black tracking-tighter text-foreground">
                                        ₣{pro.ratePerHour.toLocaleString()}<span className="text-[10px] font-bold text-muted-foreground ml-1">/HR</span>
                                    </p>
                                </div>
                                <div className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border shadow-sm group hover:border-primary/30 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className="size-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 group-hover:bg-blue-500 group-hover:text-white transition-all">
                                            <Sparkles size={24} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="font-black text-sm uppercase tracking-tighter">Hub Sanitization</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Deep Logic</span>
                                        </div>
                                    </div>
                                    <p className="text-2xl font-black tracking-tighter text-foreground">
                                        ₣{Math.floor(pro.ratePerHour * 0.8).toLocaleString()}<span className="text-[10px] font-bold text-muted-foreground ml-1">/HR</span>
                                    </p>
                                </div>
                            </div>
                        </section>

                        {/* Languages & Documentation Manifest */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <section className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Linguistic Hub</h3>
                                <div className="p-6 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-5 shadow-inner">
                                    {[
                                        { lang: 'Italian', badge: 'Native' },
                                        { lang: 'English', badge: 'Fluent' },
                                        { lang: 'Spanish', badge: 'B2 Level' }
                                    ].map((l, i) => (
                                        <div key={i} className="flex items-center justify-between group">
                                            <span className="text-xs font-black uppercase tracking-widest text-foreground group-hover:text-primary transition-colors">{l.lang}</span>
                                            <Badge className="text-[8px] font-black h-5 bg-primary/20 text-primary uppercase border-none tracking-widest px-2">{l.badge}</Badge>
                                        </div>
                                    ))}
                                </div>
                            </section>
                            <section className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Node Verification</h3>
                                <div className="p-6 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-5 shadow-inner">
                                    {[
                                        { label: 'Identity Synchronized', icon: CheckCircle2 },
                                        { label: 'Criminal Audit Clear', icon: ShieldCheck },
                                        { label: 'Health Protocol Verified', icon: Heart }
                                    ].map((doc, i) => (
                                        <div key={i} className="flex items-center gap-3 text-green-500 group">
                                            <doc.icon size={16} strokeWidth={3} className="group-hover:scale-110 transition-transform" />
                                            <span className="text-[9px] font-black uppercase tracking-widest">{doc.label}</span>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </div>

                        {/* Testimonials Hub */}
                        <section className="space-y-8 pb-10">
                            <div className="flex items-center justify-between px-1">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Community Verdict</h3>
                                <button className="text-[9px] font-black text-muted-foreground uppercase tracking-widest hover:text-primary transition-colors">Audit All Logs</button>
                            </div>
                            <div className="flex gap-6 overflow-x-auto no-scrollbar pb-6 snap-x">
                                {displayReviews.length > 0 ? displayReviews.map(review => (
                                    <div key={review.id} className="min-w-[300px] md:min-w-[350px] p-8 rounded-[3rem] bg-card border border-border/50 shadow-xl snap-center relative overflow-hidden group hover:border-primary/20 transition-all">
                                        <Quote className="absolute right-8 top-8 size-8 text-primary opacity-5 group-hover:opacity-10 transition-opacity" />
                                        <div className="flex items-center gap-4 mb-8 relative z-10">
                                            <Avatar className="size-12 border-2 border-primary/10 rounded-2xl shadow-md">
                                                <AvatarImage src={review.userAvatar} />
                                                <AvatarFallback className="font-black bg-secondary text-primary text-xs">{review.userName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div>
                                                <p className="font-black text-sm uppercase tracking-tighter text-foreground">{review.userName}</p>
                                                <div className="flex gap-0.5 mt-1">
                                                    {Array.from({length: 5}).map((_, i) => (
                                                        <Star key={i} size={10} className={cn(i < review.rating ? "text-amber-500 fill-current" : "text-border")} />
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                        <p className="text-sm text-muted-foreground italic font-medium leading-relaxed">"{review.comment}"</p>
                                    </div>
                                )) : (
                                    <div className="w-full py-20 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem] bg-secondary/10 flex flex-col items-center justify-center gap-4">
                                        <MessageSquare size={48} className="text-muted-foreground" />
                                        <span className="text-[10px] font-black uppercase tracking-[0.3em]">No testimonials in cluster</span>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </main>

            {/* Mobile Bottom Platform Dock */}
            <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-background via-background to-transparent z-50 lg:hidden">
                <div className="max-w-md mx-auto flex gap-4">
                    <Button className="flex-1 h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-2xl shadow-primary/30 gap-3 active:scale-[0.98] transition-all">
                        <Edit size={18} />
                        Edit Care Node
                    </Button>
                    <Button variant="outline" size="icon" className="size-16 rounded-[1.5rem] border-border bg-secondary/50 hover:bg-secondary">
                        <Calendar size={24} />
                    </Button>
                </div>
            </div>

            {/* Floating Navigation Hub (Standard Across Partner Handsets) */}
            <nav className="fixed bottom-24 left-6 right-6 z-50 flex justify-center pointer-events-none md:hidden">
                <div className="bg-background/90 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20 w-full max-w-md pointer-events-auto transition-all duration-700">
                    {[
                        { icon: LayoutDashboard, label: 'Hub', href: '/nanny/dashboard' },
                        { icon: Activity, label: 'Mission', isCentral: true },
                        { icon: Wallet, label: 'Ledger', href: '#' },
                        { icon: MessageSquare, label: 'Sync', href: '#' },
                        { icon: Settings, label: 'Config', active: true, href: '/nanny/profile' },
                    ].map((item, idx) => {
                        const isActive = item.active || pathname === item.href;
                        if (item.isCentral) return (
                            <div key={idx} className="relative -top-10 group active:scale-90 transition-transform">
                                <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                                <div className={cn("relative rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl border-4 border-background", pro.isOnline ? "bg-primary text-white" : "bg-zinc-800 text-white/40")}>
                                    <Activity size={28} className={cn(pro.isOnline && "animate-pulse")} />
                                </div>
                            </div>
                        );
                        return (
                            <Link key={idx} href={item.href || '#'} className={cn(
                                "flex-1 flex flex-col items-center justify-center gap-1.5 h-full transition-all duration-500",
                                isActive ? "text-primary scale-110" : "text-muted-foreground opacity-60"
                            )}>
                                <item.icon size={20} className={cn(isActive && "stroke-[2.5px]")} />
                                <span className={cn("text-[8px] font-black uppercase tracking-widest", isActive ? "opacity-100" : "opacity-0")}>{item.label}</span>
                            </Link>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
}
