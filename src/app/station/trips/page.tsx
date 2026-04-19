'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, getDoc, collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Bus, ArrowLeft, Activity, Clock, Users, ChevronRight,
    LayoutDashboard, QrCode, BookOpen, Settings, Plus, Armchair, MapPin,
    CheckCircle2, XCircle, Loader2
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import StationNav from '@/components/station/station-nav';
import { useToast } from '@/hooks/use-toast';

type BusTrip = {
    id: string; origin: string; destination: string;
    price: number; occupancy: number; totalSeats: number;
    status: string; departureAt: any; busNumber?: string; busClass?: string;
    bookedSeats?: string[]; pendingSeats?: string[];
    stationName?: string;
};

const statusColor = (s: string) =>
    s === 'completed'   ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
    s === 'scheduled'   ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
    s === 'boarding'    ? 'bg-primary/10 text-primary border-primary/20' :
    s === 'in_progress' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
    s === 'cancelled'   ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                          'bg-secondary text-muted-foreground border-border/50';

export default function StationTripsPage() {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [agencyId, setAgencyId] = useState<string | null>(null);
    const [stationId, setStationId] = useState<string | null>(null);
    const [stationName, setStationName] = useState('');
    const [isReady, setIsReady] = useState(false);
    const [actionLoading, setActionLoading] = useState<{ tripId: string; status: string } | null>(null);

    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) {
                const d = snap.data();
                setAgencyId(d.managedAgencyId);
                setStationId(d.stationId || null);
                setStationName(d.stationName || '');
            }
            setIsReady(true);
        });
    }, [user, firestore]);

    const handleTripAction = async (tripId: string, status: 'completed' | 'cancelled') => {
        if (!auth?.currentUser) return;
        setActionLoading({ tripId, status });
        try {
            const idToken = await auth.currentUser.getIdToken();
            const res = await fetch('/api/trips/update-status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                body: JSON.stringify({ tripId, status, stationId }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                toast({ variant: 'destructive', title: 'Failed', description: data.error });
                return;
            }
            toast({ title: 'Done', description: status === 'completed' ? 'Trip completed — passengers emailed.' : 'Trip cancelled — passengers notified.' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        } finally {
            setActionLoading(null);
        }
    };

    const tripsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(collection(firestore, 'trips'), where('agencyId', '==', agencyId), orderBy('departureAt', 'desc'));
    }, [agencyId, firestore]);

    const { data: allTrips, isLoading: isTripsLoading } = useCollection<BusTrip>(tripsQuery);
    const trips = allTrips?.filter(t => t.id !== '_init') ?? [];

    if (isUserLoading || !isReady || isTripsLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground">

            {/* Desktop sidebar */}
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
                        { icon: Activity,        label: 'Missions',  href: '/station/trips', active: true },
                        { icon: QrCode,          label: 'Scanner',   href: '/station/scan' },
                        { icon: BookOpen,        label: 'Bookings',  href: '/station/bookings' },
                        { icon: Settings,        label: 'Profile',   href: '/station/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            'w-full flex items-center gap-4 px-4 h-11 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all',
                            item.active ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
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
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-xs leading-relaxed">
                                Schedule a trip to start collecting bookings.
                            </p>
                        </div>
                    ) : trips.map(trip => {
                        const booked  = trip.bookedSeats?.length ?? 0;
                        const pending = trip.pendingSeats?.length ?? 0;
                        const total   = trip.totalSeats ?? 0;
                        const open    = total - booked - pending;
                        const pct     = total > 0 ? Math.round((booked / total) * 100) : 0;
                        const depDate = trip.departureAt?.toDate?.() ?? null;

                        const isInAction = !!actionLoading && actionLoading.tripId === trip.id;
                        const showControls = ['scheduled', 'boarding', 'in_progress'].includes(trip.status);

                        return (
                            <div
                                key={trip.id}
                                className="group block bg-card border border-border/50 hover:border-primary/30 hover:shadow-xl transition-all duration-500 rounded-[2rem] p-5"
                            >
                            <Link href={`/station/trips/${trip.id}`} className="block active:scale-[0.99]">
                                {/* Top row */}
                                <div className="flex items-start gap-4 mb-4">
                                    <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 group-hover:bg-primary group-hover:border-transparent transition-all duration-500">
                                        <Bus size={24} className="text-primary group-hover:text-white transition-colors" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-black text-base uppercase tracking-tighter">
                                            {trip.origin} <span className="text-muted-foreground/40">→</span> {trip.destination}
                                        </p>
                                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                                            {trip.busNumber && (
                                                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                    Bus #{trip.busNumber}
                                                </span>
                                            )}
                                            {depDate && (
                                                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1">
                                                    <Clock size={9} /> {format(depDate, 'MMM d · HH:mm')}
                                                </span>
                                            )}
                                            {trip.stationName && (
                                                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1">
                                                    <MapPin size={9} /> {trip.stationName}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Badge className={cn('font-black text-[8px] uppercase h-6 border', statusColor(trip.status))}>
                                            {trip.status}
                                        </Badge>
                                        <div className="size-8 rounded-xl bg-secondary flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1">
                                            <ChevronRight size={14} className="text-primary" />
                                        </div>
                                    </div>
                                </div>

                                {/* Seat counts */}
                                <div className="grid grid-cols-3 gap-2 mb-4">
                                    <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-primary/5 border border-primary/10">
                                        <div className="size-2 rounded-full bg-primary shrink-0" />
                                        <div>
                                            <p className="text-base font-black text-primary leading-none">{booked}</p>
                                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Paid</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-amber-500/5 border border-amber-500/10">
                                        <div className="size-2 rounded-full bg-amber-500 shrink-0" />
                                        <div>
                                            <p className="text-base font-black text-amber-500 leading-none">{pending}</p>
                                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Unpaid</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/10">
                                        <div className="size-2 rounded-full bg-emerald-500 shrink-0" />
                                        <div>
                                            <p className="text-base font-black text-emerald-500 leading-none">{open}</p>
                                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Free</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Occupancy bar */}
                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-center px-0.5">
                                        <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest flex items-center gap-1">
                                            <Users size={9} /> Load {pct}%
                                        </span>
                                        <span className="text-[8px] font-black uppercase tracking-tighter">
                                            {booked}/{total} <span className="opacity-40">seats</span>
                                        </span>
                                    </div>
                                    <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-primary transition-all [transition-duration:1200ms] ease-out"
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            </Link>

                            {/* Inline action controls */}
                            {showControls && (
                                <div className="flex gap-2 mt-4 pt-4 border-t border-border/50">
                                    {trip.status === 'in_progress' && (
                                        <button
                                            onClick={() => handleTripAction(trip.id, 'completed')}
                                            disabled={isInAction || !!actionLoading}
                                            className="flex-1 flex items-center justify-center gap-2 h-10 rounded-2xl bg-teal-500/10 border border-teal-500/30 text-teal-600 text-[9px] font-black uppercase tracking-widest transition-all hover:brightness-95 active:scale-95 disabled:opacity-40"
                                        >
                                            {isInAction && actionLoading?.status === 'completed' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                                            Complete
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleTripAction(trip.id, 'cancelled')}
                                        disabled={isInAction || !!actionLoading}
                                        className="flex-1 flex items-center justify-center gap-2 h-10 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-600 text-[9px] font-black uppercase tracking-widest transition-all hover:brightness-95 active:scale-95 disabled:opacity-40"
                                    >
                                        {isInAction && actionLoading?.status === 'cancelled' ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
                                        Cancel
                                    </button>
                                </div>
                            )}
                            </div>
                        );
                    })}
                </div>
            </main>

            <StationNav />
        </div>
    );
}
