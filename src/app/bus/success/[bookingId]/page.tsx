'use client';

import React from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { CheckCircle2, ArrowRight, Home, Ticket, Info, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type BusBooking = {
    id: string;
    from?: string;
    to?: string;
    price?: number;
    seatNumber?: string;
    seatNumbers?: string[];
    busClass?: 'classic' | 'vip';
    tripId?: string;
};

export default function BusBookingSuccessPage() {
    const router = useRouter();
    const params = useParams();
    const bookingId = params.bookingId as string;
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();

    const bookingRef = useMemoFirebase(() => {
        if (!firestore || !bookingId) return null;
        return doc(firestore, 'bus', bookingId);
    }, [firestore, bookingId]);

    const { data: booking, isLoading: isBookingLoading } = useDoc<BusBooking>(bookingRef);

    if (isUserLoading || isBookingLoading) return <LoadingSpinner />;

    const origin = booking?.from || 'Origin';
    const destination = booking?.to || 'Destination';
    const busClassLabel = booking?.busClass === 'vip' ? 'VIP Luxury Coach' : 'Classic Executive';
    const seatDisplay = booking?.seatNumber || booking?.seatNumbers?.join(', ') || '';

    return (
        <div className="relative flex h-screen w-full flex-col overflow-hidden bg-background-light dark:bg-background-dark font-display antialiased">
            
            {/* Background: Simulated Seat Selection Manifest (Blurred) */}
            <div className="fixed inset-0 z-0 overflow-y-auto opacity-30 grayscale blur-[2px] pointer-events-none">
                <div className="max-w-md mx-auto bg-white dark:bg-zinc-900 min-h-screen shadow-lg">
                    <div className="flex items-center justify-between p-4 border-b dark:border-zinc-800">
                        <ArrowLeft className="text-gray-400" size={20} />
                        <div className="text-center">
                            <h2 className="text-sm font-black uppercase tracking-tighter">{origin} to {destination}</h2>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{busClassLabel}</p>
                        </div>
                        <div className="size-10" />
                    </div>
                    
                    <div className="p-8 grid grid-cols-5 gap-3">
                        <div className="col-span-5 flex justify-end mb-10">
                            <div className="size-12 border-2 border-dashed border-gray-300 dark:border-zinc-700 rounded-xl flex items-center justify-center">
                                <span className="material-symbols-outlined text-gray-300">airline_seat_recline_normal</span>
                            </div>
                        </div>
                        {Array.from({ length: 45 }).map((_, i) => (
                            <React.Fragment key={i}>
                                <div className={cn(
                                    "aspect-square rounded-lg border-2",
                                    i === 12 ? "bg-primary border-primary shadow-lg shadow-primary/20" : "bg-secondary/50 border-border/50"
                                )}></div>
                                {(i % 2 === 1 && i % 4 !== 3) && <div className="w-full" />}
                            </React.Fragment>
                        ))}
                    </div>
                </div>
            </div>

            {/* Success Modal Overlay */}
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md px-6">
                <div className="w-full max-w-sm bg-white dark:bg-zinc-900 rounded-[2.5rem] shadow-2xl overflow-hidden transform transition-all animate-in zoom-in-95 fade-in duration-700">
                    
                    {/* Visual Handle Decor */}
                    <div className="flex h-6 w-full items-center justify-center pt-3">
                        <div className="h-1.5 w-12 rounded-full bg-gray-100 dark:bg-zinc-800"></div>
                    </div>

                    <div className="p-10 flex flex-col items-center">
                        {/* Success Pulse Node */}
                        <div className="mb-8 relative">
                            <div className="absolute inset-0 bg-green-500/20 rounded-full blur-2xl animate-pulse"></div>
                            <div className="relative size-24 rounded-[2rem] bg-green-100 dark:bg-green-900/30 flex items-center justify-center text-green-600 dark:text-green-400 shadow-inner">
                                <CheckCircle2 size={56} strokeWidth={2.5} />
                            </div>
                        </div>

                        {/* Intelligence Block */}
                        <div className="space-y-3 text-center mb-10">
                            <h2 className="text-3xl font-black text-foreground uppercase tracking-tighter leading-none">Booking <br/> Successful</h2>
                            <p className="text-muted-foreground text-sm font-medium leading-relaxed px-2">
                                Your mission from <span className="text-foreground font-black uppercase tracking-tighter">{origin}</span> to <span className="text-foreground font-black uppercase tracking-tighter">{destination}</span> is synchronized. 
                            </p>
                            {seatDisplay && (
                                <p className="text-xs font-black text-primary uppercase tracking-widest">
                                    Seat{seatDisplay.includes(',') ? 's' : ''}: {seatDisplay}
                                </p>
                            )}
                            <div className="pt-2">
                                <Badge variant="outline" className="border-primary/20 text-primary bg-primary/5 font-black uppercase tracking-[0.2em] text-[9px] px-3 py-1">
                                    Boarding Pass Ready
                                </Badge>
                            </div>
                        </div>

                        {/* Action Nodes */}
                        <div className="flex flex-col gap-4 w-full">
                            <Button 
                                onClick={() => router.push(`/history/bus/${bookingId}`)}
                                className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-xl shadow-primary/30 flex items-center justify-between px-8 group active:scale-[0.98] transition-all"
                            >
                                <div className="flex flex-col items-start leading-none">
                                    <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Boarding Pass</span>
                                    <span className="text-sm uppercase tracking-[0.2em]">View E-Ticket</span>
                                </div>
                                <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10">
                                    <Ticket size={20} />
                                </div>
                            </Button>

                            <Button 
                                variant="outline"
                                onClick={() => router.push('/dashboard')}
                                className="w-full h-16 rounded-2xl border-border bg-transparent hover:bg-secondary text-foreground font-black uppercase tracking-widest text-[10px] shadow-sm transition-all"
                            >
                                <Home className="size-4 mr-2" />
                                Return to Main Hub
                            </Button>
                        </div>
                    </div>

                    {/* Protocol Footer Stripe */}
                    <div className="h-2 w-full bg-gradient-to-r from-primary via-red-400 to-primary"></div>
                </div>
            </div>

            {/* System Info Decor */}
            <div className="fixed bottom-8 left-0 right-0 text-center z-[60] pointer-events-none opacity-40">
                <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">EATALYFT TRAVEY PROTOCOL v2.0.4</p>
            </div>
        </div>
    );
}