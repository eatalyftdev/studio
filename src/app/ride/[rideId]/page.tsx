
'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, onSnapshot, updateDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';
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
    pickupAddress: string;
    dropoffAddress: string;
    status: string;
    chatId: string;
    fare: number;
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
    photoUrl?: string; // Add this if you store agent photos
    phoneNumber?: string;
};

type Wallet = {
    balance: number;
};

export default function RideStatusPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [ride, setRide] = useState<Ride | null>(null);
    const [driver, setDriver] = useState<Driver | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [showCancel, setShowCancel] = useState(false);
    
    const walletRef = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return doc(firestore, 'wallets', user.uid);
    }, [firestore, user]);

    const { data: walletData, isLoading: isWalletLoading } = useDoc<Wallet>(walletRef);


    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');
    const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');

    useEffect(() => {
        if (!user || !firestore || !rideId) return;

        setIsLoading(true);

        const rideRef = doc(firestore, `rides`, rideId);
        
        const unsubscribe = onSnapshot(rideRef, async (rideSnap) => {
            if (!rideSnap.exists()) {
                // If not in top-level, check user's subcollection (for just-created rides)
                 const userRideRef = doc(firestore, `users/${user.uid}/rides`, rideId);
                 const userRideSnap = await getDoc(userRideRef);
                 if (!userRideSnap.exists()) {
                    console.error("Ride not found");
                    setIsLoading(false);
                    return;
                 }
                 handleRideUpdate(userRideSnap.data() as Ride);
            } else {
                handleRideUpdate(rideSnap.data() as Ride);
            }
        }, (error) => {
            console.error("Error listening to ride document:", error);
            setIsLoading(false);
        });
        
        const handleRideUpdate = async (rideData: Ride) => {
             setRide(rideData);

            if (rideData.driverId && (!driver || driver.id !== rideData.driverId)) {
                const driverRef = doc(firestore, 'drivers', rideData.driverId);
                const driverSnap = await getDoc(driverRef);
                if (driverSnap.exists()) {
                    setDriver(driverSnap.data() as Driver);
                }
            } else if (!rideData.driverId) {
                setDriver(null);
            }
            
            if (rideData.status === 'completed' || rideData.status === 'cancelled') {
                router.push(`/ride/${rideId}/complete`);
            }
            
            setIsLoading(false);
        };

        return () => unsubscribe();

    }, [user, firestore, rideId, driver, router]);

    // Effect for the cancellation timeout
    useEffect(() => {
        let timeout: NodeJS.Timeout;
        // Start timer only when we are searching for a driver (!driver)
        if (!driver && !isLoading) {
            timeout = setTimeout(() => {
                setShowCancel(true);
            }, 120000); // 2 minutes
        }

        // Cleanup timer if a driver is found or component unmounts
        return () => clearTimeout(timeout);
    }, [driver, isLoading]);
    
    const handleCancelSearch = async () => {
        if (!ride) return;
        const rideRef = doc(firestore, 'rides', ride.id);
        try {
            await updateDoc(rideRef, { status: 'cancelled' });
            router.push('/dashboard');
        } catch (error) {
            console.error("Failed to cancel ride:", error);
        }
    };

    const handleWhatsAppBooking = async () => {
        if (!ride || !firestore || !walletRef || !user) return;

        if ((walletData?.balance ?? 0) < ride.fare) {
            toast({
                variant: 'destructive',
                title: 'Insufficient Balance',
                description: 'Please top up your wallet before booking via WhatsApp.',
            });
            return;
        }

        const batch = writeBatch(firestore);

        // 1. Update ride status in the top-level collection
        const rideRef = doc(firestore, 'rides', ride.id);
        batch.update(rideRef, { status: 'booked_via_whatsapp' });
        
        // 2. Deduct from wallet
        const newBalance = (walletData?.balance ?? 0) - ride.fare;
        batch.update(walletRef, { balance: newBalance });

        // 3. Create transaction log in the user's subcollection
        const transactionRef = doc(collection(firestore, 'users', user.uid, 'transactions'));
        batch.set(transactionRef, {
            id: transactionRef.id,
            userId: user.uid,
            amount: ride.fare,
            type: 'debit',
            status: 'completed',
            serviceType: 'ride',
            serviceId: ride.id,
            details: `WhatsApp booking for ride to ${ride.dropoffAddress.split(',')[0]}`,
            transactionDate: serverTimestamp(),
        });
        
        try {
            await batch.commit();

            toast({
                title: 'Payment Successful',
                description: `₣${ride.fare} has been deducted. Opening WhatsApp...`,
            });
            
            const companyPhone = '237676998732';
            const message = encodeURIComponent(
    `Hello Eatalyft, I've confirmed a ride booking.

From: ${ride.pickupAddress}
To: ${ride.dropoffAddress}
Fare: ₣${ride.fare.toFixed(2)} (Paid via Wallet)
Ride ID: ${ride.id}`
            );
            const whatsappUrl = `https://wa.me/${companyPhone}?text=${message}`;
            window.open(whatsappUrl, '_blank');
            router.push('/dashboard');

        } catch (error) {
            console.error('WhatsApp booking transaction failed:', error);
            toast({
                variant: 'destructive',
                title: 'Booking Failed',
                description: 'Could not process the payment. Please try again.',
            });
        }
    };
    

    if (isUserLoading || isLoading || isWalletLoading) {
        return <LoadingSpinner />;
    }
    
    if (!ride || !driver) {
         return (
            <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background/90 backdrop-blur-sm">
                <div className="w-full max-w-md flex flex-col items-center space-y-4 text-center p-4">
                    <div className="w-24 h-24 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <h2 className="text-3xl font-bold text-white mt-6">Looking for Drivers</h2>
                    <p className="text-muted-foreground">Please wait a moment while we connect you with a nearby driver.</p>
                     {showCancel && (
                        <div className="mt-8 flex flex-col gap-2 w-full">
                             <p className="text-sm text-amber-400">It's taking longer than usual to find a driver.</p>
                             <Button onClick={handleWhatsAppBooking} variant="secondary" className="bg-green-500 hover:bg-green-600 text-white">
                                Book via WhatsApp
                             </Button>
                             <Button onClick={handleCancelSearch} variant="destructive">
                                Cancel Search
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        )
    }

    // Fallback data if driver isn't assigned yet
    const displayDriverName = driver ? `${driver.firstName} ${driver.lastName?.charAt(0)}.` : "Assigning...";
    const displayVehicle = driver ? `${driver.vehicleDetails.color} ${driver.vehicleDetails.model}` : 'Finding match...';
    const displayLicense = driver ? `${driver.vehicleDetails.licensePlate}` : '';
    const displayRating = driver ? driver.rating : 'N/A';
    
    return (
        <div className="bg-background-dark font-display antialiased min-h-screen flex flex-col overflow-hidden relative group/design-root">
             {/* Top Navigation Overlay */}
            <div className="absolute top-0 left-0 right-0 z-20 pt-2 px-4">
                <div className="flex items-center justify-between p-2 rounded-full bg-[#231010]/90 backdrop-blur-md shadow-lg border border-[#683131]/30">
                    <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-white text-lg font-bold tracking-[-0.015em]">LyftGo</h2>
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
                        4 min
                    </div>
                     <div className="bg-white p-1 rounded-full shadow-xl relative">
                        <div className="w-12 h-12 bg-gray-200 rounded-full bg-cover bg-center" style={{backgroundImage: `url('${driver?.photoUrl || driverPortrait?.imageUrl}')`}}></div>
                        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-primary rotate-45 transform origin-center"></div>
                    </div>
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
                            <h1 className="text-white tracking-tight text-2xl font-bold uppercase leading-tight">
                                {ride.status === 'accepted' ? 'Driver on the way' : 'Finding Driver'}
                            </h1>
                        </div>
                        <p className="text-[#cb9090] text-sm font-medium">Your driver is on the way</p>
                    </div>

                    <div className="flex flex-col gap-4 rounded-xl border border-[#683131] bg-[#2a1313] p-4 shadow-lg mb-6">
                        <div className="flex items-center gap-4">
                             <Avatar className="h-16 w-16 rounded-full border-2 border-[#683131]">
                                <AvatarImage src={driver?.photoUrl || driverPortrait?.imageUrl} />
                                <AvatarFallback>{displayDriverName.charAt(0)}</AvatarFallback>
                             </Avatar>
                            <div className="flex flex-col flex-1 justify-center overflow-hidden">
                                <div className="flex justify-between items-start">
                                    <p className="text-white text-lg font-bold leading-tight tracking-[-0.015em] truncate">{displayDriverName}</p>
                                     <div className="flex items-center text-xs font-bold text-yellow-500 bg-yellow-500/10 px-1.5 py-0.5 rounded">
                                        <Star className="text-yellow-500 text-[14px] mr-1 fill-current" />
                                        {displayRating}
                                    </div>
                                </div>
                                <p className="text-[#cb9090] text-sm font-normal leading-normal mt-0.5">{displayVehicle}</p>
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
                        <Button asChild variant="outline" className="relative flex flex-col items-center justify-center gap-1 h-[72px] rounded-xl border-[#683131] bg-[#231010] hover:bg-[#2f1616] transition active:scale-95 group">
                           <Link href={`/chat/${ride.chatId}`}>
                             <MessageSquare className="text-white group-hover:text-primary transition-colors" />
                             <span className="text-white text-xs font-bold uppercase tracking-wider">Chat</span>
                             <span className="absolute top-3 right-8 flex h-2.5 w-2.5">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
                            </span>
                           </Link>
                        </Button>
                        <Button asChild className="flex flex-col items-center justify-center gap-1 h-[72px] rounded-xl">
                            <a href={`tel:${driver?.phoneNumber || ''}`}>
                                <Phone className="text-[28px]" />
                                <span className="text-xs font-bold uppercase tracking-wider leading-none">Call Driver</span>
                            </a>
                        </Button>
                    </div>

                    <div className="flex justify-center gap-6 mt-5 opacity-60">
                        <Button variant="ghost" className="text-[#cb9090] text-xs font-bold hover:text-white transition flex items-center gap-1.5">
                            <Share className="h-4 w-4"/> Share Status
                        </Button>
                        <div className="w-px h-4 bg-[#683131]"></div>
                        <Button onClick={handleCancelSearch} variant="ghost" className="text-[#cb9090] text-xs font-bold hover:text-white transition flex items-center gap-1.5">
                            <X className="h-4 w-4"/> Cancel Ride
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
