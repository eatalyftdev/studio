'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Bell, CheckCircle, Clock, MessageSquare, Phone, X, Share, Star } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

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
    paymentStatus?: string;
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
    const [isCancelling, setIsCancelling] = useState(false);
    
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
            if (rideSnap.exists()) {
                handleRideUpdate(rideSnap.data() as Ride);
            } else {
                setIsLoading(false);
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

    useEffect(() => {
        let timeout: NodeJS.Timeout;
        if (!driver && !isLoading) {
            timeout = setTimeout(() => {
                setShowCancel(true);
            }, 120000); 
        }
        return () => clearTimeout(timeout);
    }, [driver, isLoading]);
    
    const handleCancelSearch = async () => {
        if (!ride) return;
        setIsCancelling(true);
        try {
            const result = await cancelMissionAndRefund({
                missionId: ride.id,
                missionType: 'Ride',
                reason: 'User cancelled search'
            });

            if (result.success) {
                toast({ title: "Mission Terminated", description: "Your fare has been returned to your wallet." });
                router.push('/dashboard');
            } else {
                throw new Error(result.error);
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Cancellation Failed", description: error.message });
        } finally {
            setIsCancelling(false);
        }
    };

    const handleWhatsAppBooking = async () => {
        if (!ride || !firestore || !user) return;
    
        try {
            const rideRef = doc(firestore, 'rides', ride.id);
            await updateDoc(rideRef, { status: 'booked_via_whatsapp' });
    
            toast({
                title: 'Opening WhatsApp',
                description: `Please send the pre-filled message to confirm your booking.`,
            });
            
            const companyPhone = '237676998732';
            const message = encodeURIComponent(
                `Hello Eatalyft, I'd like to confirm a ride booking.\n\nFrom: ${ride.pickupAddress}\nTo: ${ride.dropoffAddress}\nFare: ₣${ride.fare.toFixed(2)}\nRide ID: ${ride.id}`
            );
            const whatsappUrl = `https://wa.me/${companyPhone}?text=${message}`;
            window.open(whatsappUrl, '_blank');
            router.push('/dashboard');
    
        } catch (error) {
            console.error('WhatsApp booking update failed:', error);
            toast({
                variant: 'destructive',
                title: 'Booking Failed',
                description: 'Could not update ride status. Please try again.',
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
                    <h2 className="text-3xl font-bold text-white mt-6 uppercase tracking-tighter">Connecting Pilot</h2>
                    <p className="text-muted-foreground uppercase text-[10px] font-bold tracking-widest">Scanning Horizon Nodes...</p>
                     {(showCancel || ride?.status === 'searching' || ride?.status === 'pending_payment') && (
                        <div className="mt-8 flex flex-col gap-2 w-full max-w-xs">
                             <p className="text-[10px] text-amber-400 font-bold uppercase tracking-widest mb-2">High demand in your cluster</p>
                             <Button onClick={handleWhatsAppBooking} variant="secondary" className="h-14 rounded-xl bg-green-500 hover:bg-green-600 text-white font-black uppercase tracking-widest text-xs">
                                Book via WhatsApp
                             </Button>
                             <Button onClick={handleCancelSearch} disabled={isCancelling} variant="destructive" className="h-14 rounded-xl font-black uppercase tracking-widest text-xs">
                                {isCancelling ? 'Processing Refund...' : 'Cancel & Refund'}
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        )
    }

    const displayDriverName = driver ? `${driver.firstName} ${driver.lastName?.charAt(0)}.` : "Assigning...";
    const displayVehicle = driver ? `${driver.vehicleDetails.color} ${driver.vehicleDetails.model}` : 'Finding match...';
    
    return (
        <div className="bg-background-dark font-display antialiased min-h-screen flex flex-col overflow-hidden relative group/design-root">
            <div className="absolute top-0 left-0 right-0 z-20 pt-12 px-4 pb-4">
                <div className="flex items-center justify-between p-2 rounded-full bg-[#231010]/90 backdrop-blur-md shadow-lg border border-[#683131]/30">
                    <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-white text-lg font-bold tracking-[-0.015em] uppercase">LyftGo</h2>
                    <Button variant="ghost" className="flex items-center justify-center px-4 h-10 rounded-full hover:bg-white/10 transition">
                        <p className="text-[#cb9090] text-sm font-bold tracking-[0.015em]">Help</p>
                    </Button>
                </div>
            </div>

            <div className="relative w-full h-[45vh] shrink-0">
                {mapBgImage && (
                    <div className="w-full h-full bg-[#1a0c0c] bg-center bg-cover opacity-80" style={{backgroundImage: `url('${mapBgImage.imageUrl}')`}} data-ai-hint={mapBgImage.imageHint}></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-[#231010]/30 via-transparent to-[#231010]"></div>
                <div className="absolute bottom-1/3 left-1/2 -translate-x-1/2 flex flex-col items-center">
                    <div className="bg-primary text-white px-3 py-1 rounded-full text-xs font-bold shadow-[0_0_15px_rgba(242,13,13,0.5)] mb-2 animate-[bounce_2s_infinite]">
                        4 min
                    </div>
                     <div className="bg-white p-1 rounded-full shadow-xl relative">
                        <Avatar className="size-12 border-2 border-background">
                            <AvatarImage src={driver?.photoUrl || driverPortrait?.imageUrl} />
                            <AvatarFallback>{displayDriverName.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-primary rotate-45 transform origin-center"></div>
                    </div>
                </div>
            </div>

            <div className="flex-1 bg-[#231010] relative z-10 -mt-10 rounded-t-[32px] border-t border-[#683131] shadow-[0_-8px_30px_rgba(0,0,0,0.6)] flex flex-col">
                <div className="w-full flex justify-center pt-4 pb-2">
                    <div className="w-12 h-1 bg-[#683131] rounded-full"></div>
                </div>
                <div className="px-5 pt-2 pb-6 flex flex-col h-full justify-between">
                    <div className="text-center mb-5">
                        <div className="inline-flex items-center justify-center gap-2 mb-1">
                            <CheckCircle className="text-primary text-[28px] animate-pulse" />
                            <h1 className="text-white tracking-tight text-2xl font-bold uppercase leading-tight">
                                Driver en route
                            </h1>
                        </div>
                        <p className="text-[#cb9090] text-sm font-medium">Your pilot is on the way</p>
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
                                        {driver.rating}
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
                           </Link>
                        </Button>
                        <Button asChild className="flex flex-col items-center justify-center gap-1 h-[72px] rounded-xl">
                            <a href={`tel:${driver?.phoneNumber || ''}`}>
                                <Phone className="text-[28px]" />
                                <span className="text-xs font-bold uppercase tracking-wider leading-none">Call Pilot</span>
                            </a>
                        </Button>
                    </div>

                    <div className="flex justify-center gap-6 mt-5 opacity-60">
                        <Button variant="ghost" className="text-[#cb9090] text-xs font-bold hover:text-white transition flex items-center gap-1.5" onClick={handleShare}>
                            <Share className="h-4 w-4"/> Share Status
                        </Button>
                        <div className="w-px h-4 bg-[#683131]"></div>
                        <Button onClick={handleCancelSearch} disabled={isCancelling} variant="ghost" className="text-[#cb9090] text-xs font-bold hover:text-white transition flex items-center gap-1.5">
                            <X className="h-4 w-4"/> {isCancelling ? 'Processing...' : 'Cancel Ride'}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function handleShare() {
    if (typeof window !== 'undefined' && navigator.share) {
        navigator.share({
            title: 'My Eatalyft Ride',
            text: 'Track my ride live on Eatalyft.',
            url: window.location.href,
        }).catch(console.error);
    }
}
