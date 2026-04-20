'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useUser } from '@/firebase';
import { doc, getDoc, updateDoc, collection, query, where, orderBy, getDocs, Timestamp } from 'firebase/firestore';
import { useBusStore } from '@/store/busStore';
import { BusTrip } from '@/lib/types/bus';
import { formatXAF, formatTripDate, formatTime, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
    Bus, MapPin, Clock, Wifi, Wind, Zap, ArrowRight,
    Calendar, ChevronLeft, AlertCircle, RefreshCw, History,
    Navigation, ChevronDown, Users,
} from 'lucide-react';
import Link from 'next/link';

const CAMEROON_CITIES = [
    'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua',
    'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe',
    'Dschang', 'Foumban', 'Kumba', 'Edéa', 'Nkongsamba', 'Mbalmayo',
];

const AMENITY_ICONS: Record<string, React.ReactNode> = {
    AC: <Wind className="size-3" />,
    WiFi: <Wifi className="size-3" />,
    'USB Charging': <Zap className="size-3" />,
};

const BUS_TYPE_COLORS: Record<string, string> = {
    VIP: 'bg-amber-500/10 text-amber-600 border-amber-500/30',
    Executive: 'bg-purple-500/10 text-purple-600 border-purple-500/30',
    Standard: 'bg-blue-500/10 text-blue-600 border-blue-500/30',
};

function SeatBadge({ count }: { count: number }) {
    if (count === 0) return <Badge className="text-[10px] bg-red-500/10 text-red-600 border-red-500/30">Sold Out</Badge>;
    const cls =
        count > 20 ? 'text-green-600 bg-green-500/10 border-green-500/20' :
        count >= 5  ? 'text-amber-600 bg-amber-500/10 border-amber-500/20' :
                     'text-red-600 bg-red-500/10 border-red-500/20';
    const label = count <= 4 ? `${count} left — hurry!` : `${count} seats left`;
    return <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border', cls)}>{label}</span>;
}

function CardSkeleton() {
    return (
        <div className="rounded-2xl border border-border bg-card p-5 animate-pulse space-y-4">
            <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-muted" />
                <div className="space-y-2 flex-1">
                    <div className="h-3 bg-muted rounded w-1/3" />
                    <div className="h-3 bg-muted rounded w-1/5" />
                </div>
                <div className="h-5 bg-muted rounded w-14" />
            </div>
            <div className="flex items-center gap-3">
                <div className="h-8 bg-muted rounded w-16" />
                <div className="flex-1 h-px bg-muted" />
                <div className="h-8 bg-muted rounded w-16" />
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-border">
                <div className="h-7 bg-muted rounded w-24" />
                <div className="h-9 bg-muted rounded w-28" />
            </div>
        </div>
    );
}

function groupTripsByDate(trips: BusTrip[]) {
    const today = new Date().toISOString().split('T')[0];
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().split('T')[0];
    return {
        today: trips.filter(t => t.departureDate === today),
        tomorrow: trips.filter(t => t.departureDate === tomorrow),
        later: trips.filter(t => t.departureDate > tomorrow),
    };
}

function SectionHeader({ label }: { label: string }) {
    return (
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground px-1 mt-6 mb-2 first:mt-0">
            {label}
        </p>
    );
}

function TripCard({ trip, onSelect }: { trip: BusTrip; onSelect: (t: BusTrip) => void }) {
    const booked = trip.availableSeats === 0;
    return (
        <div className={cn(
            "rounded-2xl border bg-card shadow-sm space-y-0 overflow-hidden transition-all duration-200",
            !booked && "hover:border-primary/40 hover:shadow-md cursor-pointer"
        )}>
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                        <Bus className="size-5 text-primary" />
                    </div>
                    <div>
                        <p className="font-black text-sm uppercase tracking-tighter leading-tight">{trip.busCompany ?? 'Bus Company'}</p>
                        {trip.busNumber && <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{trip.busNumber}</p>}
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {trip.busType && (
                        <Badge variant="outline" className={cn('text-[9px] font-black uppercase', BUS_TYPE_COLORS[trip.busType] ?? '')}>
                            {trip.busType}
                        </Badge>
                    )}
                </div>
            </div>

            {/* Route */}
            <div className="flex items-center gap-3 px-5 py-2">
                <div className="text-center min-w-[60px]">
                    <p className="font-black text-xl tracking-tighter">{(trip.from ?? '').substring(0, 3).toUpperCase()}</p>
                    <p className="text-[10px] font-bold text-muted-foreground">{formatTime(trip.departureTime ?? '')}</p>
                </div>
                <div className="flex-1 flex items-center gap-1">
                    <div className="h-px flex-1 border-t-2 border-dashed border-border" />
                    <ArrowRight className="size-3 text-muted-foreground flex-shrink-0" />
                    <div className="h-px flex-1 border-t-2 border-dashed border-border" />
                </div>
                <div className="text-center min-w-[60px]">
                    <p className="font-black text-xl tracking-tighter">{(trip.to ?? '').substring(0, 3).toUpperCase()}</p>
                    <p className="text-[10px] font-bold text-muted-foreground">{trip.arrivalTime ? formatTime(trip.arrivalTime) : 'est.'}</p>
                </div>
            </div>

            {/* Full city names */}
            <p className="text-[10px] font-bold text-muted-foreground px-5 pb-1">{trip.from} → {trip.to}</p>

            {/* Date + amenities */}
            <div className="flex items-center justify-between px-5 pb-3">
                <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-bold">
                    <Calendar className="size-3" />
                    <span>{formatTripDate(trip.departureDate ?? '')}</span>
                </div>
                <div className="flex items-center gap-1">
                    {(trip.amenities ?? []).slice(0, 3).map((a) => (
                        <span key={a} className="flex items-center gap-0.5 text-[9px] text-muted-foreground bg-muted rounded px-1.5 py-0.5" title={a}>
                            {AMENITY_ICONS[a] ?? <Clock className="size-3" />}
                        </span>
                    ))}
                </div>
            </div>

            {/* Price + CTA */}
            <div className="flex items-center justify-between px-5 py-4 border-t border-border bg-muted/30">
                <div>
                    <p className="text-xl font-black text-primary tracking-tighter">{formatXAF(trip.baseFare ?? 0)}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                        <Users className="size-3 text-muted-foreground" />
                        <SeatBadge count={trip.availableSeats ?? 0} />
                    </div>
                </div>
                <Button
                    onClick={() => !booked && onSelect(trip)}
                    disabled={booked}
                    className={cn(
                        "rounded-xl font-black uppercase tracking-widest text-[10px] gap-2 shadow-lg shadow-primary/20",
                        booked && "opacity-50 cursor-not-allowed"
                    )}
                    size="sm"
                >
                    {booked ? 'Sold Out' : <>Select Seats <ArrowRight className="size-3.5" /></>}
                </Button>
            </div>
        </div>
    );
}

export default function BusPage() {
    const router = useRouter();
    const db = useFirestore();
    const { user } = useUser();
    const store = useBusStore();

    const [allTrips, setAllTrips] = useState<BusTrip[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [showCityPicker, setShowCityPicker] = useState(false);
    const detectedCity = store.detectedCity;
    const locationStatus = store.locationStatus;
    const destinationFilter = store.destinationFilter;
    const hasFetched = useRef(false);

    // ── Reverse geocode lat/lon → city name ──────────────────────────────
    const reverseGeocode = useCallback(async (lat: number, lon: number): Promise<string | null> => {
        try {
            const res = await fetch(
                `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`,
                { headers: { 'User-Agent': 'EataLyft/1.0' } }
            );
            const data = await res.json();
            const addr = data?.address;
            return addr?.city || addr?.town || addr?.state_district || null;
        } catch {
            return null;
        }
    }, []);

    // ── Fetch trips for a given departure city ────────────────────────────
    const fetchTrips = useCallback(async (city: string) => {
        if (!db) return;
        setLoading(true);
        setError(null);
        try {
            const start = new Date();
            start.setHours(0, 0, 0, 0);
            const q = query(
                collection(db, 'trips'),
                where('departureAt', '>=', Timestamp.fromDate(start)),
                orderBy('departureAt', 'asc')
            );
            const snap = await getDocs(q);

            // Batch-fetch agency names
            const agencyIds = [...new Set(snap.docs.map(d => d.data().agencyId).filter(Boolean))];
            const agencyNames: Record<string, string> = {};
            await Promise.all(
                agencyIds.map(async (aid) => {
                    try {
                        const aSnap = await getDoc(doc(db, 'agencies', aid));
                        if (aSnap.exists()) agencyNames[aid] = aSnap.data()?.name ?? aid;
                    } catch { /* ignore */ }
                })
            );

            const mapped: BusTrip[] = snap.docs.map(d => {
                const data = d.data();
                const depAt = data.departureAt?.toDate
                    ? data.departureAt.toDate()
                    : data.departureAt?.seconds
                        ? new Date(data.departureAt.seconds * 1000)
                        : new Date();
                const booked = data.bookedSeats?.length ?? data.occupancy ?? 0;
                const available = Math.max(0, (data.totalSeats ?? 0) - booked);
                const busClass = data.busClass ?? 'classic';
                const busType = busClass === 'vip' ? 'VIP'
                    : (busClass === '75' || busClass === '65' ? 'Executive' : 'Standard');
                return {
                    id: d.id,
                    from: data.origin ?? '',
                    to: data.destination ?? '',
                    departureDate: depAt.toISOString().split('T')[0],
                    departureTime: depAt.toTimeString().substring(0, 5),
                    arrivalTime: '',
                    totalSeats: data.totalSeats ?? 0,
                    availableSeats: available,
                    seats: [],
                    baseFare: data.price ?? 0,
                    status: data.status ?? 'scheduled',
                    createdBy: data.agencyId ?? '',
                    createdAt: data.createdAt ?? null,
                    updatedAt: data.updatedAt ?? null,
                    amenities: data.amenities ?? [],
                    busType,
                    busNumber: data.busNumber ?? '',
                    busCompany: agencyNames[data.agencyId] ?? data.agencyId ?? 'Bus Company',
                } as BusTrip;
            });

            // Client-side filters: exclude cancelled/completed, then filter by origin
            const active = mapped.filter(t => t.status !== 'cancelled' && t.status !== 'completed');
            const filtered = city === '__all__'
                ? active
                : active.filter(t =>
                    (t.from ?? '').toLowerCase().trim() === city.toLowerCase().trim()
                );

            setAllTrips(filtered);
            store.setTrips(filtered);
        } catch {
            setError('Failed to load trips. Please check your connection.');
        } finally {
            setLoading(false);
        }
    }, [db, store]);

    // ── Location detection on mount ───────────────────────────────────────
    useEffect(() => {
        if (hasFetched.current) return;

        // If we have a cached city already — reuse it
        if (detectedCity && allTrips.length === 0) {
            hasFetched.current = true;
            fetchTrips(detectedCity);
            return;
        }
        if (detectedCity) return; // already detected + trips cached

        (async () => {
            // Step A: Try profile city
            if (user && db) {
                try {
                    const snap = await getDoc(doc(db, 'users', user.uid));
                    const profileCity = snap.exists() ? snap.data()?.city as string | undefined : undefined;
                    if (profileCity) {
                        store.setDetectedCity(profileCity);
                        store.setLocationStatus('detected');
                        hasFetched.current = true;
                        fetchTrips(profileCity);
                        return;
                    }
                } catch { /* ignore */ }
            }

            // Step B: Browser geolocation
            store.setLocationStatus('detecting');
            if (typeof navigator !== 'undefined' && navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    async (pos) => {
                        const city = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
                        if (city) {
                            store.setDetectedCity(city);
                            store.setLocationStatus('detected');
                            // Persist to profile
                            if (user && db) {
                                updateDoc(doc(db, 'users', user.uid), { city }).catch(() => {});
                            }
                            hasFetched.current = true;
                            fetchTrips(city);
                        } else {
                            store.setLocationStatus('denied');
                            setLoading(false);
                        }
                    },
                    () => {
                        store.setLocationStatus('denied');
                        setLoading(false);
                    },
                    { timeout: 8000, enableHighAccuracy: false }
                );
            } else {
                store.setLocationStatus('denied');
                setLoading(false);
            }
        })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, user]);

    const handleSelectTrip = (trip: BusTrip) => {
        store.setSelectedTrip(trip);
        router.push(`/trips/${trip.id}`);
    };

    const handleCitySelect = async (city: string) => {
        setShowCityPicker(false);
        store.setDetectedCity(city);
        store.setLocationStatus('manual');
        store.setDestinationFilter(null);
        if (user && db) {
            updateDoc(doc(db, 'users', user.uid), { city }).catch(() => {});
        }
        hasFetched.current = true;
        await fetchTrips(city);
    };

    const handleBrowseAll = async () => {
        store.setDestinationFilter(null);
        await fetchTrips('__all__');
    };

    // Client-side destination filter
    const trips = useMemo(() => {
        if (!destinationFilter) return allTrips;
        return allTrips.filter(t =>
            (t.to ?? '').toLowerCase().trim() === destinationFilter.toLowerCase().trim()
        );
    }, [allTrips, destinationFilter]);

    // Unique destinations from loaded trips
    const destinations = useMemo(() =>
        Array.from(new Set(allTrips.map(t => t.to).filter(Boolean))).sort() as string[],
    [allTrips]);

    const grouped = useMemo(() => groupTripsByDate(trips), [trips]);

    return (
        <div className="min-h-screen bg-background pb-32 font-display">
            {/* ── Header ───────────────────────────────────────────────── */}
            <div className="sticky top-0 z-20 bg-background/90 backdrop-blur-xl border-b border-border shadow-sm pt-safe">
                <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
                    <button onClick={() => router.back()} className="p-2.5 rounded-2xl hover:bg-muted transition-colors">
                        <ChevronLeft className="size-5" />
                    </button>
                    <div className="flex items-center gap-2">
                        <Bus className="size-5 text-primary" />
                        <h1 className="font-black text-lg uppercase tracking-tighter">Bus Tickets</h1>
                    </div>
                    <Link href="/history/bus" className="ml-auto flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
                        <History className="size-4" />
                        <span className="hidden sm:inline">My Bookings</span>
                    </Link>
                </div>

                {/* ── Location pill + destination chips ── */}
                {(locationStatus === 'detected' || locationStatus === 'manual') && detectedCity && (
                    <div className="max-w-2xl mx-auto px-4 pb-3 space-y-3">
                        {/* Departure pill */}
                        <button
                            onClick={() => setShowCityPicker(true)}
                            className="flex items-center gap-2 bg-primary/10 border border-primary/20 text-primary rounded-full px-4 py-1.5 text-[10px] font-black uppercase tracking-widest hover:bg-primary/20 transition-all"
                        >
                            <MapPin className="size-3.5" />
                            Departing from {detectedCity}
                            <ChevronDown className="size-3 opacity-60" />
                        </button>

                        {/* Destination chips */}
                        {destinations.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                                <button
                                    onClick={() => store.setDestinationFilter(null)}
                                    className={cn(
                                        "h-7 px-3 rounded-full font-black text-[9px] uppercase tracking-widest whitespace-nowrap shrink-0 transition-all border",
                                        !destinationFilter
                                            ? "bg-primary text-white border-primary shadow-lg shadow-primary/20"
                                            : "bg-background text-muted-foreground border-border hover:border-primary/40"
                                    )}
                                >
                                    All Destinations
                                </button>
                                {destinations.map(dest => (
                                    <button
                                        key={dest}
                                        onClick={() => store.setDestinationFilter(dest === destinationFilter ? null : dest)}
                                        className={cn(
                                            "h-7 px-3 rounded-full font-black text-[9px] uppercase tracking-widest whitespace-nowrap shrink-0 transition-all border",
                                            destinationFilter === dest
                                                ? "bg-primary text-white border-primary shadow-lg shadow-primary/20"
                                                : "bg-background text-muted-foreground border-border hover:border-primary/40"
                                        )}
                                    >
                                        {dest}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="max-w-2xl mx-auto px-4 py-5 space-y-2">

                {/* ── DETECTING state ──────────────────────────────────── */}
                {locationStatus === 'detecting' && loading && (
                    <div className="space-y-4">
                        <div className="flex items-center gap-3 py-4 px-1">
                            <div className="size-8 rounded-full bg-primary/20 flex items-center justify-center animate-pulse">
                                <Navigation className="size-4 text-primary" />
                            </div>
                            <div>
                                <p className="font-black text-sm uppercase tracking-tighter">Finding trips near you…</p>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Detecting your location</p>
                            </div>
                        </div>
                        {[1, 2, 3].map(i => <CardSkeleton key={i} />)}
                    </div>
                )}

                {/* ── LOADING (city known) ─────────────────────────────── */}
                {loading && locationStatus !== 'detecting' && (
                    <div className="space-y-4">
                        {[1, 2, 3].map(i => <CardSkeleton key={i} />)}
                    </div>
                )}

                {/* ── CITY PICKER fallback (denied / no location) ───────── */}
                {!loading && locationStatus === 'denied' && !detectedCity && (
                    <div className="space-y-5">
                        <div className="py-5 text-center">
                            <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                                <MapPin className="size-7 text-primary" />
                            </div>
                            <p className="font-black text-lg uppercase tracking-tighter">Where are you departing from?</p>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Tap your city to see available trips</p>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {CAMEROON_CITIES.map(city => (
                                <button
                                    key={city}
                                    onClick={() => handleCitySelect(city)}
                                    className="h-14 rounded-2xl border border-border bg-card font-black text-sm uppercase tracking-tighter hover:border-primary/50 hover:bg-primary/5 transition-all active:scale-95"
                                >
                                    {city}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* ── ERROR state ───────────────────────────────────────── */}
                {error && !loading && (
                    <div className="flex flex-col items-center gap-4 py-16 text-center">
                        <AlertCircle className="size-12 text-destructive opacity-60" />
                        <p className="text-sm font-bold text-muted-foreground">{error}</p>
                        <Button variant="outline" onClick={() => detectedCity && fetchTrips(detectedCity)} size="sm" className="rounded-xl gap-2">
                            <RefreshCw className="size-4" /> Try Again
                        </Button>
                    </div>
                )}

                {/* ── TRIPS loaded ──────────────────────────────────────── */}
                {!loading && !error && (locationStatus === 'detected' || locationStatus === 'manual') && (
                    <>
                        {trips.length === 0 ? (
                            <div className="flex flex-col items-center gap-5 py-20 text-center">
                                <div className="size-20 rounded-[2rem] bg-muted flex items-center justify-center">
                                    <Bus className="size-10 text-muted-foreground opacity-40" />
                                </div>
                                <div>
                                    <p className="font-black text-xl uppercase tracking-tighter">No Trips Found</p>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                                        {destinationFilter
                                            ? `No trips from ${detectedCity} to ${destinationFilter}`
                                            : `No trips departing from ${detectedCity}`}
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-2">More trips are added daily — check back soon.</p>
                                </div>
                                <div className="flex gap-3 flex-wrap justify-center">
                                    {destinationFilter && (
                                        <Button variant="outline" size="sm" className="rounded-xl font-black uppercase tracking-widest text-[10px]"
                                            onClick={() => store.setDestinationFilter(null)}>
                                            Clear Filter
                                        </Button>
                                    )}
                                    <Button size="sm" className="rounded-xl font-black uppercase tracking-widest text-[10px] gap-2"
                                        onClick={handleBrowseAll}>
                                        Browse All Destinations
                                    </Button>
                                    <Button variant="outline" size="sm" className="rounded-xl font-black uppercase tracking-widest text-[10px] gap-2"
                                        onClick={() => setShowCityPicker(true)}>
                                        <MapPin className="size-3.5" /> Change City
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.3em] px-1 mb-4">
                                    {trips.length} trip{trips.length !== 1 ? 's' : ''} available
                                    {destinationFilter ? ` to ${destinationFilter}` : ''}
                                </p>

                                {grouped.today.length > 0 && (
                                    <>
                                        <SectionHeader label={`Today · ${new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`} />
                                        {grouped.today.map(t => <TripCard key={t.id} trip={t} onSelect={handleSelectTrip} />)}
                                    </>
                                )}

                                {grouped.tomorrow.length > 0 && (
                                    <>
                                        <SectionHeader label={`Tomorrow · ${new Date(Date.now() + 86_400_000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`} />
                                        {grouped.tomorrow.map(t => <TripCard key={t.id} trip={t} onSelect={handleSelectTrip} />)}
                                    </>
                                )}

                                {grouped.later.length > 0 && (
                                    <>
                                        <SectionHeader label="Upcoming" />
                                        {grouped.later.map(t => <TripCard key={t.id} trip={t} onSelect={handleSelectTrip} />)}
                                    </>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* ── City Picker Modal ─────────────────────────────────────── */}
            <Dialog open={showCityPicker} onOpenChange={setShowCityPicker}>
                <DialogContent className="max-w-sm rounded-[2rem] border-border/50">
                    <DialogHeader>
                        <DialogTitle className="font-black uppercase tracking-tighter text-center">
                            Change Departure City
                        </DialogTitle>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-2 pt-2">
                        {CAMEROON_CITIES.map(city => (
                            <button
                                key={city}
                                onClick={() => handleCitySelect(city)}
                                className={cn(
                                    "h-12 rounded-2xl border font-black text-sm uppercase tracking-tighter transition-all active:scale-95",
                                    detectedCity === city
                                        ? "bg-primary text-white border-primary shadow-lg shadow-primary/20"
                                        : "border-border bg-card hover:border-primary/40 hover:bg-primary/5"
                                )}
                            >
                                {city}
                            </button>
                        ))}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
