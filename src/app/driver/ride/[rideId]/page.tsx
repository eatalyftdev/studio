'use client';

/**
 * @fileOverview Lyft Pilot Active Mission Terminal.
 * Synchronized with the Horizon Authority nodes for real-time lifecycle tracking.
 */

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    MessageSquare, 
    Phone, 
    CheckCircle2, 
    Navigation, 
    ShieldCheck, 
    MapPin, 
    Clock, 
    Share, 
    X,
    Star,
    Activity,
    Zap,
    ChevronRight,
    Map as MapIcon,
    ArrowRight,
    Loader2
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useDriverActions } from '@/hooks/useDriverActions';
import { cn } from '@/lib/utils';
import Image from 'next/image';

type Ride = {
    id: string;
    userId: string;
    driverId: string;
    pickupAddress: string;
    dropoffAddress: string;
    status: string;
    chatId: string;
    fare: number;
    paymentMethod: 'wallet' | 'cash';
};

type Customer = {
    id: string;
    firstName: string;
    lastName: string;
    photoURL?: string;
    rating?: number;
};

export default function DriverRidePage() {
    const { user: pilot } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();
    const { beginRide, finishRide, isActionLoading } = useDriverActions();

    const [ride, setRide] = useState<Ride | null>(null);
    const [customer, setCustomer] = useState<Customer | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');

    useEffect(() => {
        if (!firestore || !rideId) return;

        const rideRef = doc(firestore, 'rides', rideId);
        const unsubscribe = onSnapshot(rideRef, async (snap) => {
            if (snap.exists()) {
                const data = { id: snap.id, ...snap.data() } as Ride;
                setRide(data);

                if (data.status === 'completed' || data.status === 'cancelled') {
                    router.replace(`/driver/ride/${rideId}/complete`);
                    return;
                }

                if (data.userId && (!customer || customer.id !== data.userId)) {
                    const uSnap = await getDoc(doc(firestore, 'users', data.userId));
                    if (uSnap.exists()) setCustomer({ id: uSnap.id, ...uSnap.data() } as Customer);
                }
                setIsLoading(false);
            } else {
                router.replace('/driver/dashboard');
            }
        });

        return () => unsubscribe();
    }, [firestore, rideId, router, customer]);

    const handleStartMission = async () => {
        if (!ride) return;
        const success = await beginRide(ride.id);
        if (success) toast({ title: "Mission In Progress", description: "Route manifest updated to In-Transit." });
    };

    const handleCompleteMission = async () => {
        if (!ride) return;
        // Mock distance/time for the settlement protocol
        const success = await finishRide(ride.id, 5200, 18);
        if (success) {
            router.push(`/driver/ride/${ride.id}/complete`);
        }
    };

    if (isLoading) return <LoadingSpinner />;
    if (!ride) return null;

    const isMatched = ride.status === 'matched' || ride.status === 'driver_arriving';
    const isInProgress = ride.status === 'in_progress';

    return (
        <div className="bg-background text-foreground font-display antialiased min-h-screen flex flex-col overflow-hidden relative group/design-root transition-all duration-700">
            
            {/* Floating Mission Header */}
            <header className="absolute top-0 left-0 right-0 z-50 p-6 pt-12 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 text-foreground pointer-events-auto shadow-xl active:scale-90 transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center pointer-events-auto bg-card/40 backdrop-blur-md px-5 py-2 rounded-2xl border border-border/50 shadow-xl">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Operational Node</span>
                    <h2 className="text-xs font-black uppercase tracking-widest mt-0.5">
                        {isInProgress ? 'Mission In-Transit' : 'Heading to Pickup'}
                    </h2>
                </div>
                <div className="size-11" />
            </header>

            {/* Dynamic Map/Visual Node */}
            <div className="relative w-full h-[45vh] shrink-0 overflow-hidden">
                {mapBgImage && <Image src={mapBgImage.imageUrl} alt="" fill className="object-cover opacity-40 grayscale-[0.5] transition-all duration-[3000ms] group-hover/design-root:scale-110" />}
                <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background"></div>
                
                <div className="absolute bottom-1/2 left-1/2 -translate-x-1/2 flex flex-col items-center gap-4">
                    <div className="bg-primary text-white px-4 py-1.5 rounded-full text-[10px] font-black uppercase shadow-2xl border border-white/20 animate-bounce">
                        {isInProgress ? 'Dropping off' : '4 mins to site'}
                    </div>
                    <div className="relative">
                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-3xl animate-pulse"></div>
                        <Avatar className="size-24 border-4 border-background shadow-2xl relative z-10 rounded-[2.2rem]">
                            <AvatarImage src={customer?.photoURL} className="object-cover" />
                            <AvatarFallback className="bg-secondary text-primary font-black text-2xl uppercase">{customer?.firstName[0]}</AvatarFallback>
                        </Avatar>
                    </div>
                </div>
            </div>

            {/* Manifest Control Sheet */}
            <div className="flex-1 bg-card relative z-30 -mt-10 rounded-t-[3rem] border-t border-border/50 shadow-2xl flex flex-col transition-all duration-700">
                <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mt-4 mb-2"></div>
                <div className="px-8 pt-4 pb-10 flex flex-col h-full space-y-8 overflow-y-auto no-scrollbar">
                    
                    <div className="text-center space-y-1">
                        <h1 className="text-foreground tracking-tighter text-3xl font-black uppercase leading-tight">
                            {customer?.firstName} {customer?.lastName?.[0]}.
                        </h1>
                        <div className="flex items-center justify-center gap-3">
                            <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                <Star size={10} className="fill-current" />
                                {customer?.rating || '4.9'}
                            </div>
                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Verified Client</span>
                        </div>
                    </div>

                    <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-8 shadow-inner group">
                        <div className="flex items-start gap-5">
                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                <MapPin size={24}/>
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-1 opacity-60">Target Hub</p>
                                <p className="text-base font-bold uppercase truncate text-foreground leading-tight">
                                    {isInProgress ? ride.dropoffAddress : ride.pickupAddress}
                                </p>
                            </div>
                        </div>
                        <div className="h-px bg-border/50"></div>
                        <div className="flex justify-between items-center px-1">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2 text-primary">
                                    <Clock size={16} />
                                    <span className="text-xl font-black tracking-tighter text-foreground">4 <span className="text-[10px] opacity-40 uppercase">mins</span></span>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2 text-primary">
                                    <Activity size={16} />
                                    <span className="text-xl font-black tracking-tighter text-foreground">2.4 <span className="text-[10px] opacity-40 uppercase">km</span></span>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div className="mt-auto grid grid-cols-2 gap-4">
                        {ride.chatId ? (
                            <Button asChild variant="outline" className="h-16 rounded-[1.5rem] border-border bg-background hover:bg-secondary flex flex-col gap-1 active:scale-95 group transition-all">
                                <Link href={`/chat/${ride.chatId}`} className="flex flex-col items-center gap-1">
                                    <MessageSquare className="size-5 text-primary group-hover:scale-110 transition-transform" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Communication</span>
                                </Link>
                            </Button>
                        ) : (
                            <Button disabled variant="outline" className="h-16 rounded-[1.5rem] border-border bg-secondary/10 flex flex-col gap-1 opacity-40">
                                <Loader2 className="size-5 animate-spin" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Syncing Comms</span>
                            </Button>
                        )}
                        
                        {isMatched && (
                            <Button onClick={handleStartMission} disabled={isActionLoading} className="h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[11px] shadow-2xl shadow-primary/30 group relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <span className="relative z-10">{isActionLoading ? 'SYNCING...' : 'START MISSION'}</span>
                                <ArrowRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform relative z-10" />
                            </Button>
                        )}

                        {isInProgress && (
                            <Button onClick={handleCompleteMission} disabled={isActionLoading} className="h-16 rounded-[1.5rem] bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-widest text-[11px] shadow-2xl shadow-emerald-600/30 group relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <span className="relative z-10">{isActionLoading ? 'FINALIZING...' : 'FINISH MISSION'}</span>
                                <CheckCircle2 size={18} className="ml-2 transition-transform relative z-10" />
                            </Button>
                        )}
                    </div>

                    <div className="pt-4 flex items-center justify-center gap-6 opacity-40">
                        <button className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest hover:text-primary transition-colors">
                            <Share size={12} /> Broadcast Status
                        </button>
                        <div className="size-1 rounded-full bg-border"></div>
                        <button className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest hover:text-destructive transition-colors">
                            <X size={12} /> Emergency Hub
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
