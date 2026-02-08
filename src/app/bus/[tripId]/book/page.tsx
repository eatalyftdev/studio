'use client';

import React, { useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    ArrowLeft, 
    Bus, 
    Info, 
    ShieldCheck, 
    Users, 
    ArrowRight,
    MapPin,
    Clock,
    Zap,
    Armchair
} from 'lucide-react';
import SeatMap from '@/components/bus/seat-map';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type Trip = {
    id: string;
    origin: string;
    destination: string;
    price: number;
    totalSeats: number;
    occupancy: number;
    status: string;
    departureAt: any;
    busNumber?: string;
    busClass?: 'classic' | 'vip';
    bookedSeats?: string[];
    pendingSeats?: string[];
};

export default function BusSeatBookingPage() {
    const params = useParams();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const tripId = params.tripId as string;

    const [selectedSeats, setSelectedSeats] = useState<string[]>([]);

    const tripRef = useMemoFirebase(() => {
        if (!firestore || !tripId) return null;
        return doc(firestore, 'trips', tripId);
    }, [firestore, tripId]);

    const { data: trip, isLoading: isTripLoading } = useDoc<Trip>(tripRef);

    const handleSeatToggle = (seatId: string) => {
        setSelectedSeats(prev => 
            prev.includes(seatId) 
                ? prev.filter(s => s !== seatId) 
                : [...prev, seatId]
        );
    };

    const handleContinue = () => {
        if (selectedSeats.length === 0) {
            toast({ variant: 'destructive', title: 'Manifest Required', description: 'Please select at least one seat to proceed.' });
            return;
        }
        
        const totalFare = selectedSeats.length * (trip?.price || 0);
        // Route to unified checkout with mission metadata
        router.push(`/checkout?type=Bus&fare=${totalFare}&seats=${selectedSeats.join(',')}&tripId=${tripId}`);
    };

    if (isUserLoading || isTripLoading) return <LoadingSpinner />;
    if (!trip) return <div className="p-20 text-center uppercase font-black opacity-20">Trip Node Expired</div>;

    const departureAt = trip.departureAt?.toDate ? trip.departureAt.toDate() : (trip.departureAt?.seconds ? new Date(trip.departureAt.seconds * 1000) : new Date());
    const bookedCount = trip.bookedSeats?.length || 0;
    const pendingCount = trip.pendingSeats?.length || 0;
    const remaining = trip.totalSeats - bookedCount - pendingCount;

    return (
        <div className="flex min-h-screen flex-col bg-background font-display max-w-md mx-auto w-full border-x shadow-2xl animate-in fade-in duration-1000">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b border-border/50 px-6 pt-12 pb-4">
                <div className="flex items-center justify-between mb-4">
                    <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col items-center">
                        <h1 className="text-xs font-black uppercase tracking-[0.3em]">Select Manifest</h1>
                        <span className="text-[8px] font-bold text-primary uppercase tracking-widest mt-1">Mission ID: #{trip.id.substring(0,8)}</span>
                    </div>
                    <div className="size-10" />
                </div>
                
                <div className="flex items-center justify-between bg-secondary/30 rounded-2xl p-4 border border-border/10">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary flex items-center justify-center text-white shadow-lg shadow-primary/20">
                            <Bus size={20} />
                        </div>
                        <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-black uppercase tracking-tighter">{trip.origin.split(' ')[0]}</span>
                                <ArrowRight className="size-3 text-primary" />
                                <span className="text-sm font-black uppercase tracking-tighter">{trip.destination.split(' ')[0]}</span>
                            </div>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{format(departureAt, 'MMM dd • p')}</p>
                        </div>
                    </div>
                    <Badge className={cn(
                        "text-[8px] font-black uppercase h-5 px-2",
                        trip.busClass === 'vip' ? "bg-amber-500 text-white" : "bg-secondary text-foreground"
                    )}>
                        {trip.busClass || 'Classic'}
                    </Badge>
                </div>
            </header>

            <main className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-10 pb-40">
                <section className="grid grid-cols-3 gap-4">
                    <div className="flex flex-col items-center gap-1.5 p-4 rounded-2xl bg-secondary/30 border border-border/50">
                        <Users size={16} className="text-muted-foreground" />
                        <span className="text-lg font-black leading-none">{trip.totalSeats}</span>
                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Total</p>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 p-4 rounded-2xl bg-primary/5 border border-primary/20">
                        <Armchair size={16} className="text-primary" />
                        <span className="text-lg font-black leading-none text-primary">{bookedCount}</span>
                        <p className="text-[8px] font-bold text-primary uppercase tracking-widest">Booked</p>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20">
                        <Zap size={16} className="text-amber-500" />
                        <span className="text-lg font-black leading-none text-amber-600">{remaining}</span>
                        <p className="text-[8px] font-bold text-amber-600 uppercase tracking-widest">Open</p>
                    </div>
                </section>

                <section>
                    <div className="flex items-center justify-between mb-8 px-2">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Deck Configuration</h3>
                        <div className="flex items-center gap-2 text-[10px] font-black uppercase text-green-500">
                            <Zap size={12} className="animate-pulse" /> Live Sync
                        </div>
                    </div>
                    
                    <SeatMap 
                        busClass={trip.busClass}
                        pricePerSeat={trip.price}
                        bookedSeats={trip.bookedSeats}
                        pendingSeats={trip.pendingSeats}
                        selectedSeats={selectedSeats}
                        onSeatClick={handleSeatToggle}
                    />
                </section>

                <section className="p-6 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-4">
                    <div className="flex items-start gap-4">
                        <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 shadow-inner">
                            <ShieldCheck className="text-primary size-5" />
                        </div>
                        <div className="space-y-1">
                            <h4 className="text-xs font-black uppercase tracking-tighter">Protocol Shield</h4>
                            <p className="text-[10px] text-muted-foreground leading-relaxed font-medium">Your selected nodes are locked for 5 minutes during settlement. End-to-end mission encryption active.</p>
                        </div>
                    </div>
                </section>
            </main>

            {selectedSeats.length > 0 && (
                <footer className="fixed bottom-10 left-6 right-6 z-50 animate-in slide-in-from-bottom-10 duration-700">
                    <div className="bg-background/95 backdrop-blur-xl border border-border/50 rounded-[2rem] p-6 shadow-2xl shadow-black/50">
                        <div className="flex flex-col gap-4">
                            <div className="flex justify-between items-end px-1">
                                <div>
                                    <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] block mb-1">Total Settlement</span>
                                    <h2 className="text-3xl font-black tracking-tighter text-primary">₣{(selectedSeats.length * trip.price).toLocaleString()}</h2>
                                </div>
                                <div className="text-right">
                                    <span className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] block mb-1">Manifest Count</span>
                                    <p className="text-sm font-black uppercase tracking-tighter">{selectedSeats.length} Seats Selected</p>
                                </div>
                            </div>
                            <Button onClick={handleContinue} className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl flex items-center justify-between px-6 shadow-xl shadow-primary/20 active:scale-[0.98] transition-all group overflow-hidden">
                                <span className="text-sm tracking-widest uppercase">Process Booking</span>
                                <div className="bg-white/20 p-2 rounded-xl group-hover:translate-x-1 transition-transform border border-white/10"><ArrowRight size={18} /></div>
                            </Button>
                        </div>
                    </div>
                </footer>
            )}
        </div>
    );
}
