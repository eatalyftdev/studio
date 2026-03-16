'use client';

/**
 * @fileOverview LyftCare Professional Portfolio Terminal.
 * High-fidelity identity node for Nannies & Cleaners to showcase expertise to users.
 * 
 * - Cinematic Hero Architecture.
 * - Real-time Stats & Reviews Sync.
 * - Professional Narrative & Skill Manifest.
 * - iOS-inspired Sticky Command Bar with Chat & Booking.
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
    Heart,
    Sparkles,
    Quote,
    Activity,
    Baby,
    Brush,
    CheckCircle2
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

type CareProvider = {
    id: string;
    firstName: string;
    lastName: string;
    serviceType: 'nanny' | 'cleaning' | 'both';
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl?: string;
    portfolioImages?: string[];
    isVerified: boolean;
    bio?: string;
    address?: string;
    experience?: number;
    languages?: string[];
    certifications?: string[];
    availability?: string;
};

type Review = {
    id: string;
    userName: string;
    rating: number;
    comment: string;
    userAvatar?: string;
    createdAt?: any;
};

const serviceLabels: Record<string, { label: string; icon: any; color: string; description: string }> = {
    nanny: { 
        label: 'Certified Nanny', 
        icon: Baby, 
        color: 'bg-pink-500',
        description: 'Professional childcare & early development specialist'
    },
    cleaning: { 
        label: 'Cleaning Expert', 
        icon: Brush, 
        color: 'bg-blue-500',
        description: 'Premium home & office cleaning professional'
    },
    both: { 
        label: 'Nanny & Cleaner', 
        icon: Sparkles, 
        color: 'bg-violet-500',
        description: 'Full-service caregiver & home management expert'
    },
};

export default function CareProviderPortfolioPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const proId = params.proId as string;

    const proRef = useMemoFirebase(() => {
        if (!firestore || !proId) return null;
        return doc(firestore, 'nannies', proId);
    }, [firestore, proId]);

    const { data: pro, isLoading: isProLoading } = useDoc<CareProvider>(proRef);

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
        if (!user || !pro || !firestore) {
            router.push('/login');
            return;
        }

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

            const serviceInfo = serviceLabels[pro.serviceType || 'nanny'];

            const newChat = await addDoc(chatCol, {
                participants: [user.uid, pro.id],
                participantsData: {
                    [user.uid]: { 
                        name: user.displayName || 'User', 
                        avatarUrl: user.photoURL || '', 
                        role: 'user' 
                    },
                    [pro.id]: { 
                        name: `${pro.firstName} ${pro.lastName}`, 
                        avatarUrl: pro.profileImageUrl || '', 
                        role: pro.serviceType === 'cleaning' ? 'cleaner' : 'nanny'
                    }
                },
                category: serviceInfo.label,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                lastMessage: null
            });
            router.push(`/chat/${newChat.id}`);
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Connection Failure", description: error.message });
        }
    };

    const handleBook = () => {
        router.push(`/nanny?proId=${proId}`);
    };

    if (isProLoading || isReviewsLoading) return <LoadingSpinner />;
    if (!pro) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Offline</div>;

    const displayReviews = reviews?.filter(r => r.id !== '_init') || [];
    const serviceInfo = serviceLabels[pro.serviceType || 'nanny'];
    const ServiceIcon = serviceInfo.icon;

    return (
        <div className="min-h-screen bg-background text-foreground font-display selection:bg-primary selection:text-white pb-40">
            {/* Floating Header */}
            <header className="fixed top-0 left-0 right-0 z-50 p-6 pt-12 flex items-center justify-between pointer-events-none">
                <Button 
                    variant="ghost" 
                    size="icon" 
                    className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white pointer-events-auto shadow-xl active:scale-90 transition-all" 
                    onClick={() => router.back()}
                >
                    <ArrowLeft size={20} />
                </Button>
                <Button 
                    variant="ghost" 
                    size="icon" 
                    className="rounded-2xl size-11 bg-black/20 backdrop-blur-md border border-white/10 text-white pointer-events-auto shadow-xl active:scale-90 transition-all"
                >
                    <Share size={18} />
                </Button>
            </header>

            <main className="w-full max-w-md mx-auto bg-background min-h-screen shadow-2xl relative">
                {/* Hero Section */}
                <section className="relative h-[480px] w-full overflow-hidden">
                    <Image 
                        src={pro.profileImageUrl || `https://picsum.photos/seed/${proId}/800/1200`}
                        alt={`${pro.firstName} ${pro.lastName}`}
                        fill 
                        className="object-cover transition-transform duration-[3000ms] scale-110 hover:scale-100"
                        priority
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent"></div>
                    
                    <div className="absolute bottom-10 left-8 right-8 space-y-4">
                        <div className="flex items-center gap-3 flex-wrap">
                            {pro.isVerified && (
                                <Badge className={cn("text-white border-none font-black text-[9px] uppercase tracking-[0.2em] px-3 py-1 shadow-lg", serviceInfo.color)}>
                                    <ShieldCheck size={12} className="mr-1.5" /> Verified Pro
                                </Badge>
                            )}
                            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/10">
                                <div className="size-1.5 rounded-full bg-green-500 animate-pulse"></div>
                                <span className="text-[9px] font-black text-white uppercase tracking-widest">Available</span>
                            </div>
                            <Badge className="bg-white/20 backdrop-blur-md text-white border-none font-black text-[9px] uppercase tracking-widest px-3 py-1">
                                <ServiceIcon size={10} className="mr-1.5" /> {serviceInfo.label}
                            </Badge>
                        </div>
                        <div className="space-y-1">
                            <h1 className="text-5xl font-black uppercase tracking-tighter text-white leading-none drop-shadow-2xl">
                                {pro.firstName} <br/> {pro.lastName}
                            </h1>
                            <p className="text-white/70 text-base font-bold uppercase tracking-widest opacity-80">{serviceInfo.description}</p>
                        </div>
                    </div>
                </section>

                <div className="px-8 space-y-12 mt-10">
                    {/* Stats Grid */}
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
                            <span className="text-xl font-black tracking-tighter text-primary mb-1">₣{(pro.ratePerHour || 0).toLocaleString()}</span>
                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Per Hour</span>
                        </div>
                    </section>

                    {/* Service Specialties */}
                    <section className="space-y-4">
                        <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Service Capabilities</h2>
                        <div className="grid grid-cols-2 gap-3">
                            {pro.serviceType === 'nanny' || pro.serviceType === 'both' ? (
                                <>
                                    {['Infant Care', 'Child Development', 'Homework Support', 'Meal Preparation'].map(skill => (
                                        <div key={skill} className="flex items-center gap-3 p-4 rounded-2xl bg-secondary/30 border border-border/50">
                                            <CheckCircle2 size={14} className="text-primary shrink-0" />
                                            <span className="text-[10px] font-black uppercase tracking-tighter">{skill}</span>
                                        </div>
                                    ))}
                                </>
                            ) : null}
                            {pro.serviceType === 'cleaning' || pro.serviceType === 'both' ? (
                                <>
                                    {['Deep Cleaning', 'Laundry & Ironing', 'Kitchen Sanitizing', 'Eco Products'].map(skill => (
                                        <div key={skill} className="flex items-center gap-3 p-4 rounded-2xl bg-secondary/30 border border-border/50">
                                            <CheckCircle2 size={14} className="text-primary shrink-0" />
                                            <span className="text-[10px] font-black uppercase tracking-tighter">{skill}</span>
                                        </div>
                                    ))}
                                </>
                            ) : null}
                        </div>
                    </section>

                    {/* Professional Narrative */}
                    <section className="space-y-4">
                        <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Professional Narrative</h2>
                        <div className="relative group">
                            <Quote className="absolute -left-4 -top-2 size-10 text-primary opacity-5" />
                            <p className="text-muted-foreground text-sm leading-relaxed font-medium italic pl-4 border-l-2 border-primary/20">
                                "{pro.bio || `A dedicated ${serviceInfo.label.toLowerCase()} with a passion for creating safe, nurturing, and spotless environments. Committed to excellence in every home I serve through the EataLyft platform.`}"
                            </p>
                        </div>
                    </section>

                    {/* Additional Details */}
                    <section className="space-y-4">
                        <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary ml-1">Profile Details</h2>
                        <div className="bg-secondary/30 rounded-[2rem] border border-border/50 divide-y divide-border/10 overflow-hidden">
                            {[
                                { label: 'Location', value: pro.address || 'Cameroon', icon: MapPin },
                                { label: 'Experience', value: pro.experience ? `${pro.experience} years` : 'Professional', icon: Clock },
                                { label: 'Availability', value: pro.availability || 'Monday – Saturday', icon: Activity },
                            ].map(({ label, value, icon: Icon }) => (
                                <div key={label} className="flex items-center justify-between px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <Icon size={14} className="text-primary opacity-60" />
                                        <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">{label}</span>
                                    </div>
                                    <span className="text-[10px] font-bold text-foreground text-right max-w-[180px]">{value}</span>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Client Reviews */}
                    <section className="space-y-6 pb-10">
                        <div className="flex justify-between items-end px-1">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary leading-none">Client Verdicts</h2>
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Verified Reviews</span>
                        </div>
                        <div className="flex overflow-x-auto gap-5 hide-scrollbar -mx-8 px-8 snap-x pb-4">
                            {displayReviews.length > 0 ? displayReviews.map(review => (
                                <div key={review.id} className="min-w-[300px] bg-secondary/30 p-8 rounded-[2.5rem] border border-border/50 shadow-sm snap-center relative overflow-hidden group hover:border-primary/20 transition-all">
                                    <div className="flex items-center gap-4 mb-6 relative z-10">
                                        <Avatar className="size-12 border-2 border-primary/10 rounded-2xl shadow-lg">
                                            <AvatarImage src={review.userAvatar} className="object-cover" />
                                            <AvatarFallback className="font-black bg-background text-primary uppercase text-xs">{review.userName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate">{review.userName}</p>
                                            <div className="flex gap-0.5 mt-1">
                                                {Array.from({length: 5}).map((_, i) => (
                                                    <Star key={i} size={10} className={cn("transition-all", i < review.rating ? "text-amber-500 fill-amber-500" : "text-border opacity-30")} />
                                                ))}
                                            </div>
                                        </div>
                                        {review.createdAt && (
                                            <span className="ml-auto text-[8px] font-bold text-muted-foreground uppercase opacity-40 shrink-0">
                                                {formatDistanceToNow(
                                                    review.createdAt.toDate ? review.createdAt.toDate() : new Date(review.createdAt.seconds * 1000),
                                                    { addSuffix: true }
                                                )}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-sm text-muted-foreground italic font-medium leading-relaxed">"{review.comment}"</p>
                                </div>
                            )) : (
                                <div className="w-full py-16 text-center opacity-20 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center justify-center gap-4">
                                    <Heart size={32} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">No Reviews Yet</p>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            </main>

            {/* Sticky Command Bar */}
            <footer className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-50">
                <div className="bg-background/80 backdrop-blur-2xl border-t border-border/50 px-8 pt-6 pb-10 flex items-center justify-between gap-4 shadow-2xl">
                    <Button 
                        variant="outline" 
                        onClick={handleStartChat}
                        className="flex-1 h-16 rounded-[1.5rem] border-primary text-primary font-black uppercase tracking-widest text-[10px] hover:bg-primary/5 transition-all shadow-sm gap-2"
                    >
                        <MessageSquare size={18} />
                        Chat First
                    </Button>
                    <Button 
                        onClick={handleBook}
                        className="flex-[1.5] h-16 bg-primary hover:bg-red-600 text-white font-black rounded-[1.5rem] shadow-2xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group overflow-hidden relative"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <span className="text-[11px] uppercase tracking-[0.2em] relative z-10">Book Now</span>
                        <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                            <ArrowRight size={18} />
                        </div>
                    </Button>
                </div>
            </footer>
        </div>
    );
}
