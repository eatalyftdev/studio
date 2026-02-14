'use client';

import React, { useState, useEffect, useMemo } from 'react';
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
    MessageCircle,
    ArrowRight,
    Loader2
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';
import { updateMissionStatusAction } from '@/app/admin/admin-actions';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { Badge } from '@/components/ui/badge';

type Ride = {
    id: string;
    userId: string;
    driverId: string;
    pickupAddress: string;
    dropoffAddress: string;
    status: string;
    chatId: string;
    fare: number;
    createdAt: any;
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
    const [hasTimedOut, setHasTimedOut] = useState(false);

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

                // Check for existing timeout based on creation time
                if (rideData.status === 'searching' && rideData.createdAt) {
                    const createdDate = rideData.createdAt.toDate ? rideData.createdAt.toDate() : new Date(rideData.createdAt.seconds * 1000);
                    const elapsed = (Date.now() - createdDate.getTime()) / 1000;
                    if (elapsed >= 120) {
                        setHasTimedOut(true);
                    }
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
    }, [user, firestore, rideId, router, driver]);

    // Timer for searching timeout
    useEffect(() => {
        if (ride?.status === 'searching' && !hasTimedOut) {
            const timer = setTimeout(() => {
                setHasTimedOut(true);
            }, 120000); // 2 minutes
            return () => clearTimeout(timer);
        }
    }, [ride?.status, hasTimedOut]);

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

    const handleForwardToWhatsApp = async () => {
        if (!ride) return;
        
        try {
            // 1. Mark the ride status as 'whatsapp' in the database
            await updateMissionStatusAction('ride', ride.id, 'whatsapp');

            // 2. Construct the WhatsApp manifest
            const supportNumber = "237676998732";
            const message = `Hello Eatalyft Support, I need manual pilot matching for my mission.
            
MISSION MANIFEST:
Ride ID: #${ride.id.substring(0, 8).toUpperCase()}
Pickup: ${ride.pickupAddress}
Dropoff: ${ride.dropoffAddress}
Verified Fare: ₣${ride.fare.toLocaleString()}

Please synchronize a pilot to this node.`;

            const waLink = `https://wa.me/${supportNumber}?text=${encodeURIComponent(message)}`;
            
            // 3. Dispatch to WhatsApp
            window.open(waLink, '_blank');
            toast({ title: "Protocol Forwarded", description: "Mission intelligence dispatched to support proxy." });
            router.push('/dashboard');
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Forwarding Error", description: e.message });
        }
    };

    if (isUserLoading || isLoading) return <LoadingSpinner />;
    if (!ride) return null;

    // --- STATE 1: SEARCHING ---
    if (!driver || ride.status === 'searching' || ride.status === 'whatsapp') {
        return (
            <div className="flex h-screen flex-col bg-background text-foreground font-display overflow-hidden animate-in fade-in duration-1000 transition-colors">
                <header className="p-6 pt-12 flex justify-between items-center bg-gradient-to-b from-background via-background/80 to-transparent relative z-20">
                    <Button variant="ghost" size="icon" className="rounded-full bg-secondary/50" onClick={() => router.push('/dashboard')}>
                        <ArrowLeft />
                    </Button>
                    <div className="flex flex-col items-center">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Horizon Cluster</span>
                        <h1 className="text-sm font-black uppercase tracking-tighter">
                            {ride.status === 'whatsapp' ? 'Manual Coordination' : 'Searching for Pilot'}
                        </h1>
                    </div>
                    <div className="size-10" />
                </header>

                <main className="flex-1 flex flex-col items-center justify-center p-8 relative">
                    <div className="absolute inset-0 z-0">
                        {mapBgImage && <Image src={mapBgImage.imageUrl} alt="" fill className="object-cover opacity-20 grayscale" />}
                        <div className="absolute inset-0 bg-[radial-gradient(circle,_transparent_0%,_hsl(var(--background))_80%)]"></div>
                    </div>

                    <div className="relative z-10 flex flex-col items-center gap-12 w-full">
                        {/* Radar or Support Pulse */}
                        <div className="relative size-48">
                            <div className={cn("absolute inset-0 rounded-full border-2 border-primary/20 animate-ping", ride.status === 'whatsapp' && "border-green-500/20")}></div>
                            <div className={cn("absolute inset-4 rounded-full border-2 border-primary/40 animate-ping [animation-delay:0.5s]", ride.status === 'whatsapp' && "border-green-500/40")}></div>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className={cn(
                                    "size-20 rounded-[1.5rem] flex items-center justify-center shadow-2xl border-4 border-background relative overflow-hidden transition-colors duration-700",
                                    ride.status === 'whatsapp' ? "bg-green-500 shadow-green-500/40" : "bg-primary shadow-primary/40"
                                )}>
                                    {ride.status === 'whatsapp' ? <MessageCircle className="text-white size-10" /> : <Car className="text-white size-10" />}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
                                </div>
                            </div>
                        </div>

                        {hasTimedOut && ride.status === 'searching' ? (
                            <div className="text-center space-y-6 w-full max-w-sm animate-in zoom-in-95 duration-700">
                                <div className="space-y-2">
                                    <h2 className="text-2xl font-black uppercase tracking-tighter">Grid Latency Detected</h2>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                                        The cluster is taking longer than expected to sync a pilot. Forward to our manual dispatch node?
                                    </p>
                                </div>
                                <Button 
                                    onClick={handleForwardToWhatsApp}
                                    className="w-full h-16 bg-green-600 hover:bg-green-700 text-white font-black rounded-2xl flex items-center justify-between px-8 shadow-xl shadow-green-600/20 active:scale-[0.98] transition-all group"
                                >
                                    <div className="flex flex-col items-start leading-none">
                                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Human Coordination</span>
                                        <span className="text-sm uppercase tracking-[0.2em]">Forward to WhatsApp</span>
                                    </div>
                                    <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10">
                                        <ArrowRight size={20} />
                                    </div>
                                </Button>
                            </div>
                        ) : (
                            <div className="text-center space-y-3">
                                <h2 className="text-3xl font-black uppercase tracking-tighter">
                                    {ride.status === 'whatsapp' ? 'Support Proxy Active' : 'Syncing Protocol'}
                                </h2>
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] leading-relaxed">
                                    {ride.status === 'whatsapp' 
                                        ? 'Our administrative pilots are reviewing your manifest now.' 
                                        : 'Connecting your mission to the nearest available pilot...'}
                                </p>
                            </div>
                        )}
                    </div>
                </main>

                <footer className="p-8 bg-background/90 backdrop-blur-xl border-t border-border/50 relative z-20 space-y-6">
                    <div className="flex items-center justify-between p-5 rounded-[1.5rem] bg-secondary/30 border border-border/50 shadow-inner">
                        <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><Navigation size={20}/></div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-[9px] font-black text-muted-foreground uppercase">Destination Hub</span>
                                <p className="text-xs font-bold uppercase truncate max-w-[180px]">{ride.dropoffAddress}</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <span className="text-[9px] font-black text-muted-foreground uppercase">Reserved</span>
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
                <div className="size-11" />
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
                                <div className="absolute -bottom-1 -right-1 size-6 bg-green-500 rounded-full border-4 border-card flex items-center justify-center shadow-lg">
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
                        {ride.chatId ? (
                            <Button variant="outline" className="h-16 rounded-2xl border-border bg-secondary/30 hover:bg-secondary flex flex-col gap-1 active:scale-95 group transition-all" asChild>
                                <Link href={`/chat/${ride.chatId}`}>
                                    <MessageSquare className="size-5 text-primary group-hover:scale-110 transition-transform" />
                                    <span className="text-[10px] font-black uppercase tracking-widest text-foreground">Secure Chat</span>
                                </Link>
                            </Button>
                        ) : (
                            <Button disabled variant="outline" className="h-16 rounded-2xl border-border bg-secondary/10 flex flex-col gap-1 opacity-40">
                                <Loader2 className="size-5 animate-spin" />
                                <span className="text-[10px] font-black uppercase tracking-widest">Syncing Comms</span>
                            </Button>
                        )}
                        <Button className="h-16 rounded-2xl bg-primary hover:bg-red-600 shadow-xl shadow-primary/30 flex flex-col gap-1 active:scale-95 group transition-all" asChild>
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
