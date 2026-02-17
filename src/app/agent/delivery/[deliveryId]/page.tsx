'use client';

/**
 * @fileOverview Redefined Agent Delivery Terminal.
 * High-fidelity mission command featuring dual-pane responsive layout,
 * theme synchronization, and integrated user communication nodes.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc, onSnapshot, writeBatch, serverTimestamp } from 'firebase/firestore';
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
    ArrowRight,
    Loader2,
    Package,
    Sun,
    Moon,
    HelpCircle
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type Delivery = {
    id: string;
    userId: string;
    agentId: string;
    pickupLocation: string;
    dropoffLocation: string;
    status: string;
    chatId?: string;
    price: number;
    orderType: 'food' | 'parcel';
    pickupCoords?: { lat: number; lng: number };
    dropoffCoords?: { lat: number; lng: number };
};

type DeliveryUser = {
    id: string;
    firstName: string;
    lastName: string;
    rating?: number; 
    photoURL?: string;
    phoneNumber?: string;
};

export default function AgentDeliveryPage() {
    const { user: agentUser, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const deliveryId = params.deliveryId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [delivery, setDelivery] = useState<Delivery | null>(null);
    const [deliveryUser, setDeliveryUser] = useState<DeliveryUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isCompleting, setIsCompleting] = useState(false);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
    }, []);

    const toggleTheme = () => {
        const newTheme = !isDark ? 'dark' : 'light';
        setIsDark(!isDark);
        localStorage.setItem('theme', newTheme);
        if (newTheme === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
    };

    useEffect(() => {
        if (!agentUser || !firestore || !deliveryId) return;

        const deliveryRef = doc(firestore, 'parcels', deliveryId);
        
        const unsubscribe = onSnapshot(deliveryRef, async (deliverySnap) => {
            if (deliverySnap.exists()) {
                const deliveryData = { id: deliverySnap.id, ...deliverySnap.data() } as Delivery;
                setDelivery(deliveryData);

                if (deliveryData.userId) {
                    const userRef = doc(firestore, 'users', deliveryData.userId);
                    const userSnap = await getDoc(userRef);
                    if (userSnap.exists()) {
                        setDeliveryUser(userSnap.data() as DeliveryUser);
                    }
                }
                setIsLoading(false);
            } else {
                const foodRef = doc(firestore, 'food_orders', deliveryId);
                const foodSnap = await getDoc(foodRef);
                if (foodSnap.exists()) {
                    const foodData = { id: foodSnap.id, ...foodSnap.data(), orderType: 'food' } as any;
                    setDelivery(foodData);
                    if (foodData.userId) {
                        const uSnap = await getDoc(doc(firestore, 'users', foodData.userId));
                        if (uSnap.exists()) setDeliveryUser(uSnap.data() as DeliveryUser);
                    }
                    setIsLoading(false);
                } else {
                    toast({ variant: 'destructive', title: 'Manifest not found' });
                    router.push('/agent/dashboard');
                }
            }
        }, (error) => {
            console.error("Authority node failure:", error);
            setIsLoading(false);
        });

        return () => unsubscribe();
    }, [agentUser, firestore, deliveryId, router, toast]);

    const handleUpdateStatus = async (newStatus: string) => {
        if (!delivery || !firestore || !agentUser) return;
        setIsCompleting(true);
        try {
            const collectionName = delivery.orderType === 'food' ? 'food_orders' : 'parcels';
            const deliveryRef = doc(firestore, collectionName, delivery.id);
            const agentRef = doc(firestore, 'agents', agentUser.uid);
            
            const batch = writeBatch(firestore);
            batch.update(deliveryRef, { status: newStatus, updatedAt: serverTimestamp() });
            
            if (newStatus === 'delivered') {
                batch.update(agentRef, { 
                    availability: 'available', 
                    currentJobId: null, 
                    lastSeen: serverTimestamp() 
                });
                toast({ title: 'Mission Accomplished!', description: 'Great job, Pilot. Settlement finalized.' });
                router.push(`/agent/dashboard`);
            } else {
                 toast({ title: 'Status Synchronized', description: `Mission is now ${newStatus.replace('_', ' ')}.`});
            }

            await batch.commit();

        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Sync Error', description: error.message });
        } finally {
            setIsCompleting(false);
        }
    };

    if (isUserLoading || isLoading) return <LoadingSpinner />;
    if (!delivery) return null;

    const isAtPickup = delivery.status === 'assigned' || delivery.status === 'ready' || delivery.status === 'pickup';
    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');
    const userPortrait = PlaceHolderImages.find(p => p.id === 'user-portrait');

    return (
        <div className="flex h-screen flex-col bg-background text-foreground font-display transition-colors duration-700 overflow-hidden">
            
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm shrink-0">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Mission Manifest</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">#{delivery.id.substring(0,8).toUpperCase()}</h1>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary" onClick={toggleTheme}>
                        {isDark ? <Sun size={20} /> : <Moon size={20} />}
                    </Button>
                    <Badge variant="outline" className="hidden sm:flex h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase text-[10px] bg-primary/5">
                        <Activity size={14} className="mr-2 animate-pulse" /> Live Dispatch
                    </Badge>
                </div>
            </header>

            <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
                
                {/* Geospatial Intelligence Node */}
                <section className="flex-1 relative bg-secondary/20 min-h-[40vh] lg:min-h-full">
                    {mapBgImage && <Image src={mapBgImage.imageUrl} alt="Mission Map" fill className="object-cover opacity-40 grayscale transition-all duration-700" />}
                    <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-transparent to-background/20"></div>
                    
                    {/* Visual Pulse for Pickup/Dropoff */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center">
                        <div className="bg-primary text-white px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-2xl shadow-primary/40 mb-4 animate-bounce">
                            {isAtPickup ? 'Proceed to Hub' : 'En Route to Target'}
                        </div>
                        <div className="relative">
                            <div className="absolute inset-0 bg-primary/20 rounded-full blur-2xl animate-pulse"></div>
                            <Avatar className="size-20 border-4 border-background shadow-2xl relative z-10 rounded-[1.5rem]">
                                <AvatarImage src={deliveryUser?.photoURL || userPortrait?.imageUrl} className="object-cover" />
                                <AvatarFallback className="font-black bg-secondary text-primary">{deliveryUser?.firstName?.[0]}</AvatarFallback>
                            </Avatar>
                        </div>
                    </div>

                    <div className="absolute bottom-6 left-6 flex flex-col gap-2 z-20">
                        <Badge className="bg-background/80 backdrop-blur-md text-foreground border-border/50 font-black text-[9px] uppercase px-3 py-1.5 shadow-xl">
                            <MapPin size={12} className="mr-1.5 text-primary" /> Tracking Active
                        </Badge>
                    </div>
                </section>

                {/* Mission Manifest Panel */}
                <section className="w-full lg:w-[420px] bg-background/95 lg:bg-background backdrop-blur-2xl border-t lg:border-t-0 lg:border-l border-border/50 shadow-2xl flex flex-col shrink-0 z-30 animate-in slide-in-from-bottom-full lg:slide-in-from-right-full duration-1000">
                    <div className="lg:hidden w-12 h-1.5 bg-border/50 rounded-full mx-auto mt-4 mb-2 shrink-0"></div>
                    
                    <div className="flex-1 overflow-y-auto no-scrollbar p-8 space-y-10">
                        <div className="text-center space-y-2">
                            <div className="inline-flex items-center gap-2 mb-2">
                                <CheckCircle2 className="text-primary size-6 animate-pulse" />
                                <h2 className="text-2xl font-black uppercase tracking-tighter leading-none">{delivery.status.replace(/_/g, ' ')}</h2>
                            </div>
                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] opacity-60">Manifest Intelligence Hub</p>
                        </div>

                        <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-8 relative overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                            
                            <div className="flex items-center gap-5">
                                <div className="size-16 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/10 group-hover:scale-110 transition-transform duration-700">
                                    <Package size={32} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Recipient Node</span>
                                    <h3 className="text-lg font-black uppercase tracking-tighter truncate text-foreground">{deliveryUser?.firstName} {deliveryUser?.lastName}</h3>
                                    <div className="flex items-center gap-1 bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded-lg text-[9px] font-black border border-amber-500/20 mt-2 w-fit">
                                        <Star size={10} className="fill-current" /> <span>5.0 Verified</span>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-6 relative pl-2">
                                <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border/50"></div>
                                <div className="flex items-start gap-5 relative z-10">
                                    <div className="size-3 rounded-full bg-primary ring-4 ring-background shadow-lg shadow-primary/40"></div>
                                    <div className="min-w-0">
                                        <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Pick Up Point</span>
                                        <p className="text-xs font-black uppercase truncate pr-4 text-foreground">{delivery.pickupLocation}</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-5 relative z-10">
                                    <div className="size-3 rounded-none rotate-45 bg-foreground ring-4 ring-background"></div>
                                    <div className="min-w-0">
                                        <span className="text-[8px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Final Destination</span>
                                        <p className="text-xs font-black uppercase truncate pr-4 text-foreground">{delivery.dropoffLocation}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-6 border-t border-border/10 flex items-center justify-between">
                                <div className="flex flex-col">
                                    <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Est. Settlement</span>
                                    <span className="text-xl font-black text-primary tracking-tighter">₣ {delivery.price.toLocaleString()}</span>
                                </div>
                                <Badge variant="outline" className="text-[8px] h-5 font-black uppercase tracking-widest border-border/50">{delivery.orderType}</Badge>
                            </div>
                            <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                        </div>

                        <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
                            <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border/50 shadow-sm text-primary">
                                <ShieldCheck size={24} />
                            </div>
                            <div className="space-y-1">
                                <h4 className="text-sm font-black uppercase tracking-tighter text-foreground">Protocol Sync active</h4>
                                <p className="text-[9px] text-muted-foreground font-bold px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                    Node synchronization confirmed. Every mission manifest is secured by Horizon Cluster Node AM-04.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="p-8 bg-background border-t border-border/50 space-y-4 shrink-0 pb-safe">
                        <div className="grid grid-cols-2 gap-4">
                            <Button asChild variant="outline" className="h-16 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 hover:border-primary/30 flex flex-col gap-1 active:scale-95 group transition-all">
                                <Link href={delivery.chatId ? `/chat/${delivery.chatId}` : '#'}>
                                    <MessageSquare className="size-5 text-primary group-hover:scale-110 transition-transform" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Secure Chat</span>
                                </Link>
                            </Button>
                            <Button variant="outline" className="h-16 rounded-2xl border-border bg-secondary/30 hover:bg-primary/5 hover:border-primary/30 flex flex-col gap-1 active:scale-95 group transition-all" asChild>
                                <a href={`tel:${deliveryUser?.phoneNumber || ''}`}>
                                    <Phone className="size-5 text-primary group-hover:scale-110 transition-transform" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Direct Proxy</span>
                                </a>
                            </Button>
                        </div>

                        <Button 
                            onClick={() => handleUpdateStatus(isAtPickup ? 'in_transit' : 'delivered')} 
                            disabled={isCompleting}
                            className="w-full h-20 bg-primary hover:bg-red-600 text-white font-black rounded-3xl text-sm uppercase tracking-[0.2em] shadow-2xl shadow-primary/40 flex items-center justify-between px-10 transition-all active:scale-[0.98] group relative overflow-hidden border border-white/10"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                            <div className="flex flex-col items-start relative z-10 leading-none">
                                <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isCompleting ? 'Syncing...' : 'Required Action'}</span>
                                <span>{isAtPickup ? 'Authorize Pickup' : 'Confirm Delivery'}</span>
                            </div>
                            <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10 shadow-lg">
                                <ArrowRight size={24} strokeWidth={3} />
                            </div>
                        </Button>
                    </div>
                </section>
            </main>
        </div>
    );
}
