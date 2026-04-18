'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, getDoc, collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Bus, ArrowLeft, Activity, Clock, Users, MapPin,
    ChevronRight, LayoutDashboard, QrCode, BookOpen, Settings, Plus
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import StationNav from '@/components/station/station-nav';

type BusTrip = {
    id: string; origin: string; destination: string;
    price: number; occupancy: number; totalSeats: number;
    status: string; departureAt: any; busNumber?: string; busClass?: string;
};

export default function StationTripsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const [agencyId, setAgencyId] = useState<string | null>(null);
    const [stationName, setStationName] = useState('');
    const [isReady, setIsReady] = useState(false);

    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) {
                const d = snap.data();
                setAgencyId(d.managedAgencyId);
                setStationName(d.stationName || '');
            }
            setIsReady(true);
        });
    }, [user, firestore]);

    const tripsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(collection(firestore, 'trips'), where('agencyId', '==', agencyId), orderBy('departureAt', 'desc'));
    }, [agencyId, firestore]);

    const { data: allTrips, isLoading: isTripsLoading } = useCollection<BusTrip>(tripsQuery);
    const trips = allTrips?.filter(t => t.id !== '_init') ?? [];

    if (isUserLoading || !isReady || isTripsLoading) return <LoadingSpinner />;

    const statusColor = (s: string) =>
        s === 'completed' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
        s === 'scheduled' ? "bg-blue-500/10 text-blue-500 border-blue-500/20" :
        s === 'cancelled' ? "bg-red-500/10 text-red-500 border-red-500/20" :
        "bg-amber-500/10 text-amber-500 border-amber-500/20";

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground">
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-10">
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <div>
                        <span className="text-sm font-black tracking-tighter uppercase block">Station Portal</span>
                        <span className="text-[9px] font-bold text-primary uppercase tracking-widest">{stationName}</span>
                    </div>
                </div>
                <nav className="flex-1 space-y-1">
                    {[
                        { icon: LayoutDashboard, label: 'Dashboard', href: '/station/dashboard' },
                        { icon: Activity, label: 'Missions', href: '/station/trips', active: true },
                        { icon: QrCode, label: 'Scanner', href: '/station/scan' },
                        { icon: BookOpen, label: 'Bookings', href: '/station/bookings' },
                        { icon: Settings, label: 'Profile', href: '/station/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-11 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} /> {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col pb-32 overflow-x-hidden">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Mission Registry</p>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Trips</h1>
                        </div>
                    </div>
                    <Button
                        onClick={() => router.push('/station/trips/new')}
                        className="rounded-2xl h-11 px-5 font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2"
                    >
                        <Plus size={16} /> Schedule
                    </Button>
                </header>

                <div className="p-6 space-y-4 max-w-4xl mx-auto w-full">
                    {trips.length === 0 ? (
                        <div className="py-40 text-center flex flex-col items-center gap-6 opacity-30 border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Bus size={64} />
                            <p className="font-black text-xl uppercase tracking-tighter">No Missions</p>
                        </div>
                    ) : trips.map(trip => (
                        <div key={trip.id} className="bg-card border border-border/50 rounded-[2rem] p-5">
                            <div className="flex items-start gap-4 mb-3">
                                <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                    <Bus size={24} className="text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-black text-base uppercase tracking-tighter">{trip.origin} → {trip.destination}</p>
                                    {trip.busNumber && (
                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{trip.busNumber}</p>
                                    )}
                                </div>
                                <Badge className={cn("font-black text-[8px] uppercase h-5 shrink-0", statusColor(trip.status))}>
                                    {trip.status}
                                </Badge>
                            </div>
                            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-border/50">
                                <div className="flex items-center gap-2">
                                    <Clock size={12} className="text-muted-foreground shrink-0" />
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase">
                                        {trip.departureAt?.toDate ? format(trip.departureAt.toDate(), 'MMM d, HH:mm') : '—'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Users size={12} className="text-muted-foreground shrink-0" />
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase">{trip.occupancy ?? 0}/{trip.totalSeats}</p>
                                </div>
                                <div className="flex items-center gap-2 justify-end">
                                    <p className="text-[10px] font-black text-primary">{Number(trip.price).toLocaleString()} XAF</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </main>
            <StationNav />
        </div>
    );
}
