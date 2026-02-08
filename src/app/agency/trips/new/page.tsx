'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { 
    ArrowLeft as ArrowLeftIcon,
    MapPin,
    Calendar as CalendarIcon,
    Clock,
    Bus,
    CheckCircle2,
    Zap,
    CircleDot,
    User,
    Hash,
    Shield,
    Star,
    LayoutGrid,
    ChevronRight,
    Armchair,
    Activity,
    ArrowRight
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

const tripSchema = z.object({
  origin: z.string().min(1, "Origin is required"),
  destination: z.string().min(1, "Destination is required"),
  departureDate: z.string().min(1, "Date is required"),
  departureTime: z.string().min(1, "Time is required"),
  price: z.coerce.number().min(100, "Minimum price is ₣100"),
  totalSeats: z.coerce.number().min(1, "Seats required"),
  busNumber: z.string().min(1, "Bus number is required"),
  busClass: z.enum(['classic', 'vip']),
});

type TripFormValues = z.infer<typeof tripSchema>;

type VehicleAsset = {
    id: string;
    vehicleDetails: {
        model: string;
        licensePlate: string;
        type: 'classic' | 'vip';
        seater?: number;
    };
    firstName: string;
};

export default function ScheduleTripPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [isSaving, setIsSaving] = useState(false);
    const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

    const vehiclesQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'drivers'), where('managedAgencyId', '==', user.uid));
    }, [user, firestore]);

    const { data: rawVehicles, isLoading: isVehiclesLoading } = useCollection<VehicleAsset>(vehiclesQuery);
    
    const vehicles = useMemo(() => {
        const filtered = rawVehicles?.filter(v => v.id !== '_init') || [];
        if (filtered.length > 0) return filtered;
        // Fallback mock for demo if no assets registered
        return [
            { id: 'v1', firstName: 'Asset Node 01', vehicleDetails: { model: 'Horizon S-Class Coach', licensePlate: 'LT-942-BC', type: 'classic' as const, seater: 75 } },
            { id: 'v2', firstName: 'Asset Node 02', vehicleDetails: { model: 'Executive 12 VIP', licensePlate: 'CE-001-XY', type: 'vip' as const, seater: 68 } }
        ];
    }, [rawVehicles]);

    const form = useForm<TripFormValues>({
        resolver: zodResolver(tripSchema),
        defaultValues: {
            origin: 'Douala (Littoral)',
            destination: 'Yaoundé (Centre)',
            departureDate: new Date().toISOString().split('T')[0],
            departureTime: '08:30',
            price: 8500,
            totalSeats: 75,
            busNumber: '',
            busClass: 'classic'
        }
    });

    const currentClass = form.watch('busClass');

    const handleVehicleSelect = (v: any) => {
        setSelectedVehicleId(v.id);
        form.setValue('busNumber', v.vehicleDetails.licensePlate);
        form.setValue('busClass', v.vehicleDetails.type || 'classic');
        form.setValue('totalSeats', v.vehicleDetails.seater || (v.vehicleDetails.type === 'vip' ? 68 : 75));
    };

    const onSubmit = async (data: TripFormValues) => {
        if (!user || !firestore || !selectedVehicleId) {
            toast({ variant: 'destructive', title: 'Asset Required', description: 'Please select a vehicle from your fleet to initialize the mission.' });
            return;
        }

        setIsSaving(true);
        const selectedVehicle = vehicles.find(v => v.id === selectedVehicleId);

        try {
            const tripCol = collection(firestore, 'trips');
            const [year, month, day] = data.departureDate.split('-').map(Number);
            const [hours, minutes] = data.departureTime.split(':').map(Number);
            const departureAt = new Date(year, month - 1, day, hours, minutes);

            const tripData = {
                agencyId: user.uid,
                origin: data.origin,
                destination: data.destination,
                departureAt: Timestamp.fromDate(departureAt),
                price: Number(data.price),
                totalSeats: Number(data.totalSeats),
                occupancy: 0,
                status: 'scheduled',
                vehicleId: selectedVehicleId,
                busNumber: data.busNumber,
                busClass: data.busClass,
                vehicleDetails: {
                    model: selectedVehicle?.vehicleDetails.model,
                    plate: data.busNumber
                },
                createdAt: serverTimestamp(),
            };

            const docRef = await addDocumentNonBlocking(tripCol, tripData);
            if (docRef) {
                setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            }

            toast({ title: "Mission Synchronized", description: `Trip ${data.busNumber} has been deployed to the network.` });
            router.push('/agency/dashboard');
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    if (isUserLoading || isVehiclesLoading) return <LoadingSpinner />;

    return (
        <div className="min-h-screen bg-[#f8f5f5] dark:bg-[#181010] font-display text-[#181010] dark:text-white flex flex-col animate-in fade-in duration-700">
            <header className="sticky top-0 z-50 bg-white dark:bg-[#230f0f] border-b border-gray-200 dark:border-gray-800 px-6 py-4 shadow-sm">
                <div className="flex items-center justify-between max-w-4xl mx-auto">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                            <ArrowLeftIcon size={20} />
                        </Button>
                        <div>
                            <h1 className="text-xl font-black uppercase tracking-tighter">Initialize Mission</h1>
                            <p className="text-[10px] font-bold text-primary uppercase tracking-widest mt-0.5">Fleet Dispatch Protocol</p>
                        </div>
                    </div>
                    <Badge variant="outline" className="h-10 px-4 rounded-xl border-primary/20 text-primary font-black uppercase tracking-widest text-[10px] hidden sm:flex">
                        Secure Node: AM-04
                    </Badge>
                </div>
            </header>

            <main className="max-w-4xl mx-auto w-full p-6 pb-40 grid grid-cols-1 lg:grid-cols-12 gap-10">
                
                {/* Form Logic */}
                <div className="lg:col-span-7 space-y-10">
                    <form onSubmit={form.handleSubmit(onSubmit)} id="trip-form" className="space-y-10">
                        <section className="space-y-4">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Route & Schedule</h2>
                            <div className="bg-white dark:bg-[#230f0f] rounded-[2rem] p-8 shadow-sm border border-gray-100 dark:border-gray-800 space-y-8 relative overflow-hidden">
                                <div className="absolute left-12 top-[5.5rem] bottom-12 w-0.5 border-l-2 border-dashed border-primary/20 z-0"></div>
                                
                                <div className="flex items-start gap-6 relative z-10">
                                    <div className="mt-6 text-primary shrink-0">
                                        <CircleDot size={24} className="animate-pulse" />
                                    </div>
                                    <div className="flex-1">
                                        <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1 block">Origin Terminal</Label>
                                        <select 
                                            className="w-full bg-secondary/50 dark:bg-black/20 border-none rounded-2xl h-14 px-5 font-bold text-base focus:ring-1 focus:ring-primary outline-none appearance-none cursor-pointer text-foreground shadow-inner"
                                            {...form.register('origin')}
                                        >
                                            <option>Douala (Littoral)</option>
                                            <option>Yaoundé (Centre)</option>
                                            <option>Bafoussam (West)</option>
                                            <option>Kribi (South)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="flex items-start gap-6 relative z-10">
                                    <div className="mt-6 text-primary shrink-0">
                                        <MapPin size={24} />
                                    </div>
                                    <div className="flex-1">
                                        <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1 block">Destination Hub</Label>
                                        <select 
                                            className="w-full bg-secondary/50 dark:bg-black/20 border-none rounded-2xl h-14 px-5 font-bold text-base focus:ring-1 focus:ring-primary outline-none appearance-none cursor-pointer text-foreground shadow-inner"
                                            {...form.register('destination')}
                                        >
                                            <option>Yaoundé (Centre)</option>
                                            <option>Douala (Littoral)</option>
                                            <option>Bafoussam (West)</option>
                                            <option>Kribi (South)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                                    <div className="space-y-2">
                                        <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest ml-1">Departure Date</Label>
                                        <div className="flex items-center gap-3 bg-secondary/30 dark:bg-black/10 h-14 px-4 rounded-xl shadow-inner">
                                            <CalendarIcon className="text-primary size-5" />
                                            <input 
                                                className="bg-transparent border-none p-0 focus:ring-0 text-sm font-black uppercase w-full outline-none cursor-pointer text-foreground" 
                                                type="date"
                                                {...form.register('departureDate')}
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest ml-1">Launch Time</Label>
                                        <div className="flex items-center gap-3 bg-secondary/30 dark:bg-black/10 h-14 px-4 rounded-xl shadow-inner">
                                            <Clock className="text-primary size-5" />
                                            <input 
                                                className="bg-transparent border-none p-0 focus:ring-0 text-sm font-black w-full outline-none cursor-pointer text-foreground" 
                                                type="time"
                                                {...form.register('departureTime')}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Fleet Asset Assignment</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {vehicles.map((v: any) => (
                                    <div 
                                        key={v.id} 
                                        onClick={() => handleVehicleSelect(v)}
                                        className={cn(
                                            "p-5 rounded-[2rem] border-2 transition-all cursor-pointer relative overflow-hidden group",
                                            selectedVehicleId === v.id 
                                                ? "bg-primary/5 border-primary shadow-xl shadow-primary/10" 
                                                : "bg-white dark:bg-[#230f0f] border-gray-100 dark:border-gray-800 hover:border-primary/30"
                                        )}
                                    >
                                        <div className="flex justify-between items-start mb-4">
                                            <div className={cn(
                                                "size-10 rounded-xl flex items-center justify-center transition-colors",
                                                selectedVehicleId === v.id ? "bg-primary text-white" : "bg-secondary text-muted-foreground"
                                            )}>
                                                {v.vehicleDetails.type === 'vip' ? <Star size={20} className="fill-current" /> : <Bus size={20} />}
                                            </div>
                                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-border/50">
                                                {v.vehicleDetails.seater || 75} SEATS
                                            </Badge>
                                        </div>
                                        <div>
                                            <h4 className="font-black text-sm uppercase tracking-tighter truncate">{v.vehicleDetails.model}</h4>
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{v.vehicleDetails.licensePlate}</p>
                                        </div>
                                        {selectedVehicleId === v.id && (
                                            <div className="absolute top-4 right-4 text-primary animate-in zoom-in duration-300">
                                                <CheckCircle2 size={20} />
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section className="space-y-4">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Pricing Parameters</h2>
                            <div className="bg-white dark:bg-[#230f0f] rounded-3xl p-8 shadow-sm border border-gray-100 dark:border-gray-800">
                                <div className="flex items-center justify-between">
                                    <div className="flex flex-col">
                                        <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1 mb-2 block">Standard Fare (₣)</Label>
                                        <div className="flex items-center gap-3">
                                            <span className="text-3xl font-black text-primary">₣</span>
                                            <input 
                                                className="bg-transparent border-none p-0 focus:ring-0 text-4xl font-black tracking-tighter w-full outline-none text-foreground" 
                                                type="number"
                                                {...form.register('price')}
                                            />
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2">Projected Yield</p>
                                        <p className="text-xl font-black">₣{(form.watch('price') * form.watch('totalSeats')).toLocaleString()}</p>
                                    </div>
                                </div>
                            </div>
                        </section>
                    </form>
                </div>

                {/* Live Preview Sidebar */}
                <div className="lg:col-span-5 space-y-8">
                    <div className="sticky top-28 space-y-8">
                        <section className="space-y-4">
                            <div className="flex items-center justify-between px-1">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Manifest Intelligence</h2>
                                <div className="flex items-center gap-2">
                                    <span className="size-2 rounded-full bg-green-500 animate-pulse"></span>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-green-500">Live Syncing</span>
                                </div>
                            </div>
                            
                            <div className="bg-card rounded-[2.5rem] p-1 border border-border/50 shadow-2xl overflow-hidden min-h-[500px]">
                                <div className="p-6 bg-secondary/30 border-b border-border/10 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 text-primary">
                                            <LayoutGrid size={20} />
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Layout Preview</p>
                                            <h3 className="text-sm font-black uppercase tracking-tighter">
                                                {selectedVehicleId ? (currentClass === 'vip' ? 'VIP LUXURY DECK' : 'CLASSIC 75-SEATER') : 'AWAITING ASSET'}
                                            </h3>
                                        </div>
                                    </div>
                                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase">
                                        {form.watch('totalSeats')} Seats
                                    </Badge>
                                </div>
                                
                                <div className="p-6 py-10 scale-[0.85] origin-top">
                                    <SeatMap 
                                        busClass={currentClass} 
                                        pricePerSeat={form.watch('price')} 
                                        onSeatClick={() => {}} 
                                        isAdmin={true} 
                                    />
                                </div>
                            </div>
                        </section>

                        <div className="p-6 rounded-[2rem] bg-primary text-white shadow-xl shadow-primary/20 relative overflow-hidden group">
                            <div className="absolute top-0 right-0 p-6 opacity-10 rotate-12 transition-transform group-hover:scale-110">
                                <Shield size={80} />
                            </div>
                            <div className="relative z-10">
                                <div className="size-10 rounded-xl bg-white/20 flex items-center justify-center mb-4">
                                    <Zap size={20} />
                                </div>
                                <h4 className="font-black text-sm uppercase tracking-widest">Protocol Guard</h4>
                                <p className="text-[10px] font-medium text-white/80 mt-2 leading-relaxed uppercase tracking-widest">
                                    Missions are immutable once published to the consumer discovery hub. Audit logs are preserved for 7 years.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <footer className="fixed bottom-0 left-0 right-0 p-6 bg-white/80 dark:bg-[#181010]/80 backdrop-blur-xl border-t border-gray-100 dark:border-gray-800 z-50 shadow-2xl">
                <div className="max-w-4xl mx-auto flex items-center justify-between gap-6">
                    <div className="hidden sm:flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-muted-foreground border border-border/50">
                            <Activity className="size-6" />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">System Node</span>
                            <span className="text-xs font-black uppercase tracking-tighter">Eatalyft-Travey-01</span>
                        </div>
                    </div>
                    
                    <Button 
                        form="trip-form"
                        type="submit"
                        disabled={isSaving || !selectedVehicleId}
                        className="w-full sm:w-auto h-16 px-12 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-2xl shadow-primary/40 flex items-center justify-center gap-4 transition-all active:scale-[0.98] group relative overflow-hidden"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <Zap size={20} className="relative z-10 group-hover:scale-110 transition-transform" />
                        <span className="text-sm uppercase tracking-[0.2em] relative z-10">{isSaving ? 'SYNCHRONIZING...' : 'INITIALIZE MISSION'}</span>
                        <ArrowRight className="size-5 relative z-10 group-hover:translate-x-1 transition-transform" />
                    </Button>
                </div>
            </footer>
        </div>
    );
}
