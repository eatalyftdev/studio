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
    Armchair,
    Activity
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
        router.push(`/checkout?type=Bus&fare=${totalFare}&seats=${selectedSeats.join(',')}&tripId=${tripId}`);
    };

    if (isUserLoading || isTripLoading) return <LoadingSpinner />;
    if (!trip) return <div className="p-20 text-center uppercase font-black opacity-20">Trip Node Expired</div>;

    const departureAt = trip.departureAt?.toDate ? trip.departureAt.toDate() : (trip.departureAt?.seconds ? new Date(trip.departureAt.seconds * 1000) : new Date());
    const bookedCount = trip.bookedSeats?.length || 0;
    const pendingCount = trip.pendingSeats?.length || 0;
    const remaining = trip.totalSeats - bookedCount - pendingCount;

    return (
        <div className="flex h-svh flex-col bg-background font-display max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-1000 overflow-hidden">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4 shrink-0">
                <div className="flex items-center justify-between mb-6">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="flex flex-col items-center">
                        <h1 className="text-[10px] font-black uppercase tracking-[0.3em] text-foreground">Manifest select</h1>
                        <span className="text-[8px] font-black text-primary uppercase tracking-widest mt-1 opacity-60">ID: #{trip.id.substring(0,8)}</span>
                    </div>
                    <div className="size-11" />
                </div>
                
                <div className="flex items-center justify-between bg-card border border-border/50 rounded-2xl p-4 shadow-sm group">
                    <div className="flex items-center gap-4">
                        <div className="size-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm border border-primary/10">
                            <Bus size={24} />
                        </div>
                        <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                                <span className="text-lg font-black uppercase tracking-tighter text-foreground">{trip.origin.split(' ')[0]}</span>
                                <ArrowRight className="size-3 text-primary" />
                                <span className="text-lg font-black uppercase tracking-tighter text-primary">{trip.destination.split(' ')[0]}</span>
                            </div>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{format(departureAt, 'MMMM dd • p')}</p>
                        </div>
                    </div>
                    <Badge className={cn(
                        "text-[8px] font-black uppercase h-5 px-2 border-none shadow-lg",
                        trip.busClass === 'vip' ? "bg-amber-500 text-white shadow-amber-500/20" : "bg-secondary text-foreground"
                    )}>
                        {trip.busClass || 'Classic'} Node
                    </Badge>
                </div>
            </header>

            <main className="flex-1 overflow-y-auto no-scrollbar p-6 space-y-10 pb-40">
                <section className="grid grid-cols-3 gap-4">
                    <div className="flex flex-col items-center gap-2 p-5 rounded-[1.8rem] bg-secondary/30 border border-border/50 shadow-inner group hover:border-primary/20 transition-all">
                        <Users size={18} className="text-muted-foreground opacity-40 group-hover:text-primary transition-colors" />
                        <span className="text-xl font-black leading-none text-foreground">{trip.totalSeats}</span>
                        <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Capacity</p>
                    </div>
                    <div className="flex flex-col items-center gap-2 p-5 rounded-[1.8rem] bg-primary/5 border border-primary/10 shadow-inner group hover:border-primary/30 transition-all">
                        <Armchair size={18} className="text-primary opacity-60 group-hover:opacity-100 transition-opacity" />
                        <span className="text-xl font-black leading-none text-primary">{bookedCount}</span>
                        <p className="text-[8px] font-black text-primary uppercase tracking-widest opacity-60">Secured</p>
                    </div>
                    <div className="flex flex-col items-center gap-2 p-5 rounded-[1.8rem] bg-amber-500/5 border border-amber-500/10 shadow-inner group hover:border-amber-500/30 transition-all">
                        <Zap size={18} className="text-amber-500 opacity-60 group-hover:opacity-100 transition-opacity" />
                        <span className="text-xl font-black leading-none text-amber-600">{remaining}</span>
                        <p className="text-[8px] font-black text-amber-600 uppercase tracking-widest opacity-60">Open</p>
                    </div>
                </section>

                <section className="animate-in slide-in-from-bottom-4 duration-1000">
                    <div className="flex items-center justify-between mb-8 px-2">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Deck topography</h3>
                        <div className="flex items-center gap-2 text-[10px] font-black uppercase text-green-500 bg-green-500/5 px-3 py-1 rounded-full border border-green-500/10 animate-pulse">
                            <Activity size={12} /> Grid Live
                        </div>
                    </div>
                    
                    <div className="scale-95 md:scale-100 origin-top">
                        <SeatMap 
                            busClass={trip.busClass}
                            pricePerSeat={trip.price}
                            bookedSeats={trip.bookedSeats}
                            pendingSeats={trip.pendingSeats}
                            selectedSeats={selectedSeats}
                            onSeatClick={handleSeatToggle}
                        />
                    </div>
                </section>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex items-start gap-5 shadow-inner">
                    <div className="size-12 rounded-2xl bg-background flex items-center justify-center border border-border/50 text-primary shadow-sm">
                        <ShieldCheck size={24} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-tighter text-foreground">Integrity Shield</h4>
                        <p className="text-[10px] text-muted-foreground leading-relaxed font-bold uppercase tracking-widest opacity-60">
                            Nodes are temporarily locked for 5 minutes during settlement. End-to-end mission encryption active.
                        </p>
                    </div>
                </div>
            </main>

            <footer className={cn(
                "fixed bottom-0 left-0 right-0 p-8 bg-background/95 backdrop-blur-2xl border-t border-border/50 z-50 transition-all duration-700 pb-safe",
                selectedSeats.length > 0 ? "translate-y-0" : "translate-y-full"
            )}>
                <div className="max-w-md mx-auto space-y-6">
                    <div className="flex justify-between items-end px-2">
                        <div className="space-y-1">
                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-60 block">Settlement total</span>
                            <h2 className="text-5xl font-black tracking-tighter text-foreground leading-none">
                                <span className="text-xl font-black text-primary mr-1">₣</span>
                                {(selectedSeats.length * trip.price).toLocaleString()}
                            </h2>
                        </div>
                        <div className="text-right">
                            <span className="text-[9px] font-black text-primary uppercase tracking-[0.2em] block mb-1">{selectedSeats.length} Assets Selected</span>
                            <div className="flex gap-1 justify-end">
                                {selectedSeats.map(s => <Badge key={s} className="bg-secondary text-foreground border-none text-[8px] font-black h-4 px-1.5">{s}</Badge>)}
                            </div>
                        </div>
                    </div>
                    
                    <Button 
                        onClick={handleContinue} 
                        className="w-full h-20 bg-primary hover:bg-red-600 text-white font-black rounded-3xl flex items-center justify-between px-8 shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group overflow-hidden relative border border-white/10"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <span className="text-base tracking-[0.2em] uppercase relative z-10">Commit Booking</span>
                        <div className="p-3 rounded-2xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                            <ArrowRight size={24} strokeWidth={3} />
                        </div>
                    </Button>
                </div>
            </footer>
        </div>
    );
}