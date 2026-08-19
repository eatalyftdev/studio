'use client';

/**
 * @fileOverview FixHub Professional Portfolio Terminal.
 * High-fidelity identity node for technicians to showcase expertise to users.
 * 
 * - Cinematic Hero Architecture.
 * - Real-time Stats & Reviews Sync.
 * - Professional Narrative & Skill Manifest.
 * - iOS-inspired Sticky Command Bar.
 */

import React, { useMemo, useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDoc, useFirestore, useMemoFirebase, useCollection, useUser } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Share, 
    Star, 
    ShieldCheck, 
    MessageSquare, 
    ArrowRight,
    MapPin,
    Clock,
    Wrench,
    Zap,
    Quote,
    Activity,
    Cpu,
    Briefcase
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

type Handyman = {
    id: string;
    firstName: string;
    lastName: string;
    specialty: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
    portfolioImages?: string[];
    isVerified: boolean;
    bio?: string;
    address?: string;
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
    createdAt?: any;
};

export default function ProfessionalPortfolioPage() {
    const params = useParams();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const proId = params.proId as string;

    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const proRef = useMemoFirebase(() => {
        if (!firestore || !proId) return null;
        return doc(firestore, 'handymen', proId);
    }, [firestore, proId]);

    const { data: pro, isLoading: isProLoading } = useDoc<Handyman>(proRef);

    const reviewsQuery = useMemoFirebase(() => {
        if (!firestore || !proId) return null;
        return query(
            collection(firestore, 'reviews'),
            where('targetId', '==', proId),
            orderBy('createdAt', 'desc'),
            limit(5)
        );
    }, [firestore, proId]);

    const { data: reviews, isLoading: isReviewsLoading } = useCollection<Review>(reviewsQuery);

    const handleStartChat = async () => {
        if (isUserLoading) return;
        if (!user) {
            router.push('/login?redirect=' + encodeURIComponent(window.location.pathname));
            return;
        }
        if (!pro || !firestore) return;

        try {
            const chatCol = collection(firestore, 'chats');
            const q = query(chatCol, where('participants', 'array-contains', user.uid));
            const snap = await getDocs(q);
            
            const existingChat = snap.docs.find(d => {
                const participants = d.data().participants as string[];
                return participants.includes(pro.id);
            });

            if (existingChat) {
                router.push(`/chat/${existingChat.id}`);
                return;
            }

            const newChat = await addDoc(chatCol, {
                participants: [user.uid, pro.id],
                participantsData: {
                    [user.uid]: { name: user.displayName || 'User', avatarUrl: user.photoURL || '', role: 'user' },
                    [pro.id]: { name: `${pro.firstName} ${pro.lastName}`, avatarUrl: pro.profileImageUrl || '', role: 'handyman' }
                },
                category: pro.specialty,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                lastMessage: null
            });
            router.push(`/chat/${newChat.id}`);
        } catch (error) {
            toast({ variant: 'destructive', title: "Connection Failure", description: (error as Error).message });
        }
    };

    if (isProLoading || isReviewsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Offline</div>;

    const displayReviews = reviews?.filter(r => r.id !== '_init') || [];

    return (
        <div className={cn("min-h-screen text-foreground font-display selection:bg-primary selection:text-white pb-40", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="fixed top-0 left-0 right-0 z-50 p-6 pt-12 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white pointer-events-auto shadow-xl active:scale-90 transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white pointer-events-auto shadow-xl active:scale-90 transition-all">
                    <Share size={18} />
                </Button>
            </header>

            <main className={cn("w-full max-w-md mx-auto min-h-screen shadow-2xl relative", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                <section className="relative h-[450px] w-full overflow-hidden">
                    <Image 
                        src={pro.profileImageUrl || '/images/services/handyman-repair.jpg'}
                        alt={pro.firstName} 
                        fill 
                        className="object-cover transition-transform [transition-duration:3000ms] scale-110 hover:scale-100"
                        sizes="(max-width: 768px) 100vw, 448px"
                        unoptimized={Boolean(pro.profileImageUrl)}
                        priority
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent"></div>
                    
                    <div className="absolute bottom-10 left-8 right-8 space-y-4">
                        <div className="flex items-center gap-3">
                            <Badge className="bg-primary text-white border-none font-black text-[9px] uppercase tracking-[0.2em] px-3 py-1 shadow-[0_0_15px_rgba(242,13,13,0.4)]">
                                <ShieldCheck size={12} className="mr-1.5" /> Verified Pro
                            </Badge>
                            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10">
                                <div className="size-1.5 rounded-full bg-green-500 animate-pulse"></div>
                                <span className="text-[9px] font-black text-white uppercase tracking-widest">Available Today</span>
                            </div>
                        </div>
                        <div className="space-y-1">
                            <h1 className="text-5xl font-black uppercase tracking-tighter text-white leading-none drop-shadow-2xl">
                                {pro.firstName} <br/> {pro.lastName}
                            </h1>
                            <p className="text-white/70 text-lg font-bold uppercase tracking-widest opacity-80">{pro.specialty}</p>
                        </div>
                    </div>
                </section>

                <div className="px-8 space-y-12 mt-10">
                    <section className="grid grid-cols-3 gap-4">
                        <div className="bg-primary/5 border border-primary/10 p-5 rounded-[1.5rem] text-center flex flex-col items-center justify-center group hover:bg-primary/10 transition-all duration-500">
                            <div className="flex items-center gap-1 text-primary mb-1">
                                <span className="text-2xl font-black tracking-tighter">{pro.rating?.toFixed(1) || '5.0'}</span>
                                <Star size={14} className="fill-current" />
                            </div>
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Rating</span>
                        </div>
                        <div className="bg-primary/5 border border-primary/10 p-5 rounded-[1.5rem] text-center flex flex-col items-center justify-center group hover:bg-primary/10 transition-all duration-500">
                            <span className="text-2xl font-black tracking-tighter text-primary mb-1">{pro.jobsCompleted || 0}</span>
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Tasks</span>
                        </div>
                        <div className="bg-primary/5 border border-primary/10 p-5 rounded-[1.5rem] text-center flex flex-col items-center justify-center group hover:bg-primary/10 transition-all duration-500">
                            <span className="text-2xl font-black tracking-tighter text-primary mb-1">₣{pro.ratePerHour.toLocaleString()}</span>
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Per Hour</span>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Professional Narrative</h2>
                        <div className="relative group">
                            <Quote className="absolute -left-4 -top-2 size-10 text-primary opacity-5" />
                            <p className="text-muted-foreground text-sm leading-relaxed font-medium italic pl-4 border-l-2 border-primary/20">
                                "{pro.bio || `Specializing in high-fidelity technical solutions. I bring precision and platform-verified expertise to every Eatalyft service call.`}"
                            </p>
                        </div>
                    </section>

                    <section className="space-y-6 pb-10">
                        <div className="flex justify-between items-end px-1">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Client Verdicts</h2>
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Recent History</span>
                        </div>
                        <div className="flex overflow-x-auto gap-5 hide-scrollbar -mx-8 px-8 snap-x pb-4">
                            {displayReviews.length > 0 ? displayReviews.map(review => (
                                <div key={review.id} className="min-w-[300px] bg-secondary/30 p-8 rounded-[2.5rem] border border-border/50 shadow-sm snap-center relative overflow-hidden group hover:border-primary/20 transition-all">
                                    <div className="flex items-center gap-4 mb-6 relative z-10">
                                        <Avatar className="size-12 border-2 border-primary/10 rounded-2xl shadow-lg">
                                            <AvatarImage src={review.userAvatar} className="object-cover" />
                                            <AvatarFallback className={cn("font-black text-primary uppercase text-xs", isDark ? "bg-[#1a1a1a]" : "bg-white")}>{review.userName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate">{review.userName}</p>
                                            <div className="flex gap-0.5 mt-1">
                                                {Array.from({length: 5}).map((_, i) => (
                                                    <Star key={i} size={10} className={cn("transition-all", i < review.rating ? "text-amber-500 fill-amber-500" : "text-border opacity-30")} />
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <p className="text-sm text-muted-foreground italic font-medium leading-relaxed">"{review.comment}"</p>
                                </div>
                            )) : (
                                <div className="w-full py-16 text-center opacity-20 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center justify-center gap-4">
                                    <Activity size={32} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">No Verdicts in Node</p>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            </main>

            <footer className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-50">
                <div className="bg-background/80 backdrop-blur-2xl border-t border-border/50 px-8 pt-6 pb-10 flex items-center justify-between gap-4 shadow-2xl">
                    <Button 
                        variant="outline" 
                        onClick={handleStartChat}
                        className="flex-1 h-16 rounded-[1.5rem] border-primary text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary/5 transition-all shadow-sm gap-2"
                    >
                        <MessageSquare size={18} />
                        Message
                    </Button>
                    <Button 
                        onClick={() => router.push(`/handyman?proId=${pro.id}`)}
                        className="flex-[1.5] h-16 bg-primary hover:bg-red-600 text-white font-black rounded-[1.5rem] shadow-2xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group overflow-hidden relative"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <span className="text-[11px] uppercase tracking-[0.2em] relative z-10">Initialize Booking</span>
                        <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                            <ArrowRight size={18} />
                        </div>
                    </Button>
                </div>
            </footer>
        </div>
    );
}
