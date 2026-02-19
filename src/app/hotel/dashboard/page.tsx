'use client';

import React from 'react';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Badge } from '@/components/ui/badge';
import { BedDouble, Activity, ShieldCheck, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function HotelDashboard() {
    const { user } = useUser();
    const firestore = useFirestore();

    const hotelRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'hotels', user.uid);
    }, [user, firestore]);

    const { data: hotel, isLoading } = useDoc<any>(hotelRef);

    if (isLoading) return <LoadingSpinner />;
    
    // Fallback name if hotel document is still replicating
    const displayName = hotel?.name || user?.displayName || 'Hospitality Partner';

    return (
        <div className="w-full min-h-screen flex flex-col bg-background font-display animate-in fade-in duration-1000 pb-32">
            {/* Professional Header Node */}
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-8 py-6 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/20">
                        < BedDouble size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">{displayName}</h1>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-1.5 flex items-center gap-2">
                            <Activity size={10} className="animate-pulse" /> 
                            Management Terminal Active
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] border-primary/20 text-primary bg-primary/5 uppercase tracking-widest">
                        <ShieldCheck size={14} className="mr-2" /> Node AM-04 Verified
                    </Badge>
                </div>
            </header>

            <main className="flex-1 flex flex-col items-center justify-center p-8 md:p-12 text-center max-w-2xl mx-auto space-y-10">
                <div className="relative">
                    <div className="absolute inset-0 bg-primary/10 rounded-full blur-[100px] animate-pulse"></div>
                    <div className="relative size-32 rounded-[3rem] bg-secondary flex items-center justify-center border-2 border-dashed border-border group overflow-hidden">
                        <Sparkles size={48} className="text-muted-foreground opacity-20 group-hover:opacity-40 group-hover:scale-110 transition-all duration-1000" />
                    </div>
                </div>

                <div className="space-y-4">
                    <h2 className="text-4xl font-black uppercase tracking-tighter text-foreground leading-none">
                        Command Deck <br/> <span className="text-primary">Under Construction</span>
                    </h2>
                    <p className="text-sm font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                        The Hospitality Management Manifest is being synchronized with the national grid. 
                        Live reservations, asset control, and financial auditing modules will be initialized shortly.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full pt-6">
                    <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 text-left space-y-2 group hover:border-primary/30 transition-all">
                        <span className="text-[9px] font-black text-primary uppercase tracking-widest">Protocol 01</span>
                        <h4 className="font-black text-sm uppercase">Guest Ledger</h4>
                        <p className="text-[10px] font-bold text-muted-foreground opacity-60 uppercase">Real-time occupancy tracking</p>
                    </div>
                    <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 text-left space-y-2 group hover:border-primary/30 transition-all">
                        <span className="text-[9px] font-black text-primary uppercase tracking-widest">Protocol 02</span>
                        <h4 className="font-black text-sm uppercase">Asset Manager</h4>
                        <p className="text-[10px] font-bold text-muted-foreground opacity-60 uppercase">Room nodes & rates sync</p>
                    </div>
                </div>

                <Button variant="outline" className="rounded-xl h-12 px-8 font-black uppercase tracking-widest text-[10px] border-border" asChild>
                    <Link href="/dashboard">Back to Main Hub</Link>
                </Button>
            </main>

            <div className="fixed bottom-10 left-0 right-0 flex justify-center opacity-20 hover:opacity-40 transition-opacity">
                <p className="text-[10px] font-black uppercase tracking-[0.4em]">Eatalyft Hospitality Core v2.0.4</p>
            </div>
        </div>
    );
}
