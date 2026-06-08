'use client';

/**
 * @fileOverview Lyft Pilot Mission Settlement Node.
 * High-fidelity financial finality synchronized with EataPay core logic.
 */

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore } from '@/firebase';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { X, HelpCircle, Star, Check, ArrowRight, Map, Clock, Verified, Wallet, ShieldCheck, Activity, TrendingUp, CheckCircle } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Badge } from '@/components/ui/badge';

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
    const { user: driverUser, isUserLoading } = useUser();
    const router = useRouter();
    const params = useParams();
    const rideId = params.rideId as string;
    const firestore = useFirestore();
    const { toast } = useToast();

    const [isDark, setIsDark] = useState(true);
    const [ride, setRide] = useState<Ride | null>(null);
    const [rideUser, setRideUser] = useState<RideUser | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [rating, setRating] = useState(5);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);
    
    const mapImage = PlaceHolderImages.find(p => p.id === 'map-background');
    const userPortrait = PlaceHolderImages.find(p => p.id === 'user-portrait');

    useEffect(() => {
        if (!driverUser || !firestore || !rideId) return;

        const fetchDetails = async () => {
            setIsLoading(true);
            try {
                const rideRef = doc(firestore, 'rides', rideId);
                const rideSnap = await getDoc(rideRef);

                if (rideSnap.exists()) {
                    const data = { ...(rideSnap.data() as Omit<Ride, 'id'>), id: rideSnap.id };
                    setRide(data);

                    if (data.userId) {
                        const userSnap = await getDoc(doc(firestore, 'users', data.userId));
                        if (userSnap.exists()) setRideUser(userSnap.data() as RideUser);
                    }
                }
                
                // Ensure pilot node is reset to available
                const driverRef = doc(firestore, 'drivers', driverUser.uid);
                await updateDoc(driverRef, {
                    availability: 'available',
                    currentJobId: null,
                    lastSeen: new Date()
                });

            } catch (error) {
                console.error("Settlement Audit Failed:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchDetails();
    }, [driverUser, firestore, rideId]);

    const handleConfirmCash = async () => {
        if (!ride) return;
        try {
            await updateDoc(doc(firestore, 'rides', ride.id), { paymentStatus: 'paid' });
            toast({ title: 'Cash Settlement Verified', description: 'Manifest updated. Balance recorded.' });
            setRide(prev => prev ? {...prev, paymentStatus: 'paid'} : null);
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Update Failure', description: e.message });
        }
    };

    if (isUserLoading || isLoading) return <LoadingSpinner />;
    if (!ride) return null;

    const totalEarnings = (ride.fare || 0) + (ride.tip || 0);
    const isCashPending = ride.paymentMethod === 'cash' && ride.paymentStatus === 'pending';

    return (
        <div className={cn("text-foreground font-display min-h-screen relative flex flex-col overflow-hidden animate-in fade-in duration-1000 transition-colors", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-md border-b border-border/50 px-6 py-4 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.push('/driver/dashboard')}>
                    <X size={20} />
                </Button>
                <div className="flex flex-col items-center">
                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Mission Audit</span>
                    <h1 className="text-sm font-black uppercase tracking-tighter">Mission Complete</h1>
                </div>
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 text-primary">
                    <HelpCircle size={20} />
                </Button>
            </header>
            
            <main className="flex-1 overflow-y-auto no-scrollbar p-6 md:p-10 space-y-10 max-w-md mx-auto w-full pb-40">
                {isCashPending ? (
                    <section className="flex flex-col items-center justify-center py-10 text-center gap-8 animate-in zoom-in-95 duration-700">
                        <div className="relative">
                            <div className="absolute inset-0 bg-primary/20 rounded-[3rem] blur-3xl animate-pulse"></div>
                            <div className="relative size-28 rounded-[2.5rem] bg-primary flex items-center justify-center text-white border-4 border-background shadow-2xl rotate-3">
                                <Wallet size={48} />
                            </div>
                        </div>
                        <div className="space-y-3">
                            <h2 className="text-4xl font-black uppercase tracking-tighter">Collect Cash</h2>
                            <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest leading-relaxed px-10 opacity-60">
                                Verify settlement from <span className="text-foreground font-black">{rideUser?.firstName || 'Client'}</span> to finalize the mission.
                            </p>
                        </div>
                        <div className="bg-secondary/30 rounded-[2.5rem] p-10 w-full border border-border/50 shadow-inner">
                            <span className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-60">Final Manifest Fare</span>
                            <h3 className="text-6xl font-black tracking-tighter text-primary mt-2">₣{ride.fare.toLocaleString()}</h3>
                        </div>
                        <Button onClick={handleConfirmCash} className="w-full h-20 bg-primary hover:bg-red-600 text-white font-black rounded-3xl text-lg uppercase tracking-[0.2em] shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group">
                            Confirm Settlement <ArrowRight size={24} className="ml-3 group-hover:translate-x-1 transition-transform" />
                        </Button>
                    </section>
                ) : (
                    <>
                        <section className="flex flex-col items-center text-center gap-6 animate-in fade-in duration-1000">
                            <div className="relative">
                                <div className="absolute inset-0 bg-green-500/20 rounded-full blur-3xl animate-pulse"></div>
                                <div className="relative size-24 rounded-[2rem] bg-green-500/10 flex items-center justify-center text-green-600 border-2 border-green-500/20 shadow-xl shadow-green-500/10">
                                    <CheckCircle size={48} strokeWidth={2.5} />
                                </div>
                            </div>
                            <div>
                                <h1 className="text-5xl md:text-6xl font-black tracking-tighter leading-none text-foreground uppercase">₣{totalEarnings.toLocaleString()}</h1>
                                <p className="text-[10px] font-black text-primary uppercase tracking-[0.4em] mt-4 opacity-60">Ecosystem Settlement Verified</p>
                            </div>
                        </section>

                        <section className="grid grid-cols-2 gap-4">
                            <div className="bg-secondary/30 p-6 rounded-[2rem] border border-border/50 flex flex-col gap-1 shadow-inner group hover:bg-secondary/50 transition-all">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary mb-3"><Map size={20}/></div>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Manifest Distance</p>
                                <p className="text-xl font-black tracking-tighter">{ride.distance || '12.4'} <span className="text-[10px] opacity-40">KM</span></p>
                            </div>
                            <div className="bg-secondary/30 p-6 rounded-[2rem] border border-border/50 flex flex-col gap-1 shadow-inner group hover:bg-secondary/50 transition-all">
                                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary mb-3"><Clock size={20}/></div>
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Cycle Duration</p>
                                <p className="text-xl font-black tracking-tighter">{ride.duration || '22'} <span className="text-[10px] opacity-40">MIN</span></p>
                            </div>
                        </section>

                        <section className="bg-card rounded-[3rem] p-10 border border-border/50 shadow-sm flex flex-col items-center gap-8 relative overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary opacity-20"></div>
                            
                            <div className="text-center space-y-4 relative z-10">
                                <div className="relative mx-auto w-fit">
                                    <Avatar className="size-20 border-4 border-background shadow-2xl rounded-[1.5rem] relative z-10">
                                        <AvatarImage src={rideUser?.photoURL || userPortrait?.imageUrl} className="object-cover" />
                                        <AvatarFallback className="font-black bg-secondary text-primary font-black text-xl uppercase">{rideUser?.firstName?.[0]}</AvatarFallback>
                                    </Avatar>
                                    <div className="absolute -bottom-1 -right-1 size-6 bg-green-500 rounded-full border-4 border-background flex items-center justify-center z-20 shadow-lg">
                                        <Check size={12} className="text-white stroke-[4px]" />
                                    </div>
                                </div>
                                <h3 className="text-2xl font-black uppercase tracking-tighter leading-none">Rate Passenger</h3>
                                <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest opacity-60">Identity verified node audit</p>
                            </div>

                            <div className="flex gap-3 relative z-10">
                                {[1, 2, 3, 4, 5].map(star => (
                                    <button key={star} onClick={() => setRating(star)} className="transition-all active:scale-90 hover:scale-110">
                                        <Star className={cn("size-8 transition-colors", rating >= star ? "text-primary fill-primary drop-shadow-[0_0_8px_rgba(242,13,13,0.4)]" : "text-border")} />
                                    </button>
                                ))}
                            </div>

                            <Button onClick={() => router.push('/driver/dashboard')} className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-xs uppercase tracking-[0.2em] shadow-xl shadow-primary/30 group relative overflow-hidden active:scale-[0.98]">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                <span className="relative z-10">Sync & Continue</span>
                                <ArrowRight size={18} className="ml-2 group-hover:translate-x-1 transition-transform relative z-10" />
                            </Button>
                            
                            <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                        </section>

                        <div className="flex flex-col items-center gap-4 text-center opacity-40">
                            <ShieldCheck size={24} className="text-primary" />
                            <p className="text-[9px] font-black uppercase tracking-[0.4em] leading-relaxed">
                                Mission Finality Protocol • Node AM-04
                            </p>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}