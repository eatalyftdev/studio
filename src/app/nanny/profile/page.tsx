'use client';

/**
 * @fileOverview LyftCare Professional Profile Terminal.
 * High-fidelity identity node for caregivers and cleaning professionals.
 * 
 * - Real-time Firestore Sync.
 * - Glassmorphic design with Inter typography.
 * - Testimonial carousel and document verification audit.
 */

import React, { useMemo } from 'react';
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
    Quote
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
            {/* iOS Status Bar Simulation */}
            <div className="h-11 w-full flex items-center justify-between px-6 bg-background/80 backdrop-blur-md sticky top-0 z-50 opacity-40">
                <span className="text-[10px] font-black">9:41</span>
                <div className="flex gap-1.5 items-center">
                    <Activity size={12} className="text-primary animate-pulse" />
                </div>
            </div>

            <header className="px-6 py-4 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <h1 className="text-sm font-black uppercase tracking-[0.3em]">Identity Node</h1>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50">
                    <Settings size={20} />
                </Button>
            </header>

            <main className="max-w-md mx-auto px-6 space-y-10 mt-6">
                {/* Profile Hero Section */}
                <section className="flex flex-col items-center">
                    <div className="relative">
                        <div className="size-36 rounded-full p-1 bg-gradient-to-tr from-primary to-transparent shadow-2xl">
                            <Avatar className="size-full border-4 border-background shadow-xl">
                                <AvatarImage src={pro.profileImageUrl} className="object-cover" />
                                <AvatarFallback className="font-black text-3xl bg-secondary text-primary uppercase">{pro.firstName[0]}</AvatarFallback>
                            </Avatar>
                        </div>
                        {pro.isVerified && (
                            <div className="absolute bottom-1.5 right-1.5 bg-primary text-white rounded-full p-1.5 flex items-center justify-center border-4 border-background shadow-lg">
                                <ShieldCheck size={18} strokeWidth={3} />
                            </div>
                        )}
                    </div>
                    <div className="text-center mt-6 space-y-2">
                        <h2 className="text-3xl font-black uppercase tracking-tighter">{pro.firstName} {pro.lastName}</h2>
                        <div className="flex items-center justify-center gap-2">
                            <span className="text-primary font-black text-[10px] uppercase tracking-widest">{pro.serviceType} Pro</span>
                            <span className="text-muted-foreground opacity-40">•</span>
                            <span className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest flex items-center gap-1">
                                <MapPin size={10} className="text-primary" /> {pro.address?.split(',')[0] || 'Cameroon'}
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 w-full mt-10 gap-4">
                        <StatNode label="Rating" value={pro.rating?.toFixed(1) || '5.0'} color="text-primary" icon={Star} />
                        <StatNode label="Years Exp" value="8+" color="text-foreground" icon={Award} />
                        <StatNode label="Missions" value={pro.jobsCompleted?.toString() || '0'} color="text-foreground" icon={CheckCircle2} />
                    </div>
                </section>

                {/* About Section */}
                <section className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Professional Bio</h3>
                    <div className="p-6 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/30 transition-all">
                        <p className="text-muted-foreground text-sm leading-relaxed font-medium italic opacity-80">
                            "{pro.bio || 'Certified specialist dedicated to providing integrated care and housekeeping services designed for the modern ecosystem. Specialized in high-standard hygiene protocols.'}"
                        </p>
                        <div className="flex flex-wrap gap-2 mt-6">
                            {['CPR Certified', 'Newborn Care', 'Deep Cleaning'].map(tag => (
                                <Badge key={tag} variant="outline" className="px-3 py-1 bg-primary/5 border-primary/20 text-primary text-[8px] font-black uppercase tracking-widest h-6">
                                    {tag}
                                </Badge>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Service Rates */}
                <section className="space-y-4">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Settlement Rates</h3>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between p-5 rounded-[1.5rem] bg-card border border-border shadow-sm group hover:border-primary/30 transition-all">
                            <div className="flex items-center gap-4">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all">
                                    <Baby size={20} />
                                </div>
                                <span className="font-black text-xs uppercase tracking-tighter">Full-Time Care</span>
                            </div>
                            <p className="text-xl font-black tracking-tighter text-foreground">
                                ₣{pro.ratePerHour.toLocaleString()}<span className="text-[10px] font-bold text-muted-foreground ml-1">/HR</span>
                            </p>
                        </div>
                        <div className="flex items-center justify-between p-5 rounded-[1.5rem] bg-card border border-border shadow-sm group hover:border-primary/30 transition-all">
                            <div className="flex items-center gap-4">
                                <div className="size-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 group-hover:bg-blue-500 group-hover:text-white transition-all">
                                    <Sparkles size={20} />
                                </div>
                                <span className="font-black text-xs uppercase tracking-tighter">Hub Sanitization</span>
                            </div>
                            <p className="text-xl font-black tracking-tighter text-foreground">
                                ₣{Math.floor(pro.ratePerHour * 0.8).toLocaleString()}<span className="text-[10px] font-bold text-muted-foreground ml-1">/HR</span>
                            </p>
                        </div>
                    </div>
                </section>

                {/* Languages & Documents */}
                <div className="grid grid-cols-2 gap-6">
                    <section className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Linguistics</h3>
                        <div className="p-5 rounded-[2rem] bg-secondary/30 border border-border/50 space-y-4 shadow-inner">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-widest">Italian</span>
                                <Badge className="text-[7px] h-4 bg-primary/20 text-primary uppercase border-none">Native</Badge>
                            </div>
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-widest">English</span>
                                <Badge className="text-[7px] h-4 bg-primary/20 text-primary uppercase border-none">Fluent</Badge>
                            </div>
                        </div>
                    </section>
                    <section className="space-y-4">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Verification</h3>
                        <div className="p-5 rounded-[2rem] bg-secondary/30 border border-border/50 space-y-4 shadow-inner">
                            <div className="flex items-center gap-2 text-green-500">
                                <CheckCircle2 size={12} strokeWidth={3} />
                                <span className="text-[8px] font-black uppercase tracking-widest">ID Synchronized</span>
                            </div>
                            <div className="flex items-center gap-2 text-green-500">
                                <CheckCircle2 size={12} strokeWidth={3} />
                                <span className="text-[8px] font-black uppercase tracking-widest">Criminal Audit</span>
                            </div>
                        </div>
                    </section>
                </div>

                {/* Testimonials */}
                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Community Verdict</h3>
                        <button className="text-[9px] font-black text-muted-foreground uppercase tracking-widest hover:text-primary transition-colors">See All</button>
                    </div>
                    <div className="flex gap-4 overflow-x-auto no-scrollbar pb-4 snap-x">
                        {displayReviews.length > 0 ? displayReviews.map(review => (
                            <div key={review.id} className="min-w-[280px] p-6 rounded-[2.5rem] bg-card border border-border/50 shadow-xl snap-center relative overflow-hidden group">
                                <Quote className="absolute right-6 top-6 size-6 text-primary opacity-5 group-hover:opacity-10 transition-opacity" />
                                <div className="flex items-center gap-4 mb-6 relative z-10">
                                    <Avatar className="size-10 border border-primary/10">
                                        <AvatarImage src={review.userAvatar} />
                                        <AvatarFallback className="font-black bg-secondary text-primary text-xs">{review.userName[0]}</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="font-black text-xs uppercase tracking-tighter">{review.userName}</p>
                                        <div className="flex gap-0.5 mt-1">
                                            {Array.from({length: 5}).map((_, i) => (
                                                <Star key={i} size={10} className={cn(i < review.rating ? "text-amber-500 fill-current" : "text-border")} />
                                            ))}
                                        </div>
                                    </div>
                                </div>
                                <p className="text-xs text-muted-foreground italic font-medium leading-relaxed line-clamp-2">"{review.comment}"</p>
                            </div>
                        )) : (
                            <div className="w-full py-12 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem]">
                                <span className="text-[10px] font-black uppercase tracking-[0.2em]">No testimonials logged</span>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            {/* Bottom Platform Actions */}
            <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-background via-background to-transparent z-50">
                <div className="max-w-md mx-auto flex gap-4">
                    <Button className="flex-1 h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-xs shadow-2xl shadow-primary/30 gap-3 active:scale-[0.98] transition-all">
                        <Edit size={18} />
                        Edit Professional Node
                    </Button>
                    <Button variant="outline" className="size-16 rounded-2xl border-border bg-secondary/50 hover:bg-secondary">
                        <Calendar size={24} />
                    </Button>
                </div>
            </div>

            {/* Mobile Navigation Hub */}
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

function Edit(props: any) {
    return <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>;
}
