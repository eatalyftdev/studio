
'use client';

import React from 'react';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BedDouble, Users, Wallet, Star, Calendar, Activity, ShieldCheck, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function HotelDashboard() {
    const { user } = useUser();
    const firestore = useFirestore();

    const hotelRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'hotels', user.uid);
    }, [user, firestore]);

    const { data: hotel, isLoading } = useDoc<any>(hotelRef);

    if (isLoading) return <LoadingSpinner />;
    if (!hotel) return <div className="p-20 text-center uppercase font-black opacity-20">Identity Node Missing</div>;

    return (
        <div className="w-full flex flex-col bg-background font-display animate-in fade-in duration-1000 pb-32">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-8 py-6 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/20">
                        <BedDouble size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">{hotel.name}</h1>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-1.5 flex items-center gap-2">
                            <Activity size={10} className="animate-pulse" /> 
                            Mission Terminal Active
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] border-primary/20 text-primary bg-primary/5 uppercase tracking-widest">
                        <ShieldCheck size={14} className="mr-2" /> Protocol Node AM-04
                    </Badge>
                </div>
            </header>

            <main className="max-w-7xl mx-auto w-full p-8 md:p-12 space-y-12">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    <Card className="rounded-[2.5rem] bg-card border border-border/50 p-8 shadow-sm group hover:border-primary/30 transition-all">
                        <div className="flex justify-between items-start mb-6">
                            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-inner"><Users size={28}/></div>
                            <Badge className="bg-green-500/10 text-green-500 font-black text-[10px]">+12%</Badge>
                        </div>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Active Occupancy</p>
                        <h3 className="text-4xl font-black tracking-tighter mt-1">24 <span className="text-lg opacity-40">Nodes</span></h3>
                    </Card>
                    <Card className="rounded-[2.5rem] bg-card border border-border/50 p-8 shadow-sm group hover:border-primary/30 transition-all">
                        <div className="flex justify-between items-start mb-6">
                            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-inner"><Wallet size={28}/></div>
                            <Badge className="bg-blue-500/10 text-blue-500 font-black text-[10px]">EataPay</Badge>
                        </div>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Settled Revenue</p>
                        <h3 className="text-4xl font-black tracking-tighter mt-1">₣1.2M</h3>
                    </Card>
                    <Card className="rounded-[2.5rem] bg-card border border-border/50 p-8 shadow-sm group hover:border-primary/30 transition-all">
                        <div className="flex justify-between items-start mb-6">
                            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-inner"><Star size={28}/></div>
                            <Badge className="bg-amber-500/10 text-amber-500 font-black text-[10px]">Elite</Badge>
                        </div>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Guest Verdict</p>
                        <h3 className="text-4xl font-black tracking-tighter mt-1">4.9</h3>
                    </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                    <div className="lg:col-span-8 space-y-8">
                        <Card className="rounded-[3rem] border border-border/50 bg-card overflow-hidden shadow-sm">
                            <CardHeader className="p-8 bg-secondary/30 border-b border-border/10">
                                <CardTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-3"><Calendar size={20} className="text-primary"/> Reservation Manifest</CardTitle>
                            </CardHeader>
                            <CardContent className="p-20 text-center opacity-20 grayscale">
                                <Users size={64} className="mx-auto mb-4" />
                                <p className="text-[10px] font-black uppercase tracking-widest">Scanning Grid for Bookings...</p>
                            </CardContent>
                        </Card>
                    </div>
                    <div className="lg:col-span-4 space-y-8">
                        <Card className="rounded-[3rem] border border-border/50 bg-card p-8 space-y-8">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Identity Node</h3>
                            <div className="space-y-6">
                                <div className="flex items-center gap-4">
                                    <MapPin size={18} className="text-primary" />
                                    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground truncate">{hotel.address}</p>
                                </div>
                                <div className="space-y-3">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-40">Active Nodes (Amenities)</p>
                                    <div className="flex flex-wrap gap-2">
                                        {hotel.amenities?.map((a: string) => (
                                            <Badge key={a} variant="secondary" className="text-[8px] font-black uppercase tracking-tighter bg-secondary/50">{a}</Badge>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </Card>
                    </div>
                </div>
            </main>
        </div>
    );
}
