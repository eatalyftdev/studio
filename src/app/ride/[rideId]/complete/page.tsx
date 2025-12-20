
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { X, Share, Star, Check } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

// Define types based on your data structure
type Ride = {
    id: string;
    userId: string;
    driverId: string;
    pickupLocation: string;
    dropoffLocation: string;
    status: string;
    fare: number;
    distance?: number;
    duration?: number;
    paymentMethod: 'wallet' | 'cash' | 'card';
};

type Driver = {
    id: string;
    firstName: string;
    lastName: string;
    rating: number;
    vehicleDetails: {
        model: string;
        color: string;
        licensePlate: string;
    };
    photoUrl?: string;
};

const feedbackTags = ["Clean Car", "Good Conversation", "Safe Driving", "Cool Music"];
const tipAmounts = [1, 3, 5, 10];

export default function RideCompletePage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [ride, setRide] = useState<Ride | null>(null);
    const [driver, setDriver] = useState<Driver | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    
    const [rating, setRating] = useState(4);
    const [selectedTip, setSelectedTip] = useState(3);
    const [selectedFeedback, setSelectedFeedback] = useState<string[]>(["Good Conversation"]);

    const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

    useEffect(() => {
        if (!user || !firestore || !rideId) return;

        const fetchRideAndDriver = async () => {
            setIsLoading(true);
            try {
                // The ride is now in the top-level 'rides' collection
                const rideRef = doc(firestore, 'rides', rideId);
                const rideSnap = await getDoc(rideRef);

                if (!rideSnap.exists()) {
                    console.error("Ride not found");
                    setIsLoading(false);
                    return;
                }
                
                const rideData = { id: rideSnap.id, ...rideSnap.data() } as Ride;
                setRide(rideData);

                if (rideData.driverId) {
                    const driverRef = doc(firestore, 'drivers', rideData.driverId);
                    const driverSnap = await getDoc(driverRef);
                    if (driverSnap.exists()) {
                        setDriver({ id: driverSnap.id, ...driverSnap.data() } as Driver);
                    }
                }
            } catch (error) {
                console.error("Error fetching ride/driver data:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchRideAndDriver();

    }, [user, firestore, rideId]);

    const handleSubmit = async () => {
        if (!ride || !firestore || !user) {
            toast({ title: "Error", description: "Could not submit feedback.", variant: "destructive" });
            return;
        }

        try {
            const rideRef = doc(firestore, 'rides', ride.id);
            await updateDoc(rideRef, {
                rating: rating,
                tip: selectedTip,
                feedbackTags: selectedFeedback,
            });

            toast({ title: "Feedback Submitted", description: "Thank you for riding with Eatalyft!" });
            router.push('/dashboard');
        } catch (error) {
            console.error("Error submitting feedback:", error);
            toast({ title: "Submission Failed", description: "An error occurred.", variant: "destructive" });
        }
    };
    
    if (isUserLoading || isLoading) {
        return <LoadingSpinner />;
    }

    if (!ride) {
        return (
             <div className="flex flex-col items-center justify-center min-h-screen text-center p-4">
                <p className="text-destructive text-lg">Could not load ride details.</p>
                <Button onClick={() => router.push('/dashboard')} className="mt-4">
                    Go to Dashboard
                </Button>
            </div>
        )
    }

    const displayDriverName = driver ? `${driver.firstName} ${driver.lastName?.charAt(0)}.` : "Your Driver";
    const vehicleName = driver ? driver.vehicleDetails.model : 'Car';
    const licensePlate = driver ? driver.vehicleDetails.licensePlate : '';
    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');

    if (ride.paymentMethod === 'cash') {
        return (
            <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden max-w-md mx-auto shadow-2xl items-center justify-center text-center p-6">
                <header className="absolute top-0 left-0 right-0 flex items-center p-6 justify-end sticky z-10">
                    <Button variant="secondary" size="icon" className="rounded-full" onClick={() => router.push('/dashboard')}>
                        <X />
                    </Button>
                </header>
                <CheckCircle className="text-green-500 h-24 w-24 mb-6"/>
                <h1 className="text-3xl font-bold">Ride Complete</h1>
                <p className="text-muted-foreground mt-2 mb-6">Your cash payment has been completed. Thank you for riding with EATALYFT!</p>
                <div className="bg-card p-4 rounded-xl w-full border">
                    <p className="text-sm text-muted-foreground">Amount Paid</p>
                    <p className="text-3xl font-bold text-primary">₣{ride.fare.toFixed(2)}</p>
                </div>
                 <Button onClick={handleSubmit} className="w-full mt-8 rounded-xl bg-primary py-4 h-auto text-center font-bold text-white shadow-xl shadow-primary/30 transition hover:bg-red-600 active:scale-[0.98]">
                    Rate Your Driver
                </Button>
            </div>
        );
    }

    return (
        <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden max-w-md mx-auto shadow-2xl">
            <header className="flex items-center p-6 justify-between sticky top-0 z-10 bg-background/95 backdrop-blur-md">
                <Button variant="secondary" size="icon" className="rounded-full" onClick={() => router.push('/dashboard')}>
                    <X />
                </Button>
                <h1 className="text-xl font-bold leading-tight tracking-tight uppercase">Destination Reached</h1>
                <Button variant="secondary" size="icon" className="rounded-full">
                    <Share />
                </Button>
            </header>

            <main className="flex-1 px-5 pb-32 flex flex-col gap-6 overflow-y-auto no-scrollbar">
                <section className="flex flex-col items-center pt-4">
                    <div className="relative mb-4">
                        <Avatar className="h-28 w-28 border-4 border-primary p-1 bg-surface-dark">
                            <AvatarImage src={driver?.photoUrl || driverPortrait?.imageUrl} alt={displayDriverName} />
                             <AvatarFallback>{displayDriverName.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="absolute bottom-0 right-0 flex items-center justify-center bg-primary text-white text-xs font-bold px-2 py-1 rounded-full shadow-lg border-2 border-background">
                            {driver?.rating.toFixed(1) || '4.9'} <Star className="text-[14px] ml-0.5 fill-current"/>
                        </div>
                    </div>
                    <h2 className="text-2xl font-bold text-center">Driven by {driver?.firstName || 'Alex'}</h2>
                    <p className="text-muted-foreground text-sm mt-1 text-center">{vehicleName} • <span className="font-mono text-primary">{licensePlate}</span></p>
                </section>

                <section className="grid grid-cols-3 gap-3">
                    <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-card p-4 shadow-sm border border-border">
                        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">Total</p>
                        <p className="text-primary tracking-tight text-xl font-bold">₣{ride.fare.toFixed(2)}</p>
                    </div>
                    <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-card p-4 shadow-sm border border-border">
                        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">Distance</p>
                        <p className="text-foreground tracking-tight text-xl font-bold">{ride.distance || '12.4'} <span className="text-sm font-normal text-gray-500">km</span></p>
                    </div>
                    <div className="flex flex-col items-center justify-center gap-1 rounded-xl bg-card p-4 shadow-sm border border-border">
                        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">Time</p>
                        <p className="text-foreground tracking-tight text-xl font-bold">{ride.duration || '28'} <span className="text-sm font-normal text-gray-500">min</span></p>
                    </div>
                </section>

                <section className="flex flex-col gap-4 mt-2">
                    <h3 className="text-lg font-bold text-center">How was your ride?</h3>
                    <div className="flex justify-center gap-2">
                        {[1, 2, 3, 4, 5].map(star => (
                             <button key={star} onClick={() => setRating(star)} className="group p-2 focus:outline-none">
                                <Star className={cn("text-4xl transition-colors group-hover:text-primary", rating >= star ? "text-primary fill-primary" : "text-gray-600")} />
                            </button>
                        ))}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 px-4">
                        {feedbackTags.map(tag => (
                             <button key={tag} onClick={() => handleFeedbackToggle(tag)} className={cn("rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-muted-foreground hover:border-primary hover:text-primary transition", selectedFeedback.includes(tag) && "border-primary bg-primary/10 text-primary")}>
                                {tag}
                            </button>
                        ))}
                    </div>
                </section>

                 <section className="mt-4">
                    <div className="flex items-center justify-between mb-3 px-1">
                        <p className="font-bold text-sm uppercase tracking-wide text-muted-foreground">Add a Tip</p>
                        <p className="text-xs text-primary font-medium cursor-pointer">Enter custom amount</p>
                    </div>
                    <div className="grid grid-cols-4 gap-3">
                        {tipAmounts.map(amount => (
                             <button key={amount} onClick={() => setSelectedTip(amount)} className={cn("flex flex-col items-center justify-center py-3 rounded-lg bg-card border border-border hover:border-primary transition group", selectedTip === amount && "border-primary transform scale-105 shadow-lg shadow-primary/20 bg-primary text-primary-foreground")}>
                                <span className={cn("text-sm font-bold group-hover:text-primary", selectedTip === amount && "text-primary-foreground")}>₣{amount}</span>
                            </button>
                        ))}
                    </div>
                </section>

                 <section className="mt-4 rounded-xl bg-card p-4 border border-border/50">
                    <div className="flex items-start gap-4">
                        <div className="flex flex-col items-center gap-1 pt-1">
                            <div className="size-2.5 rounded-full bg-gray-600"></div>
                            <div className="w-0.5 h-8 bg-border"></div>
                            <div className="size-2.5 rounded-full bg-primary ring-4 ring-primary/20"></div>
                        </div>
                        <div className="flex-1 space-y-4">
                            <div>
                                <p className="text-xs text-muted-foreground mb-0.5">Pickup • {new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                                <p className="text-sm font-medium text-foreground">{ride.pickupLocation}</p>
                            </div>
                            <div>
                                <p className="text-xs text-muted-foreground mb-0.5">Drop-off • {new Date(new Date().getTime() + (ride.duration || 28) * 60000).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                                <p className="text-sm font-medium text-foreground">{ride.dropoffLocation}</p>
                            </div>
                        </div>
                         {mapBgImage && <div className="h-16 w-16 rounded-lg bg-cover bg-center overflow-hidden grayscale opacity-70" style={{backgroundImage: `url(${mapBgImage.imageUrl})`}}></div>}
                    </div>
                </section>
            </main>

            <div className="fixed bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-background via-background to-transparent pt-10 pb-6 px-5 max-w-md mx-auto">
                <Button onClick={handleSubmit} className="w-full rounded-xl bg-primary py-4 h-auto text-center font-bold text-white shadow-xl shadow-primary/30 transition hover:bg-red-600 active:scale-[0.98]">
                    Submit Rating
                </Button>
            </div>
        </div>
    );
}
