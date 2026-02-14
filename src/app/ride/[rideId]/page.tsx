
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, onSnapshot, getDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Bell, CheckCircle, Clock, MessageSquare, Phone, X, Share, Star, Navigation, Zap, MapPin, ShieldCheck, Car } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';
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
    const [isCancelling, setIsCancelling] = useState(false);

    const driverPortrait = PlaceHolderImages.find(p => p.id === 'driver-portrait');
    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');

    useEffect(() => {
        if (!user || !firestore || !rideId) return;

        const rideRef = doc(firestore, 'rides', rideId);
        
        const unsubscribe = onSnapshot(rideRef, async (rideSnap) => {
            if (rideSnap.exists()) {
                const rideData = rideSnap.data() as Ride;
                setRide(rideData);

                if (rideData.status === 'completed' || rideData.status === 'cancelled') {
                    router.push(`/ride/${rideId}/complete`);
                    return;
                }

                if (rideData.driverId && (!driver || driver.id !== rideData.driverId)) {
                    const dRef = doc(firestore, 'drivers', rideData.driverId);
                    const dSnap = await getDoc(dRef);
                    if (dSnap.exists()) {
                        setDriver({ id: dSnap.id, ...dSnap.data() } as Driver);
                    }
                } else if (!rideData.driverId) {
                    setDriver(null);
                }
                setIsLoading(false);
            } else {
                router.replace('/dashboard');
            }
        }, () => setIsLoading(false));

        return () => unsubscribe();
    }, [user, firestore, rideId, router]);

    const handleCancel = async () => {
        if (!ride) return;
        setIsCancelling(true);
        try {
            const result = await cancelMissionAndRefund({ missionId: ride.id, missionType: 'Ride' });
            if (result.success) {
                toast({ title: "Mission Terminated", description: "Funds returned to wallet node." });
                router.push('/dashboard');
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Protocol Failure", description: e.message });
        } finally {
            setIsCancelling(false);
        }
    };

    if (isUserLoading || isLoading) return <LoadingSpinner />;
    if (!ride) return null;

    // --- STATE 1: SEARCHING ---
    if (!driver || ride.status === 'searching') {
        return (
            <div className="flex h-screen flex-col bg-background text-foreground font-display overflow-hidden animate-in fade-in duration-1000 transition-colors">
                <header className="p-6 pt-12 flex justify-between items-center bg-gradient-to-b from-background via-background/80 to-transparent relative z-20">
                    <Button variant="ghost" size="icon" className="rounded-full bg-secondary/50" onClick={() => router.push('/dashboard')}>
                        <ArrowLeft />
                    </Button>
                    <div className="flex flex-col items-center">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Horizon Cluster</span>
                        <h1 className="text-sm font-black uppercase tracking-tighter">Searching for Pilot</h1>
                    </div>
                    <div className="size-10" />
                </header>

                <main className="flex-1 flex flex-col items-center justify-center p-8 relative">
                    <div className="absolute inset-0 z-0">
                        {mapBgImage && <Image src={mapBgImage.imageUrl} alt="" fill className="object-cover opacity-20 grayscale" />}
                        <div className="absolute inset-0 bg-radial-gradient(circle, transparent 0%, hsl(var(--background)) 80%)"></div>
                    </div>

                    <div className="relative z-10 flex flex-col items-center gap-12">
                        {/* Radar Animation */}
                        <div className="relative size-48">
                            <div className="absolute inset-0 rounded-full border-2 border-primary/20 animate-ping"></div>
                            <div className="absolute inset-4 rounded-full border-2 border-primary/40 animate-ping [animation-delay:0.5s]"></div>
                            <div className="absolute inset-8 rounded-full border-2 border-primary/60 animate-ping [animation-delay:1s]"></div>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="size-20 rounded-[1.5rem] bg-primary flex items-center justify-center shadow-[0_0_40px_rgba(242,13,13,0.6)] border-4 border-background relative overflow-hidden">
                                    <Car className="text-white size-10" />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
                                </div>
                            </div>
                        </div>

                        <div className="text-center space-y-3">
                            <h2 className="text-3xl font-black uppercase tracking-tighter">Syncing Protocol</h2>
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] leading-relaxed">Connecting your mission to the nearest available pilot...</p>
                        </div>
                    </div>
                </main>

                <footer className="p-8 bg-background/90 backdrop-blur-xl border-t border-border/50 relative z-20 space-y-6">
                    <div className="flex items-center justify-between p-5 rounded-[1.5rem] bg-secondary/30 border border-border/50 shadow-inner">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><Navigation size={20}/></div>
                            <div className="flex flex-col">
                                <span className="text-[10px] font-black text-muted-foreground uppercase">Destination Hub</span>
                                <p className="text-xs font-bold uppercase truncate max-w-[180px]">{ride.dropoffAddress}</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <span className="text-[10px] font-black text-muted-foreground uppercase">Reserved</span>
                            <p className="text-lg font-black text-primary">₣{(ride.fare || 0).toLocaleString()}</p>
                        </div>
                    </div>
                    <Button onClick={handleCancel} disabled={isCancelling} variant="outline" className="w-full h-14 rounded-2xl border-border bg-transparent text-muted-foreground font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white transition-all">
                        {isCancelling ? 'ABORTING...' : 'ABORT MISSION'}
                    </Button>
                </footer>
            </div>
        );
    }

    // --- STATE 2: MATCHED / EN ROUTE ---
    return (
        <div className="flex h-screen flex-col bg-background text-foreground font-display overflow-hidden animate-in fade-in duration-1000 transition-colors">
            <header className="absolute top-0 left-0 right-0 z-50 p-6 pt-12 flex justify-between items-center pointer-events-none">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 pointer-events-auto shadow-xl" onClick={() => router.push('/dashboard')}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col items-center">
                    <Badge className="bg-primary text-white border-none font-black text-[9px] uppercase px-3 py-1 shadow-2xl animate-pulse">Pilot Synchronized</Badge>
                </div>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-card/40 backdrop-blur-md border border-border/50 pointer-events-auto shadow-xl">
                    <Share size={18} />
                </Button>
            </header>

            <div className="flex-1 relative">
                {mapBgImage && <Image src={mapBgImage.imageUrl} alt="" fill className="object-cover opacity-40 grayscale-[0.5]" />}
                <div className="absolute inset-0 bg-gradient-to-b from-background/60 via-transparent to-background"></div>
                
                {/* Visual Position Node */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                    <div className="bg-primary text-white px-3 py-1 rounded-full text-[9px] font-black uppercase shadow-2xl mb-3 border border-white/20">4 MINS TO NODE</div>
                    <div className="relative">
                        <div className="absolute inset-0 bg-primary/20 rounded-full blur-2xl animate-pulse"></div>
                        <Avatar className="size-16 border-4 border-background shadow-2xl relative z-10">
                            <AvatarImage src={driver.photoUrl || driverPortrait?.imageUrl} className="object-cover" />
                            <AvatarFallback className="font-black bg-secondary text-primary">{driver.firstName[0]}</AvatarFallback>
                        </Avatar>
                    </div>
                </div>
            </div>

            <div className="relative z-30 bg-card border-t border-border/50 rounded-t-[3rem] shadow-[0_-20px_50px_rgba(0,0,0,0.1)] pb-10">
                <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mt-4 mb-6"></div>
                
                <div className="px-8 space-y-8">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-5">
                            <div className="relative">
                                <Avatar className="size-16 border-2 border-primary/20 p-0.5 shadow-xl">
                                    <AvatarImage src={driver.photoUrl || driverPortrait?.imageUrl} className="object-cover" />
                                    <AvatarFallback className="font-black text-xl bg-secondary text-primary">{driver.firstName[0]}</AvatarFallback>
                                </Avatar>
                                <div className="absolute -bottom-1 -right-1 size-6 bg-primary rounded-full border-4 border-card flex items-center justify-center shadow-lg">
                                    <ShieldCheck size={12} className="text-white" />
                                </div>
                            </div>
                            <div className="flex flex-col">
                                <div className="flex items-center gap-2">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">{driver.firstName}</h3>
                                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-1.5 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20">
                                        <Star size={10} className="fill-current" />
                                        {driver.rating}
                                    </div>
                                </div>
                                <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em] mt-1">{driver.vehicleDetails.color} {driver.vehicleDetails.model}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{driver.vehicleDetails.licensePlate}</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <Badge variant="outline" className="border-border/50 text-muted-foreground bg-secondary/50 text-[8px] font-black uppercase tracking-widest h-6 px-2">Node Assigned</Badge>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <Button variant="outline" className="h-16 rounded-2xl border-border bg-secondary/30 hover:bg-secondary flex flex-col gap-1 active:scale-95 group transition-all" asChild>
                            <Link href={`/chat/${ride.chatId}`}>
                                <MessageSquare className="size-5 text-primary group-hover:scale-110 transition-transform" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-foreground">Secure Chat</span>
                            </Link>
                        </Button>
                        <Button className="h-16 rounded-2xl bg-primary hover:bg-red-600 shadow-xl shadow-primary/20 flex flex-col gap-1 active:scale-95 group transition-all" asChild>
                            <a href={`tel:${driver.phoneNumber || ''}`}>
                                <Phone className="size-5 text-white group-hover:scale-110 transition-transform" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-white">Direct Proxy</span>
                            </a>
                        </Button>
                    </div>

                    <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 flex items-center justify-between group cursor-pointer hover:bg-secondary transition-all">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary">
                                <MapPin size={20} />
                            </div>
                            <div>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest leading-none mb-1">Pick-Up Corridor</p>
                                <p className="text-xs font-bold uppercase truncate max-w-[180px]">{ride.pickupAddress}</p>
                            </div>
                        </div>
                        <ChevronRight className="size-4 text-muted-foreground opacity-30 group-hover:translate-x-1 transition-transform" />
                    </div>
                </div>
            </div>
        </div>
    );
}
