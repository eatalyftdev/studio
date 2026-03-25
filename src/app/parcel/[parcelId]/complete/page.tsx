'use client';

/**
 * @fileOverview Horizon Premium Parcel Completion Node.
 * Synchronized with the Global Design System and Theme Engine.
 * 
 * - Features conditional "pop-in" submission button.
 * - Routes feedback to either Agent Ratings or Global Testimonials.
 * - Provides direct access to the mission invoice.
 */

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, serverTimestamp, collection, writeBatch } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    X, 
    Star, 
    Check, 
    ArrowRight, 
    ShieldCheck, 
    Receipt, 
    Activity,
    Quote,
    Cpu,
    Sparkles
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import BottomNav from '@/components/bottom-nav';
import Link from 'next/link';

type Parcel = {
    id: string;
    userId: string;
    agentId?: string;
    trackingId: string;
    price: number;
    itemName?: string;
    status: string;
    createdAt: any;
};

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    photoUrl?: string;
    isVerified?: boolean;
};

const feedbackTags = ["Safe Handling", "Fast Delivery", "Professional", "Polite Agent", "Eco-Friendly"];

export default function ParcelCompletePage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const parcelId = params.parcelId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [parcel, setParcel] = useState<Parcel | null>(null);
    const [agent, setAgent] = useState<Agent | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState('');
    const [selectedFeedback, setSelectedFeedback] = useState<string[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (!user || !firestore || !parcelId) return;

        const fetchDetails = async () => {
            setIsLoading(true);
            try {
                const parcelRef = doc(firestore, 'parcels', parcelId);
                const parcelSnap = await getDoc(parcelRef);

                if (parcelSnap.exists()) {
                    const data = { id: parcelSnap.id, ...parcelSnap.data() } as Parcel;
                    setParcel(data);

                    if (data.agentId) {
                        const agentSnap = await getDoc(doc(firestore, 'agents', data.agentId));
                        if (agentSnap.exists()) {
                            setAgent({ id: agentSnap.id, ...agentSnap.data() } as Agent);
                        }
                    }
                }
            } catch (error) {
                console.error("Error fetching completion data:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchDetails();
    }, [user, firestore, parcelId]);

    const handleSubmitFeedback = async () => {
        if (!parcel || !firestore || !user) return;
        setIsSubmitting(true);

        try {
            const batch = writeBatch(firestore);
            const feedbackText = comment || `Excellent service for Parcel #${parcel.trackingId}. ${selectedFeedback.join(', ')}`;

            if (parcel.agentId) {
                // MISSION PROTOCOL: Save to Agent Ratings
                const reviewRef = doc(collection(firestore, 'reviews'));
                batch.set(reviewRef, {
                    id: reviewRef.id,
                    userId: user.uid,
                    userName: user.displayName || 'Horizon User',
                    userAvatar: user.photoURL || '',
                    targetId: parcel.agentId,
                    targetType: 'agent',
                    rating,
                    comment: feedbackText,
                    relatedId: parcel.id,
                    createdAt: serverTimestamp(),
                });
                toast({ title: "Pilot Rating Synced" });
            } else {
                // PLATFORM PROTOCOL: Save to Global Testimonials
                const testimonialRef = doc(collection(firestore, 'testimonials'));
                batch.set(testimonialRef, {
                    id: testimonialRef.id,
                    userName: user.displayName || 'Horizon User',
                    userRole: "Logistics Customer",
                    content: feedbackText,
                    rating,
                    avatarUrl: user.photoURL || '',
                    isActive: true,
                    createdAt: serverTimestamp(),
                });
                toast({ title: "Testimonial Published" });
            }

            await batch.commit();
            router.replace('/dashboard');
        } catch (error) {
            toast({ variant: 'destructive', title: "Sync Failure", description: (error as Error).message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleToggleTag = (tag: string) => {
        setSelectedFeedback(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
    };
    
    if (isUserLoading || isLoading) return <LoadingSpinner />;

    if (!parcel) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-[2.5rem] bg-secondary flex items-center justify-center text-muted-foreground opacity-20">
                    <Activity size={40} />
                </div>
                <h2 className="text-xl font-black uppercase tracking-tighter">Record Not Found</h2>
                <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px]" onClick={() => router.push('/dashboard')}>Return to Hub</Button>
            </div>
        );
    }

    const agentPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

    return (
        <div className="flex min-h-screen flex-col bg-background font-display text-foreground max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.push('/dashboard')}>
                    <X className="size-5" />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Mission Complete</span>
                    <h1 className="text-sm font-black uppercase tracking-tighter">Manifest Verified</h1>
                </div>
                <div className="size-11" />
            </header>
            
            <main className="flex-1 px-6 pt-10 space-y-10 overflow-y-auto no-scrollbar pb-40">
                <section className="flex flex-col items-center text-center gap-4">
                    <div className="relative">
                        <div className="absolute inset-0 bg-primary/20 rounded-[2.5rem] blur-2xl animate-pulse"></div>
                        <div className="relative size-24 rounded-[2rem] bg-primary flex items-center justify-center shadow-2xl shadow-primary/30 rotate-3 transition-transform hover:rotate-0 duration-500 border-4 border-background">
                            <Check className="size-12 text-white stroke-[4px]" />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <h1 className="text-4xl font-black tracking-tighter uppercase leading-none">Delivered</h1>
                        <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-[0.3em] opacity-60">ID: #{parcel.trackingId} • Securely Logged</p>
                    </div>
                </section>

                <section className="grid grid-cols-2 gap-4">
                    <div className="bg-secondary/30 rounded-[1.5rem] p-5 border border-border/50 flex flex-col gap-1 shadow-inner">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary mb-3">
                            <Receipt size={20} />
                        </div>
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Settlement</p>
                        <p className="text-2xl font-black tracking-tighter">₣{parcel.price.toLocaleString()}</p>
                    </div>
                    <div className="bg-secondary/30 rounded-[1.5rem] p-5 border border-border/50 flex flex-col gap-1 shadow-inner">
                        <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 mb-3">
                            <Star size={20} className="fill-current" />
                        </div>
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Star Pts</p>
                        <p className="text-2xl font-black tracking-tighter text-amber-600">+{Math.floor(parcel.price * 0.1)}</p>
                    </div>
                </section>

                <section className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-xl flex flex-col items-center gap-8 relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-40"></div>
                    
                    <div className="flex flex-col items-center gap-4 text-center relative z-10">
                        <div className="relative">
                            <div className="absolute inset-0 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors"></div>
                            <Avatar className="size-24 border-4 border-background p-0.5 shadow-2xl rounded-[2rem]">
                                <AvatarImage src={agent?.photoUrl || agentPortrait?.imageUrl} className="object-cover" />
                                <AvatarFallback className="font-black text-2xl bg-secondary text-primary uppercase">
                                    {agent ? agent.firstName[0] : <Cpu size={32} />}
                                </AvatarFallback>
                            </Avatar>
                            <div className={cn(
                                "absolute -bottom-1 -right-1 size-8 rounded-full border-4 border-background flex items-center justify-center shadow-lg",
                                agent ? "bg-primary" : "bg-blue-500"
                            )}>
                                {agent ? <ShieldCheck size={16} className="text-white" /> : <Sparkles size={16} className="text-white" />}
                            </div>
                        </div>
                        <div>
                            <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">
                                {agent ? `Rate ${agent.firstName}` : 'Platform Verdict'}
                            </h3>
                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mt-2 opacity-60">
                                {agent ? 'Verified E-send Pilot' : 'Automated Fulfillment Node'}
                            </p>
                        </div>
                    </div>

                    <div className="flex gap-3 relative z-10">
                        {[1, 2, 3, 4, 5].map(star => (
                             <button key={star} onClick={() => setRating(star)} className="transition-all active:scale-90 hover:scale-110">
                                <Star className={cn("size-9 transition-colors", rating >= star ? "text-primary fill-primary drop-shadow-[0_0_8px_rgba(242,13,13,0.4)]" : "text-border")} />
                            </button>
                        ))}
                    </div>

                    <div className="w-full space-y-4 relative z-10">
                        <div className="relative group">
                            <Quote className="absolute left-4 top-4 size-4 text-primary opacity-20" />
                            <textarea 
                                className="w-full bg-secondary/50 border-none rounded-2xl p-6 pl-10 text-sm font-medium focus:ring-1 focus:ring-primary/20 resize-none shadow-inner min-h-[100px] placeholder:text-muted-foreground/40"
                                placeholder={agent ? `How was your interaction with ${agent.firstName}?` : "Tell us about your delivery experience..."}
                                value={comment}
                                onChange={(e) => setComment(e.target.value)}
                            />
                        </div>
                        <div className="flex flex-wrap justify-center gap-2">
                            {feedbackTags.map(tag => (
                                <button key={tag} onClick={() => handleToggleTag(tag)} className={cn(
                                    "rounded-xl border px-4 py-2 text-[10px] font-black uppercase tracking-widest transition-all active:scale-95",
                                    selectedFeedback.includes(tag) ? "bg-primary border-primary text-white shadow-lg shadow-primary/20" : "bg-secondary border-border/50 text-muted-foreground hover:bg-secondary"
                                )}>
                                    {tag}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                </section>

                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-700">
                    {rating > 0 && (
                        <Button onClick={handleSubmitFeedback} disabled={isSubmitting} className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-xs uppercase tracking-[0.3em] shadow-2xl shadow-primary/30 flex items-center justify-between px-8 transition-all active:scale-[0.98] group overflow-hidden relative">
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            <span className="relative z-10">{isSubmitting ? 'SYNCHRONIZING...' : 'COMMIT INTELLIGENCE'}</span>
                            <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                                <ArrowRight size={20} />
                            </div>
                        </Button>
                    )}

                    <Button variant="outline" asChild className="w-full h-16 rounded-2xl border-border bg-secondary/30 hover:bg-secondary flex items-center justify-between px-8 active:scale-[0.98] transition-all group">
                        <Link href={`/history/parcel/${parcelId}`}>
                            <div className="flex flex-col items-start leading-none">
                                <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1">Financial Finality</span>
                                <span className="text-sm font-black uppercase tracking-widest text-foreground">View Official Invoice</span>
                            </div>
                            <div className="p-2 rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white transition-colors border border-primary/10">
                                <Receipt size={20} />
                            </div>
                        </Link>
                    </Button>
                </div>

                <div className="pt-4 flex flex-col items-center gap-4 text-center opacity-40 grayscale">
                    <p className="text-[9px] font-black uppercase tracking-[0.4em] leading-relaxed">
                        Horizon Logistics Protocol • AM-04-CM
                    </p>
                </div>
            </main>
            
            <BottomNav />
        </div>
    );
}
