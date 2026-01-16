

'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, getDoc, updateDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { ArrowLeft, HelpCircle, Share, X, Star, MapPin, Clock, MessageSquare, Phone, CheckCircle, Package } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';

// Define types based on your data structure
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
};

// Simplified User type for this page
type DeliveryUser = {
    id: string;
    firstName: string;
    lastName: string;
    rating?: number; 
    photoURL?: string;
    phoneNumber?: string;
};

export default function AgentDeliveryPage() {
    const { user: agentUser, isUserLoading: isAgentLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const deliveryId = params.deliveryId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [delivery, setDelivery] = useState<Delivery | null>(null);
    const [deliveryUser, setDeliveryUser] = useState<DeliveryUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isCompleting, setIsCompleting] = useState(false);

    const mapBgImage = PlaceHolderImages.find(p => p.id === 'map-background');
    const userPortrait = PlaceHolderImages.find(p => p.id === 'user-portrait'); 

    useEffect(() => {
        if (!agentUser || !firestore || !deliveryId) return;

        const deliveryRef = doc(firestore, 'parcels', deliveryId);
        
        const unsubscribe = onSnapshot(deliveryRef, async (deliverySnap) => {
            if (deliverySnap.exists()) {
                const deliveryData = deliverySnap.data() as Delivery;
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
                toast({ variant: 'destructive', title: 'Delivery not found' });
                router.push('/agent/dashboard');
            }
        }, (error) => {
            console.error("Error listening to delivery document:", error);
            setIsLoading(false);
        });

        return () => unsubscribe();
    }, [agentUser, firestore, deliveryId, router, toast]);

    const handleUpdateStatus = async (newStatus: 'in_transit' | 'delivered') => {
        if (!delivery || !firestore || !agentUser) return;
        setIsCompleting(true);
        try {
            const deliveryRef = doc(firestore, 'parcels', delivery.id);
            const agentRef = doc(firestore, 'agents', agentUser.uid);
            
            const batch = writeBatch(firestore);
            batch.update(deliveryRef, { status: newStatus });
            
            if (newStatus === 'delivered') {
                // When delivered, set agent back to available
                batch.update(agentRef, { availability: 'available', currentJobId: null, jobType: null });
                toast({ title: 'Delivery Completed!', description: 'Great job!' });
                router.push(`/agent/dashboard`);
            } else {
                 toast({ title: 'Status Updated!', description: `Delivery is now ${newStatus.replace('_', ' ')}.`});
            }

            await batch.commit();

        } catch (error: any) {
            console.error("Error updating status:", error);
            toast({ variant: 'destructive', title: 'Error', description: `Could not update status: ${error.message}`});
        } finally {
            setIsCompleting(false);
        }
    };
    

    if (isAgentLoading || isLoading) {
        return <LoadingSpinner />;
    }
    
    if (!delivery) {
        return (
             <div className="flex flex-col items-center justify-center min-h-screen text-center p-4">
                <p className="text-destructive text-lg">Could not load delivery details.</p>
                <Button onClick={() => router.push('/agent/dashboard')} className="mt-4">
                    Go to Dashboard
                </Button>
            </div>
        )
    }

    const displayUserName = deliveryUser ? `${deliveryUser.firstName} ${deliveryUser.lastName?.charAt(0)}.` : "User";
    const displayUserInitials = deliveryUser ? `${deliveryUser.firstName?.charAt(0)}${deliveryUser.lastName?.charAt(0)}` : "U";

    const isAtPickup = delivery.status === 'pickup' || delivery.status === 'assigned';


    return (
        <div className="bg-background-dark font-display antialiased min-h-screen flex flex-col overflow-hidden relative group/design-root">
             {/* Top Navigation Overlay */}
            <div className="absolute top-0 left-0 right-0 z-20 pt-2 px-4">
                <div className="flex items-center justify-between p-2 rounded-full bg-[#231010]/90 backdrop-blur-md shadow-lg border border-[#683131]/30">
                    <Button variant="ghost" size="icon" className="flex items-center justify-center size-10 rounded-full hover:bg-white/10 transition text-white" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="text-white text-lg font-bold tracking-[-0.015em]">ACTIVE DELIVERY</h2>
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
                        4 min to {isAtPickup ? 'Pickup' : 'Dropoff'}
                    </div>
                     <Avatar className="h-14 w-14 border-2 border-white shadow-xl">
                        <AvatarImage src={deliveryUser?.photoURL || userPortrait?.imageUrl} />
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
                             <h1 className="text-white tracking-tight text-2xl font-bold uppercase leading-tight">{delivery.status.replace('_', ' ')}</h1>
                        </div>
                        <p className="text-[#cb9090] text-sm font-medium">Contact: {displayUserName}</p>
                    </div>

                    <div className="flex flex-col gap-4 rounded-xl border border-[#683131] bg-[#2a1313] p-4 shadow-lg mb-6">
                        <div className="flex items-center gap-4">
                             <div className="h-16 w-16 rounded-full border-2 border-[#683131] flex items-center justify-center bg-surface-dark text-primary">
                                <Package className="h-8 w-8"/>
                             </div>
                            <div className="flex flex-col flex-1 justify-center overflow-hidden">
                                <p className="text-white text-lg font-bold leading-tight tracking-[-0.015em] truncate">Delivery for {displayUserName}</p>
                                <p className="text-[#cb9090] text-sm font-normal leading-normal mt-0.5">
                                    {isAtPickup ? `Pick up at: ${delivery.pickupLocation}` : `Drop off at: ${delivery.dropoffLocation}`}
                                </p>
                            </div>
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 mt-auto">
                        <Button asChild variant="outline" className="relative flex items-center justify-center gap-2 h-16 rounded-xl border-[#683131] bg-[#231010] hover:bg-[#2f1616] group">
                           <Link href={`/chat/${delivery.chatId || ''}`}>
                             <MessageSquare className="text-white group-hover:text-primary transition-colors h-6 w-6" />
                             <span className="text-white text-sm font-bold uppercase tracking-wider">Chat</span>
                           </Link>
                        </Button>
                        <Button onClick={() => handleUpdateStatus(isAtPickup ? 'in_transit' : 'delivered')} disabled={isCompleting} className="flex items-center justify-center gap-3 h-16 rounded-xl">
                            <CheckCircle className="text-2xl h-7 w-7" />
                            <span className="text-base font-bold uppercase tracking-wider leading-none">{isCompleting ? 'Updating...' : (isAtPickup ? 'Confirm Pickup' : 'Complete Delivery')}</span>
                        </Button>
                    </div>

                </div>
            </div>
        </div>
    );
}

    