'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { X, Share, Star, Check, ArrowRight, Package, ShieldCheck, Wallet, Receipt, ChevronRight } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import BottomNav from '@/components/bottom-nav';

type Parcel = {
    id: string;
    userId: string;
    agentId: string;
    trackingId: string;
    pickupLocation: string;
    dropoffLocation: string;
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
};

const feedbackTags = ["Safe Handling", "Fast Delivery", "Professional", "Polite Agent"];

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
    
    const [rating, setRating] = useState(5);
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
            const reviewRef = doc(firestore, 'reviews', `parcel_${parcel.id}`);
            await setDoc(reviewRef, {
                id: reviewRef.id,
                userId: user.uid,
                userName: user.displayName || 'Eatalyft User',
                userAvatar: user.photoURL || '',
                targetId: parcel.agentId,
                targetType: 'agent',
                rating,
                comment: `Parcel #${parcel.trackingId}: ${selectedFeedback.join(', ')}`,
                relatedId: parcel.id,
                createdAt: serverTimestamp(),
            });

            toast({ title: "Feedback Dispatched", description: "Your courier review has been synchronized." });
            router.push('/dashboard');
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleToggleTag = (tag: string) => {
        setSelectedFeedback(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
    };
    
    if (isUserLoading || isLoading) return <LoadingSpinner />;

    if (!parcel) {
        return <div className="flex h-screen items-center justify-center p-8 uppercase font-black text-muted-foreground">Record Synchronized Elsewhere</div>;
    }

    const agentPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

    return (
        <div className="bg-background-dark font-display min-h-screen relative flex flex-col overflow-x-hidden text-white selection:bg-primary max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-1000">
            <header className="sticky top-0 z-50 bg-background-dark/90 backdrop-blur-md border-b border-white/5">
                <div className="flex items-center justify-between px-6 py-4">
                    <Button variant="ghost" size="icon" className="rounded-full bg-white/5" onClick={() => router.push('/dashboard')}>
                        <X className="size-5" />
                    </Button>
                    <h2 className="text-xs font-black uppercase tracking-[0.3em] flex-1 text-center">Mission Complete</h2>
                    <div className="size-10" />
                </div>
            </header>
            
            <main className="flex-1 px-6 pt-10 pb-32 space-y-10 overflow-y-auto no-scrollbar">
                <section className="flex flex-col items-center text-center gap-4">
                    <div className="size-24 rounded-[2rem] bg-primary flex items-center justify-center shadow-2xl shadow-primary/30 rotate-3 transition-transform hover:rotate-0 duration-500">
                        <Check className="size-12 text-white stroke-[4px]" />
                    </div>
                    <div className="space-y-2">
                        <h1 className="text-4xl font-black tracking-tighter uppercase leading-none">Delivered</h1>
                        <p className="text-[#cb9090] text-xs font-bold uppercase tracking-widest opacity-60">#{parcel.trackingId} Securely Logged</p>
                    </div>
                </section>

                <section className="grid grid-cols-2 gap-4">
                    <div className="bg-card rounded-[1.5rem] p-5 border border-white/5 flex flex-col gap-1 shadow-sm">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary mb-3">
                            <Receipt size={20} />
                        </div>
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Settlement</p>
                        <p className="text-2xl font-black tracking-tighter">₣{parcel.price.toLocaleString()}</p>
                    </div>
                    <div className="bg-card rounded-[1.5rem] p-5 border border-white/5 flex flex-col gap-1 shadow-sm">
                        <div className="size-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 mb-3">
                            <Star size={20} className="fill-current" />
                        </div>
                        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Rewards</p>
                        <p className="text-2xl font-black tracking-tighter text-amber-500">+{Math.floor(parcel.price * 0.1)}</p>
                    </div>
                </section>

                <section className="bg-card rounded-[2rem] p-8 border border-white/5 shadow-2xl flex flex-col items-center gap-8 relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-40"></div>
                    
                    <div className="flex flex-col items-center gap-4 text-center relative z-10">
                        <div className="relative">
                            <Avatar className="size-24 border-4 border-background-dark p-0.5 shadow-xl">
                                <AvatarImage src={agent?.photoUrl || agentPortrait?.imageUrl} className="object-cover" />
                                <AvatarFallback className="font-black text-2xl bg-secondary text-primary">{agent?.firstName[0]}</AvatarFallback>
                            </Avatar>
                            <div className="absolute -bottom-1 -right-1 size-8 bg-primary rounded-full border-4 border-background-dark flex items-center justify-center shadow-lg">
                                <ShieldCheck size={16} className="text-white" />
                            </div>
                        </div>
                        <div>
                            <h3 className="text-xl font-black uppercase tracking-tighter">Rate {agent?.firstName || 'Agent'}</h3>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Global Fleet Partner</p>
                        </div>
                    </div>

                    <div className="flex gap-3 relative z-10">
                        {[1, 2, 3, 4, 5].map(star => (
                             <button key={star} onClick={() => setRating(star)} className="transition-all active:scale-90 hover:scale-110">
                                <Star className={cn("size-9 transition-colors", rating >= star ? "text-primary fill-primary shadow-primary/20 drop-shadow-[0_0_8px_rgba(242,13,13,0.4)]" : "text-gray-700")} />
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap justify-center gap-2 relative z-10 px-4">
                        {feedbackTags.map(tag => (
                             <button key={tag} onClick={() => handleToggleTag(tag)} className={cn(
                                "rounded-xl border px-4 py-2 text-[10px] font-black uppercase tracking-widest transition-all",
                                selectedFeedback.includes(tag) ? "bg-primary border-primary text-white shadow-lg shadow-primary/20" : "bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10"
                             )}>
                                {tag}
                            </button>
                        ))}
                    </div>
                </section>

                <div className="pt-4 pb-10 space-y-4">
                    <div className="p-5 rounded-[1.5rem] bg-secondary/20 border border-white/5 flex items-center justify-between group active:scale-[0.98] transition-all">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-white/10 text-muted-foreground">
                                <Wallet size={18} />
                            </div>
                            <span className="text-xs font-bold uppercase tracking-widest">EataPay Secure Log</span>
                        </div>
                        <ChevronRight size={16} className="text-muted-foreground opacity-40 group-hover:opacity-100" />
                    </div>
                    <p className="text-center text-[9px] font-bold text-muted-foreground uppercase tracking-[0.3em] opacity-40">
                        Transaction Node: LOG-AM-04-CM
                    </p>
                </div>
            </main>
            
            <footer className="fixed bottom-0 left-0 right-0 p-6 bg-background-dark/90 backdrop-blur-xl border-t border-white/5 z-50">
                <div className="max-w-md mx-auto flex flex-col gap-4">
                    <Button onClick={handleSubmitFeedback} disabled={isSubmitting} className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-sm uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 flex items-center justify-center gap-3 transition-all active:scale-[0.98] group">
                        <span>{isSubmitting ? 'Synchronizing...' : 'Submit Intelligence'}</span>
                        <ArrowRight className="size-5 group-hover:translate-x-1 transition-transform" />
                    </Button>
                </div>
            </footer>
            
            <BottomNav />
        </div>
    );
}
