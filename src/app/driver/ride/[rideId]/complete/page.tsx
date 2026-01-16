

'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { X, HelpCircle, Star, Check, ArrowRight, Map, Clock, Verified, Wallet } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';

type Ride = {
    id: string;
    userId: string;
    driverId: string;
    fare: number;
    tip?: number;
    distance?: number;
    duration?: number;
    paymentMethod: 'wallet' | 'cash' | 'card';
    paymentStatus: 'pending' | 'paid';
};

type RideUser = {
    id: string;
    firstName: string;
    lastName: string;
    photoURL?: string;
};


export default function DriverRideCompletePage() {
    const { user: driverUser, isUserLoading: isDriverLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [ride, setRide] = useState<Ride | null>(null);
    const [rideUser, setRideUser] = useState<RideUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const [rating, setRating] = useState(4);
    
    const mapImage = PlaceHolderImages.find(p => p.id === 'map-background');
    const userPortrait = PlaceHolderImages.find(p => p.id === 'user-portrait');

    useEffect(() => {
        if (!driverUser || !firestore || !rideId) return;

        const fetchRideAndUser = async () => {
            setIsLoading(true);
            try {
                const rideRef = doc(firestore, 'rides', rideId);
                const rideSnap = await getDoc(rideRef);

                if (!rideSnap.exists()) {
                    console.error("Ride not found");
                    toast({ variant: 'destructive', title: 'Ride not found' });
                    return;
                }
                
                const rideData = { id: rideSnap.id, ...rideSnap.data() } as Ride;
                setRide(rideData);

                if (rideData.userId) {
                    const userRef = doc(firestore, 'users', rideData.userId);
                    const userSnap = await getDoc(userRef);
                    if (userSnap.exists()) {
                        setRideUser(userSnap.data() as RideUser);
                    }
                }
                
                // Reset driver's availability
                const driverRef = doc(firestore, 'drivers', driverUser.uid);
                setDocumentNonBlocking(driverRef, {
                    availability: 'available',
                    currentJobId: null,
                    jobType: null
                }, { merge: true });

            } catch (error) {
                console.error("Error fetching ride data:", error);
                toast({ variant: 'destructive', title: 'Error fetching ride data' });
            } finally {
                setIsLoading(false);
            }
        };

        fetchRideAndUser();

    }, [driverUser, firestore, rideId, toast]);

    const handleConfirmCashPayment = async () => {
        if (!ride) return;
        try {
            const rideRef = doc(firestore, 'rides', ride.id);
            await updateDoc(rideRef, { paymentStatus: 'paid' });
            toast({ title: 'Payment Confirmed', description: 'Cash payment has been recorded.' });
        } catch (error) {
            console.error('Failed to confirm cash payment', error);
            toast({ title: 'Error', description: 'Could not update payment status.', variant: 'destructive' });
        }
    }

    if (isDriverLoading || isLoading) {
        return <LoadingSpinner />;
    }

    if (!ride) {
        return (
             <div className="flex flex-col items-center justify-center min-h-screen text-center p-4">
                <p className="text-destructive text-lg">Could not load ride summary.</p>
                <Button onClick={() => router.push('/driver/dashboard')} className="mt-4">
                    Go to Dashboard
                </Button>
            </div>
        )
    }

    const totalEarnings = (ride.fare || 0) + (ride.tip || 0);

    if (ride.paymentMethod === 'cash' && ride.paymentStatus === 'pending') {
        return (
             <div className="bg-background font-display min-h-screen relative flex flex-col overflow-x-hidden text-foreground selection:bg-primary selection:text-white p-4 justify-center items-center text-center">
                <Wallet className="h-24 w-24 text-primary mb-6" />
                <h1 className="text-3xl font-bold mb-2">Collect Cash Payment</h1>
                <p className="text-muted-foreground mb-6">Please collect the final fare from {rideUser?.firstName || 'the passenger'}.</p>
                <div className="bg-card p-6 rounded-2xl border border-border shadow-sm mb-8 w-full max-w-sm">
                    <p className="text-sm uppercase tracking-widest text-muted-foreground">Total Fare</p>
                    <p className="text-5xl font-bold text-primary tracking-tighter">₣{ride.fare.toFixed(2)}</p>
                </div>
                <Button onClick={handleConfirmCashPayment} className="w-full max-w-sm h-14 text-lg font-bold rounded-xl shadow-lg shadow-primary/30">
                    Confirm Payment Received
                </Button>
            </div>
        )
    }

    return (
        <div className="bg-background font-display min-h-screen relative flex flex-col overflow-x-hidden text-foreground selection:bg-primary selection:text-white">
            <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border">
                <div className="flex items-center justify-between px-4 py-3">
                    <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.push('/driver/dashboard')}>
                        <X className="h-6 w-6" />
                    </Button>
                    <div className="flex flex-col items-center">
                        <h2 className="text-lg font-bold leading-none tracking-tight">Ride Complete</h2>
                        <span className="text-xs font-medium text-muted-foreground mt-0.5">Today, 10:42 AM</span>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-full text-primary">
                        <HelpCircle className="h-6 w-6" />
                    </Button>
                </div>
            </header>
            
            <main className="flex-1 flex flex-col pt-20 pb-32 px-4 gap-6 w-full max-w-md mx-auto">
                {mapImage && (
                    <div className="w-full relative rounded-2xl overflow-hidden shadow-lg border border-border group">
                        <div className="w-full h-40 bg-card bg-center bg-cover relative grayscale-[20%] group-hover:grayscale-0 transition-all duration-500" style={{backgroundImage: `url(${mapImage.imageUrl})`}}>
                            <div className="absolute inset-0 bg-background/40 mix-blend-multiply"></div>
                            <svg className="absolute inset-0 w-full h-full p-8 pointer-events-none drop-shadow-[0_0_8px_rgba(242,13,13,0.8)]" preserveAspectRatio="none" viewBox="0 0 100 50">
                                <path d="M10,40 C30,40 30,10 90,10" fill="none" stroke="#f20d0d" strokeDasharray="5 2" strokeLinecap="round" strokeWidth="2"></path>
                                <circle cx="90" cy="10" fill="#f20d0d" r="3"></circle>
                                <circle cx="10" cy="40" fill="#fff" r="3"></circle>
                            </svg>
                        </div>
                    </div>
                )}
                
                <div className="flex flex-col items-center justify-center py-2">
                    <h1 className="text-[56px] font-bold leading-none tracking-tighter text-foreground drop-shadow-[0_0_15px_rgba(242,13,13,0.4)]">
                        <span className="text-3xl align-top opacity-80 mr-1">₣</span>{totalEarnings.toFixed(2)}
                    </h1>
                     {(ride.tip || 0) > 0 && (
                        <div className="flex items-center gap-2 mt-3 px-3 py-1 bg-primary/10 rounded-full border border-primary/20">
                            <Verified className="text-primary h-4 w-4" />
                            <p className="text-primary text-sm font-medium">Includes ₣{ride.tip?.toFixed(2)} Tip</p>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-card p-4 rounded-xl border border-border flex flex-col gap-1 items-start shadow-sm">
                        <div className="bg-secondary p-2 rounded-lg mb-1">
                            <Map className="text-muted-foreground" />
                        </div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Distance</p>
                        <p className="text-xl font-bold">{ride.distance || '12.4'} km</p>
                    </div>
                     <div className="bg-card p-4 rounded-xl border border-border flex flex-col gap-1 items-start shadow-sm">
                        <div className="bg-secondary p-2 rounded-lg mb-1">
                            <Clock className="text-muted-foreground" />
                        </div>
                        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Duration</p>
                        <p className="text-xl font-bold">{ride.duration || '24'} min</p>
                    </div>
                </div>

                <div className="bg-card rounded-2xl p-6 border border-border shadow-sm flex flex-col items-center text-center gap-4">
                     <div className="relative">
                        <Avatar className="h-16 w-16 border-2 border-primary p-0.5">
                            <AvatarImage src={rideUser?.photoURL || userPortrait?.imageUrl} alt={rideUser?.firstName} />
                            <AvatarFallback>{rideUser?.firstName?.[0]}</AvatarFallback>
                        </Avatar>
                        <div className="absolute -bottom-1 -right-1 bg-green-500 size-5 rounded-full border-2 border-background flex items-center justify-center">
                            <Check className="h-3 w-3 text-black font-bold"/>
                        </div>
                    </div>
                    <div>
                        <h3 className="text-lg font-bold">Rate {rideUser?.firstName || 'Passenger'}</h3>
                        <p className="text-sm text-muted-foreground">How was your ride experience?</p>
                    </div>
                     <div className="flex gap-2 text-muted-foreground">
                        {[1,2,3,4,5].map(star => (
                             <button key={star} onClick={() => setRating(star)} className="hover:text-primary hover:scale-110 transition-all focus:text-primary">
                                <Star className={cn("h-7 w-7 transition-colors", rating >= star ? 'text-primary fill-primary' : '')} />
                            </button>
                        ))}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 w-full mt-1">
                        <button className="px-3 py-1.5 rounded-full border border-border text-xs font-medium hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors text-muted-foreground bg-secondary">Polite</button>
                        <button className="px-3 py-1.5 rounded-full border border-border text-xs font-medium hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors text-muted-foreground bg-secondary">On Time</button>
                        <button className="px-3 py-1.5 rounded-full border border-border text-xs font-medium hover:bg-primary/10 hover:border-primary/50 hover:text-primary transition-colors text-muted-foreground bg-secondary">Clean</button>
                    </div>
                </div>
            </main>
            
            <footer className="fixed bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur-xl border-t border-border z-50">
                <div className="max-w-md mx-auto flex flex-col gap-3">
                    <Button onClick={() => router.push('/driver/dashboard')} className="w-full bg-primary hover:bg-red-600 text-white font-bold h-14 rounded-xl text-lg shadow-lg shadow-primary/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98]">
                        <span>Find Next Ride</span>
                        <ArrowRight />
                    </Button>
                    <button className="w-full bg-transparent text-muted-foreground text-sm font-medium py-2 hover:text-white transition-colors">
                        View Trip Details
                    </button>
                </div>
            </footer>
        </div>
    );
}

    