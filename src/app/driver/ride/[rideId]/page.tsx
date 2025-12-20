
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc, setDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, HelpCircle, Share, X, Star, MapPin, Clock, MessageSquare, Phone, CheckCircle } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';

// Define types based on your data structure
type Ride = {
    id: string;
    userId: string;
    driverId: string;
    pickupLocation: string;
    dropoffLocation: string;
    status: string;
    chatId: string;
    fare: number;
};

// Simplified User type for this page
type RideUser = {
    id: string;
    firstName: string;
    lastName: string;
    rating?: number; // User rating might not exist, optional
    photoURL?: string;
    phoneNumber?: string;
};

export default function DriverRidePage() {
    const { user: driverUser, isUserLoading: isDriverLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [ride, setRide] = useState<Ride | null>(null);
    const [rideUser, setRideUser] = useState<RideUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isCompleting, setIsCompleting] = useState(false);

    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');
    const userPortrait = PlaceHolderImages.find(p => p.id === 'user-portrait'); 

    const [rideRefPath, setRideRefPath] = useState<{userId: string, rideId: string} | null>(null);

    useEffect(() => {
        if (!driverUser || !firestore || !rideId) return;

        const fetchRideAndUser = async () => {
            setIsLoading(true);
            try {
                // This is a simplification. A real app might query a top-level 'rides' collection
                // where driverId matches. For now, we need to find the user subcollection.
                // This is a placeholder for a more robust ride-finding mechanism.
                const querySnapshot = await getDoc(doc(firestore, `rides/${rideId}`));
                
                let rideData: Ride;
                let userId: string;

                if (querySnapshot.exists()) {
                    rideData = querySnapshot.data() as Ride;
                    userId = rideData.userId;
                } else {
                     toast({ variant: 'destructive', title: 'Ride not found' });
                     router.push('/driver/dashboard');
                     return;
                }
                
                setRide(rideData);
                setRideRefPath({ userId: userId, rideId: rideData.id });

                if (rideData.userId) {
                    const userRef = doc(firestore, 'users', rideData.userId);
                    const userSnap = await getDoc(userRef);
                    if (userSnap.exists()) {
                        setRideUser(userSnap.data() as RideUser);
                    }
                }
            } catch (error) {
                console.error("Error fetching ride/user data:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchRideAndUser();

    }, [driverUser, firestore, rideId, router, toast]);

    const handleCompleteRide = async () => {
        if (!rideRefPath || !firestore) return;
        setIsCompleting(true);
        try {
            const userRideRef = doc(firestore, 'users', rideRefPath.userId, 'rides', rideRefPath.rideId);
            
            // 1. Update the ride status in the user's subcollection
            await updateDoc(userRideRef, { status: 'completed' });
            
            // 2. Get the final ride data to copy it
            const finalRideSnap = await getDoc(userRideRef);
            if (finalRideSnap.exists()) {
                const finalRideData = finalRideSnap.data();
                
                // 3. Create a copy in the top-level /rides collection
                const topLevelRideRef = doc(firestore, 'rides', rideRefPath.rideId);
                await setDoc(topLevelRideRef, finalRideData, { merge: true });
            }

            toast({ title: 'Ride Completed!', description: 'Please rate your passenger.' });
            router.push(`/driver/ride/${rideId}/complete`);
        } catch (error: any) {
            console.error("Error completing ride:", error);
            toast({ variant: 'destructive', title: 'Error', description: `Could not complete the ride: ${error.message}`});
        } finally {
            setIsCompleting(false);
        }
    };
    

    if (isDriverLoading || isLoading) {
        return <LoadingSpinner />;
    }
    
    if (!ride) {
        return (
             <div className="flex flex-col items-center justify-center min-h-screen text-center p-4">
                <p className="text-destructive text-lg">Could not load ride details.</p>
                <Button onClick={() => router.push('/driver/dashboard')} className="mt-4">
                    Go to Dashboard
                </Button>
            </div>
        )
    }

    const displayUserName = rideUser ? `${rideUser.firstName} ${rideUser.lastName?.charAt(0)}.` : "User";
    const displayUserInitials = rideUser ? `${rideUser.firstName?.charAt(0)}${rideUser.lastName?.charAt(0)}` : "U";


    return (
        <div className="bg-background-dark font-display antialiased min-h-screen flex flex-col overflow-hidden relative group/design-root">
             {/* Top Navigation Overlay */}
            <div className="absolute top-0 left-0 right-0 z-20 pt-2 px-4">
                <div className="flex items-center justify-between p-2 rounded-full bg-[#231010]/90 backdrop-blur-md shadow-lg border border-[#683131]/30">
                    <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-white text-lg font-bold tracking-[-0.015em]">ACTIVE RIDE</h2>
                    <Button variant="ghost" className="flex items-center justify-center px-4 h-10 rounded-full hover:bg-white/10 transition">
                        <p className="text-[#cb9090] text-sm font-bold tracking-[0.015em]">Help</p>
                    </Button>
                </div>
            </div>

            {/* Map Area */}
            <div className="relative w-full h-[45vh] shrink-0">
                {mapBgImage && (
                    <div className="w-full h-full bg-[#1a0c0c] bg-center bg-cover opacity-80" style={{backgroundImage: `url('${mapBgImage.imageUrl}')`}} data-ai-hint={mapBgImage.imageHint}></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-[#231010]/30 via-transparent to-[#231010]"></div>
                 {/* Dynamic Map Elements */}
                <div className="absolute bottom-1/3 left-1/2 -translate-x-1/2 flex flex-col items-center">
                    <div className="bg-primary text-white px-3 py-1 rounded-full text-xs font-bold shadow-[0_0_15px_rgba(242,13,13,0.5)] mb-2 animate-[bounce_2s_infinite]">
                        Pickup: 4 min
                    </div>
                     <Avatar className="h-14 w-14 border-2 border-white shadow-xl">
                        <AvatarImage src={rideUser?.photoURL || userPortrait?.imageUrl} />
                        <AvatarFallback>{displayUserInitials}</AvatarFallback>
                    </Avatar>
                </div>
            </div>

            {/* Bottom Action Sheet */}
            <div className="flex-1 bg-[#231010] relative z-10 -mt-10 rounded-t-[32px] border-t border-[#683131] shadow-[0_-8px_30px_rgba(0,0,0,0.6)] flex flex-col">
                <div className="w-full flex justify-center pt-4 pb-2">
                    <div className="w-12 h-1 bg-[#683131] rounded-full"></div>
                </div>
                <div className="px-5 pt-2 pb-6 flex flex-col h-full justify-between">
                    <div className="text-center mb-5">
                        <div className="inline-flex items-center justify-center gap-2 mb-1">
                            <CheckCircle className="text-primary text-[28px] animate-pulse" />
                             <h1 className="text-white tracking-tight text-2xl font-bold uppercase leading-tight">{ride.status === 'in_progress' ? 'EN ROUTE TO DESTINATION' : 'HEADING TO USER'}</h1>
                        </div>
                        <p className="text-[#cb9090] text-sm font-medium">Picking up {displayUserName}</p>
                    </div>

                    <div className="flex flex-col gap-4 rounded-xl border border-[#683131] bg-[#2a1313] p-4 shadow-lg mb-6">
                        <div className="flex items-center gap-4">
                             <Avatar className="h-16 w-16 rounded-full border-2 border-[#683131]">
                                <AvatarImage src={rideUser?.photoURL || userPortrait?.imageUrl} />
                                <AvatarFallback>{displayUserInitials}</AvatarFallback>
                             </Avatar>
                            <div className="flex flex-col flex-1 justify-center overflow-hidden">
                                <div className="flex justify-between items-start">
                                    <p className="text-white text-lg font-bold leading-tight tracking-[-0.015em] truncate">{displayUserName}</p>
                                     <div className="flex items-center text-xs font-bold text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded">
                                        <Star className="text-yellow-500 text-[14px] mr-1 fill-current" />
                                        {rideUser?.rating || 'N/A'}
                                    </div>
                                </div>
                                <p className="text-[#cb9090] text-sm font-normal leading-normal mt-0.5">Pickup: {ride.pickupLocation}</p>
                            </div>
                        </div>
                        <div className="h-px bg-[#683131]/50 w-full"></div>
                         <div className="flex justify-between items-center px-1">
                            <div className="flex items-center gap-2">
                                <Clock className="text-[#cb9090] text-xl" />
                                <p className="text-white text-sm font-bold">Arriving in <span className="text-primary text-base">4 min</span></p>
                            </div>
                            <div className="flex items-center gap-2">
                                <MapPin className="text-[#cb9090] text-xl" />
                                <p className="text-[#cb9090] text-sm truncate max-w-[120px]">2.4 km away</p>
                            </div>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 mt-auto">
                        <Button asChild variant="outline" className="relative flex items-center justify-center gap-2 h-16 rounded-xl border-[#683131] bg-[#231010] hover:bg-[#2f1616] group">
                           <Link href={`/chat/${ride.chatId}`}>
                             <MessageSquare className="text-white group-hover:text-primary transition-colors h-6 w-6" />
                             <span className="text-white text-sm font-bold uppercase tracking-wider">Chat</span>
                           </Link>
                        </Button>
                        <Button onClick={handleCompleteRide} disabled={isCompleting} className="flex items-center justify-center gap-3 h-16 rounded-xl">
                            <CheckCircle className="text-2xl h-7 w-7" />
                            <span className="text-base font-bold uppercase tracking-wider leading-none">{isCompleting ? 'Completing...' : 'Complete Ride'}</span>
                        </Button>
                    </div>

                    <div className="flex justify-center gap-6 mt-5 opacity-60">
                        <Button variant="ghost" className="text-[#cb9090] text-xs font-bold hover:text-white transition flex items-center gap-1.5">
                            <Share className="h-4 w-4"/> Share Status
                        </Button>
                        <div className="w-px h-4 bg-[#683131]"></div>
                        <Button variant="ghost" className="text-[#cb9090] text-xs font-bold hover:text-white transition flex items-center gap-1.5">
                            <X className="h-4 w-4"/> Cancel Ride
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
