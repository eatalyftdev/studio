'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, onSnapshot, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, MessageSquare, Phone, CheckCircle, Navigation, ShieldCheck, MapPin, Clock, Share, X } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { startRideAction, completeRideAction } from '@/ai/flows/new-ride-flow';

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
};

export default function DriverRidePage() {
    const { user: pilot } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [ride, setRide] = useState<Ride | null>(null);
    const [customer, setCustomer] = useState<Customer | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUpdating, setIsUpdating] = useState(false);

    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');

    useEffect(() => {
        if (!firestore || !rideId) return;

        const rideRef = doc(firestore, 'rides', rideId);
        const unsubscribe = onSnapshot(rideRef, async (snap) => {
            if (snap.exists()) {
                const data = { id: snap.id, ...snap.data() } as Ride;
                setRide(data);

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
    }, [firestore, rideId, router]);

    const handleStartMission = async () => {
        if (!ride || !pilot) return;
        setIsUpdating(true);
        const res = await startRideAction(ride.id, pilot.uid);
        if (res.success) toast({ title: "Mission In Progress" });
        setIsUpdating(false);
    };

    const handleCompleteMission = async () => {
        if (!ride) return;
        setIsUpdating(true);
        // In a real scenario, we'd get actual distance/time from GPS tracking
        const res = await completeRideAction({
            rideId: ride.id,
            distanceMeters: 5000,
            durationMinutes: 15
        });
        if (res.success) {
            toast({ title: "Mission Completed", description: "Settlement recorded." });
            router.push(`/driver/ride/${ride.id}/complete`);
        }
        setIsUpdating(false);
    };

    if (isLoading) return <LoadingSpinner />;
    if (!ride) return null;

    const isMatched = ride.status === 'matched';
    const isInProgress = ride.status === 'in_progress';

    return (
        <div className="bg-background-dark font-display antialiased min-h-screen flex flex-col overflow-hidden relative group/design-root text-white">
            <header className="absolute top-0 left-0 right-0 z-20 pt-12 px-6 flex items-center justify-between pointer-events-none">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-white/10 backdrop-blur-md border border-white/5 text-white pointer-events-auto shadow-xl" onClick={() => router.back()}>
                    <ArrowLeft />
                </Button>
                <div className="flex flex-col items-center pointer-events-auto bg-white/10 backdrop-blur-md px-4 py-1.5 rounded-2xl border border-white/5 shadow-xl">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Live Mission</span>
                    <h2 className="text-xs font-black uppercase tracking-widest mt-0.5">{isInProgress ? 'In Progress' : 'Pilot Dispatched'}</h2>
                </div>
                <div className="size-11" />
            </header>

            <div className="relative w-full h-[50vh] shrink-0">
                {mapBgImage && <div className="w-full h-full bg-center bg-cover opacity-40" style={{backgroundImage: `url('${mapBgImage.imageUrl}')`}}></div>}
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background-dark"></div>
                <div className="absolute bottom-1/2 left-1/2 -translate-x-1/2 flex flex-col items-center">
                    <div className="bg-primary text-white px-4 py-1.5 rounded-full text-[10px] font-black uppercase shadow-2xl mb-4 border border-white/20">
                        {isInProgress ? 'Heading to Dropoff' : 'Picking up User'}
                    </div>
                    <Avatar className="size-20 border-4 border-white shadow-2xl">
                        <AvatarImage src={customer?.photoURL} />
                        <AvatarFallback className="bg-secondary text-primary font-black text-2xl">{customer?.firstName[0]}</AvatarFallback>
                    </Avatar>
                </div>
            </div>

            <div className="flex-1 bg-[#231010] relative z-10 -mt-10 rounded-t-[3rem] border-t border-[#683131] shadow-2xl flex flex-col">
                <div className="w-12 h-1.5 bg-[#683131] rounded-full mx-auto mt-4 mb-2"></div>
                <div className="px-8 pt-4 pb-10 flex flex-col h-full space-y-8">
                    <div className="text-center space-y-1">
                        <h1 className="text-white tracking-tighter text-3xl font-black uppercase leading-tight">
                            {customer?.firstName} {customer?.lastName[0]}.
                        </h1>
                        <p className="text-[#cb9090] text-xs font-bold uppercase tracking-widest flex items-center justify-center gap-2">
                            <Star className="size-3 text-primary fill-current" /> 4.9 Passenger Score
                        </p>
                    </div>

                    <div className="p-6 rounded-[2rem] bg-white/5 border border-white/5 space-y-6">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><MapPin size={20}/></div>
                            <div className="flex-1 min-w-0">
                                <p className="text-[10px] font-black text-white/40 uppercase tracking-widest">Target Site</p>
                                <p className="text-sm font-bold truncate">{isInProgress ? ride.dropoffAddress : ride.pickupAddress}</p>
                            </div>
                        </div>
                        <div className="h-px bg-white/5"></div>
                        <div className="flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <Clock className="text-primary size-5" />
                                <span className="text-sm font-black uppercase">4 Mins</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <Navigation className="text-primary size-5" />
                                <span className="text-sm font-black uppercase">2.4 KM</span>
                            </div>
                        </div>
                    </div>
                    
                    <div className="mt-auto grid grid-cols-2 gap-4">
                        <Button asChild variant="outline" className="h-16 rounded-[1.5rem] border-white/10 bg-white/5 hover:bg-white/10 text-white font-black uppercase tracking-widest text-[10px]">
                           <Link href={`/chat/${ride.chatId}`} className="flex items-center gap-2">
                             <MessageSquare className="size-5" /> Chat
                           </Link>
                        </Button>
                        
                        {isMatched && (
                            <Button onClick={handleStartMission} disabled={isUpdating} className="h-16 rounded-[1.5rem] bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/30">
                                {isUpdating ? 'Syncing...' : 'Start Mission'}
                            </Button>
                        )}

                        {isInProgress && (
                            <Button onClick={handleCompleteMission} disabled={isUpdating} className="h-16 rounded-[1.5rem] bg-green-600 hover:bg-green-700 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-green-600/30">
                                {isUpdating ? 'Finalizing...' : 'Complete Mission'}
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
