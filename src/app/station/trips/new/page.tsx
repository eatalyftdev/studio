'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, where, doc, serverTimestamp, Timestamp, getDoc } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
    ArrowLeft, MapPin, Calendar as CalendarIcon, Clock, Bus, CheckCircle2,
    Zap, CircleDot, Hash, Star, LayoutGrid, ChevronRight, ArrowRight,
    Activity, Globe, ShieldAlert, Plus
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import SeatMap from '@/components/bus/seat-map';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import StationNav from '@/components/station/station-nav';

const tripSchema = z.object({
    origin: z.string().min(1, 'Origin is required'),
    destination: z.string().min(1, 'Destination is required'),
    departureDate: z.string().min(1, 'Date is required'),
    departureTime: z.string().min(1, 'Time is required'),
    price: z.coerce.number().min(100, 'Minimum price is ₣100'),
    totalSeats: z.coerce.number().min(1, 'Seats required'),
    busNumber: z.string().min(1, 'Bus number is required'),
    busClass: z.string(),
});

type TripFormValues = z.infer<typeof tripSchema>;

type VehicleAsset = {
    id: string;
    vehicleDetails: { model: string; licensePlate: string; type: string; seater?: number };
    status: string;
};

type AgencyProfile = { id: string; name: string; operatingCities: string[] };

export default function StationScheduleTripPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();

    const [isSaving, setIsSaving] = useState(false);
    const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
    const [agencyId, setAgencyId] = useState<string | null>(null);
    const [stationName, setStationName] = useState('');
    const [isProfileReady, setIsProfileReady] = useState(false);

    // Resolve sub-manager's agency and station
    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) {
                const d = snap.data();
                setAgencyId(d.managedAgencyId ?? null);
                setStationName(d.stationName ?? '');
            }
            setIsProfileReady(true);
        });
    }, [user, firestore]);

    const agencyRef = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return doc(firestore, 'agencies', agencyId);
    }, [agencyId, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);

    const vehiclesQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(
            collection(firestore, 'fleet', agencyId, 'assets'),
            where('status', '==', 'available')
        );
    }, [agencyId, firestore]);

    const { data: rawVehicles, isLoading: isVehiclesLoading } = useCollection<VehicleAsset>(vehiclesQuery);
    const vehicles = useMemo(() => rawVehicles?.filter(v => v.id !== '_init') ?? [], [rawVehicles]);

    const form = useForm<TripFormValues>({
        resolver: zodResolver(tripSchema),
        defaultValues: {
            origin: '',
            destination: '',
            departureDate: new Date().toISOString().split('T')[0],
            departureTime: '08:30',
            price: 8500,
            totalSeats: 75,
            busNumber: '',
            busClass: 'classic',
        },
    });

    // Pre-fill origin with the station's city once profile is ready
    useEffect(() => {
        if (!stationName) return;
        // Extract just the city name (stationName may be e.g. "Commercial Ave, Douala")
        const city = stationName.includes(',')
            ? stationName.split(',').pop()?.trim() ?? stationName
            : stationName;
        // Try to match against agency cities first
        const cities = agency?.operatingCities ?? [];
        const matched = cities.find(c => c.toLowerCase() === city.toLowerCase()) ?? stationName;
        form.setValue('origin', matched);
        // Set a different default destination if possible
        const others = cities.filter(c => c !== matched);
        if (others.length > 0) form.setValue('destination', others[0]);
    }, [stationName, agency, form]);

    const handleVehicleSelect = (v: VehicleAsset) => {
        setSelectedVehicleId(v.id);
        form.setValue('busClass', v.vehicleDetails.type || 'classic');
        form.setValue('totalSeats', v.vehicleDetails.seater ?? (v.vehicleDetails.type === 'vip' ? 65 : 75));
        if (v.vehicleDetails.licensePlate !== 'TBD') {
            form.setValue('busNumber', v.vehicleDetails.licensePlate);
        }
    };

    const onSubmit = async (data: TripFormValues) => {
        if (!agencyId || !firestore || !user) {
            toast({ variant: 'destructive', title: 'Not Ready', description: 'Profile not loaded yet.' });
            return;
        }
        if (!selectedVehicleId) {
            toast({ variant: 'destructive', title: 'No Vehicle', description: 'Select a verified vehicle before scheduling.' });
            return;
        }

        setIsSaving(true);
        const selectedVehicle = vehicles.find(v => v.id === selectedVehicleId);

        try {
            const [year, month, day] = data.departureDate.split('-').map(Number);
            const [hours, minutes] = data.departureTime.split(':').map(Number);
            const departureAt = Timestamp.fromDate(new Date(year, month - 1, day, hours, minutes));

            const tripData = {
                agencyId,
                stationId: user.uid,
                stationName,
                origin: data.origin,
                destination: data.destination,
                departureAt,
                price: Number(data.price),
                totalSeats: Number(data.totalSeats),
                occupancy: 0,
                bookedSeats: [],
                pendingSeats: [],
                status: 'scheduled',
                vehicleId: selectedVehicleId,
                busNumber: data.busNumber,
                busClass: data.busClass,
                vehicleDetails: {
                    model: selectedVehicle?.vehicleDetails.model ?? '',
                    plate: data.busNumber,
                },
                createdAt: serverTimestamp(),
                createdByStation: true,
            };

            const tripCol = collection(firestore, 'trips');
            const docRef = await addDocumentNonBlocking(tripCol, tripData);
            if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });

            toast({ title: 'Mission Scheduled', description: `Trip ${data.busNumber} added to the registry.` });
            router.push('/station/trips');
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        } finally {
            setIsSaving(false);
        }
    };

    const watchValues = form.watch();
    const operatingCities = agency?.operatingCities ?? [];

    if (isUserLoading || !isProfileReady || isAgencyLoading || isVehiclesLoading) return <LoadingSpinner />;

    return (
        <div className="min-h-screen bg-background text-foreground font-display flex flex-col animate-in fade-in duration-700">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4">
                <div className="max-w-4xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <h1 className="text-xl font-black uppercase tracking-tighter">Schedule Mission</h1>
                            <p className="text-[10px] font-bold text-primary uppercase tracking-widest mt-0.5">
                                {stationName || 'Station Portal'}
                            </p>
                        </div>
                    </div>
                    <Badge variant="outline" className="h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase tracking-widest text-[10px] hidden sm:flex gap-2">
                        <MapPin size={12} /> {stationName}
                    </Badge>
                </div>
            </header>

            <main className="max-w-4xl mx-auto w-full p-6 pb-40 grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-7 space-y-10">
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} id="trip-form" className="space-y-10">

                            {/* Route */}
                            <section className="space-y-4">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Route</h2>
                                <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-10 relative overflow-hidden">
                                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent" />
                                    <div className="absolute left-[3.25rem] top-24 bottom-32 w-px border-l-2 border-dashed border-border/50" />

                                    {/* Origin — locked to station city */}
                                    <div className="flex items-center gap-6 relative z-10">
                                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20 shrink-0">
                                            <CircleDot size={22} className="animate-pulse" />
                                        </div>
                                        <div className="flex-1">
                                            <Label className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mb-2 block ml-1">
                                                Departure Terminal
                                            </Label>
                                            {operatingCities.length > 0 ? (
                                                <div className="relative">
                                                    <select
                                                        className="w-full bg-secondary/30 border border-transparent focus:border-primary/30 rounded-2xl h-14 px-5 font-black text-sm uppercase tracking-widest outline-none appearance-none cursor-pointer shadow-inner"
                                                        {...form.register('origin')}
                                                    >
                                                        {operatingCities.map(city => (
                                                            <option key={city} value={city}>{city}</option>
                                                        ))}
                                                    </select>
                                                    <ChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground rotate-90 pointer-events-none" />
                                                </div>
                                            ) : (
                                                <div className="h-14 flex items-center px-5 rounded-2xl bg-primary/5 border border-primary/20">
                                                    <span className="font-black text-sm uppercase tracking-widest text-primary">{stationName}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Destination */}
                                    <div className="flex items-center gap-6 relative z-10">
                                        <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center border border-border/50 shrink-0">
                                            <MapPin size={22} />
                                        </div>
                                        <div className="flex-1">
                                            <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.3em] mb-2 block ml-1">Destination</Label>
                                            {operatingCities.length > 0 ? (
                                                <div className="relative">
                                                    <select
                                                        className="w-full bg-secondary/30 border border-transparent focus:border-primary/30 rounded-2xl h-14 px-5 font-black text-sm uppercase tracking-widest outline-none appearance-none cursor-pointer shadow-inner"
                                                        {...form.register('destination')}
                                                    >
                                                        {operatingCities.map(city => (
                                                            <option key={city} value={city}>{city}</option>
                                                        ))}
                                                    </select>
                                                    <ChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground rotate-90 pointer-events-none" />
                                                </div>
                                            ) : (
                                                <Input
                                                    className="h-14 rounded-2xl bg-secondary/30 border-none font-black text-sm uppercase tracking-widest shadow-inner"
                                                    placeholder="e.g. Douala"
                                                    {...form.register('destination')}
                                                />
                                            )}
                                            {form.formState.errors.destination && (
                                                <p className="text-[9px] text-destructive font-bold mt-1 ml-1 uppercase tracking-wider">
                                                    {form.formState.errors.destination.message}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Date & Time */}
                                    <div className="grid grid-cols-2 gap-4 pt-8 border-t border-border/10">
                                        <div className="space-y-2">
                                            <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.3em] ml-1">Date</Label>
                                            <div className="flex items-center gap-3 bg-secondary/30 h-14 px-4 rounded-2xl shadow-inner border border-transparent focus-within:border-primary/20">
                                                <CalendarIcon className="text-primary size-5 shrink-0" />
                                                <input
                                                    type="date"
                                                    className="bg-transparent border-none p-0 focus:ring-0 text-xs font-black uppercase w-full outline-none"
                                                    {...form.register('departureDate')}
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Time</Label>
                                            <div className="flex items-center gap-3 bg-secondary/30 h-14 px-4 rounded-2xl shadow-inner border border-transparent focus-within:border-primary/20">
                                                <Clock className="text-primary size-5 shrink-0" />
                                                <input
                                                    type="time"
                                                    className="bg-transparent border-none p-0 focus:ring-0 text-xs font-black w-full outline-none"
                                                    {...form.register('departureTime')}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Fleet */}
                            <section className="space-y-4">
                                <div className="flex items-center justify-between px-1">
                                    <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Vehicle</h2>
                                    <Badge variant="outline" className="text-[8px] font-black text-primary border-primary/20">VERIFIED ONLY</Badge>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {vehicles.map(v => (
                                        <button
                                            key={v.id}
                                            type="button"
                                            onClick={() => handleVehicleSelect(v)}
                                            className={cn(
                                                "p-5 rounded-[2rem] border-2 transition-all text-left relative overflow-hidden",
                                                selectedVehicleId === v.id
                                                    ? "bg-primary/5 border-primary shadow-xl shadow-primary/10"
                                                    : "bg-card border-border/50 hover:border-primary/30"
                                            )}
                                        >
                                            <div className="flex justify-between items-start mb-4">
                                                <div className={cn("size-10 rounded-xl flex items-center justify-center transition-colors", selectedVehicleId === v.id ? "bg-primary text-white" : "bg-secondary text-muted-foreground")}>
                                                    {v.vehicleDetails.type === 'vip' ? <Star size={20} className="fill-current" /> : <Bus size={20} />}
                                                </div>
                                                <Badge variant="outline" className="text-[8px] font-black uppercase border-border/50">
                                                    {v.vehicleDetails.seater} seats
                                                </Badge>
                                            </div>
                                            <p className="font-black text-sm uppercase tracking-tighter truncate">{v.vehicleDetails.model}</p>
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{v.vehicleDetails.licensePlate}</p>
                                            {selectedVehicleId === v.id && (
                                                <div className="absolute top-4 right-4 text-primary">
                                                    <CheckCircle2 size={20} />
                                                </div>
                                            )}
                                        </button>
                                    ))}
                                    {vehicles.length === 0 && (
                                        <div className="col-span-full py-16 text-center opacity-40 border-2 border-dashed border-border/50 rounded-[2.5rem] flex flex-col items-center gap-4">
                                            <ShieldAlert size={32} className="text-primary" />
                                            <p className="text-[10px] font-black uppercase tracking-widest">No Verified Vehicles</p>
                                            <p className="text-[8px] font-bold uppercase tracking-tighter px-10 leading-relaxed text-muted-foreground">
                                                Your agency manager must add and verify vehicles in the Fleet registry.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* Details */}
                            <section className="space-y-4">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Details</h2>
                                <div className="bg-card rounded-[2rem] p-8 border border-border/50 space-y-6">
                                    <div className="space-y-2">
                                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Bus Number / Public ID</Label>
                                        <div className="relative">
                                            <Hash className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                                            <Input
                                                className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-black text-base uppercase tracking-widest shadow-inner"
                                                placeholder="e.g. BUS-01"
                                                {...form.register('busNumber')}
                                            />
                                        </div>
                                        {form.formState.errors.busNumber && (
                                            <p className="text-[9px] text-destructive font-bold ml-1 uppercase tracking-wider">
                                                {form.formState.errors.busNumber.message}
                                            </p>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Ticket Price (₣)</Label>
                                            <Input
                                                type="number"
                                                className="h-14 rounded-2xl bg-secondary/50 border-none font-black text-xl shadow-inner"
                                                {...form.register('price')}
                                            />
                                            {form.formState.errors.price && (
                                                <p className="text-[9px] text-destructive font-bold ml-1 uppercase tracking-wider">
                                                    {form.formState.errors.price.message}
                                                </p>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Capacity</Label>
                                            <Input
                                                type="number"
                                                readOnly
                                                className="h-14 rounded-2xl bg-secondary/10 border-none font-black text-xl shadow-inner opacity-60 cursor-not-allowed"
                                                {...form.register('totalSeats')}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </section>
                        </form>
                    </Form>
                </div>

                {/* Right column — seat preview + submit */}
                <div className="lg:col-span-5 space-y-8">
                    <div className="sticky top-28 space-y-6">
                        {selectedVehicleId && (
                            <section className="space-y-4">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Seat Map Preview</h2>
                                <div className="bg-card rounded-[2.5rem] border border-border/50 overflow-hidden">
                                    <div className="p-4 scale-[0.85] origin-top">
                                        <SeatMap
                                            busClass={watchValues.busClass as any}
                                            bookedSeats={[]}
                                            pendingSeats={[]}
                                            selectedSeats={[]}
                                            pricePerSeat={watchValues.price || 0}
                                            onSeatClick={() => {}}
                                            isAdmin
                                        />
                                    </div>
                                </div>
                            </section>
                        )}

                        <div className="bg-card rounded-[2.5rem] border border-border/50 p-6 space-y-4">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Summary</h2>
                            {[
                                { label: 'From', value: watchValues.origin || '—' },
                                { label: 'To', value: watchValues.destination || '—' },
                                { label: 'Date', value: watchValues.departureDate || '—' },
                                { label: 'Time', value: watchValues.departureTime || '—' },
                                { label: 'Seats', value: watchValues.totalSeats || '—' },
                                { label: 'Price', value: watchValues.price ? `₣${Number(watchValues.price).toLocaleString()}` : '—' },
                                { label: 'Station', value: stationName || '—' },
                            ].map(({ label, value }) => (
                                <div key={label} className="flex justify-between items-center py-2 border-b border-border/30 last:border-none">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{label}</span>
                                    <span className="text-[10px] font-black uppercase tracking-tight">{String(value)}</span>
                                </div>
                            ))}
                        </div>

                        <Button
                            type="submit"
                            form="trip-form"
                            disabled={isSaving || !selectedVehicleId || vehicles.length === 0}
                            className="w-full h-16 rounded-[1.5rem] font-black uppercase tracking-widest text-sm shadow-2xl shadow-primary/30 gap-3"
                        >
                            {isSaving ? (
                                <span className="flex items-center gap-3">
                                    <Zap size={20} className="animate-pulse" /> Scheduling…
                                </span>
                            ) : (
                                <span className="flex items-center gap-3">
                                    <Plus size={20} /> Schedule Trip
                                </span>
                            )}
                        </Button>
                    </div>
                </div>
            </main>

            <StationNav />
        </div>
    );
}
