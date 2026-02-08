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
    Star
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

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

type Vehicle = {
    id: string;
    model: string;
    licensePlate: string;
    type: string;
    seats: number;
    status: 'active' | 'maintenance' | 'idle';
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

    const { data: rawVehicles, isLoading: isVehiclesLoading } = useCollection(vehiclesQuery);
    
    const vehicles = useMemo(() => {
        const filtered = rawVehicles?.filter(v => v.id !== '_init') || [];
        if (filtered.length > 0) return filtered;
        return [
            { id: 'v1', model: 'Horizon S-Class Coach', licensePlate: 'LT-942-BC', seats: 75, status: 'active' },
            { id: 'v2', model: 'Executive 12 Liner', licensePlate: 'CE-001-XY', seats: 30, status: 'idle' }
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

    useEffect(() => {
        // Adjust default seats when class changes based on designed plans
        if (currentClass === 'classic') {
            form.setValue('totalSeats', 75);
        } else {
            // VIP layout from design goes up to 68 seats
            form.setValue('totalSeats', 68);
        }
    }, [currentClass, form]);

    useEffect(() => {
        if (vehicles.length > 0 && !selectedVehicleId) {
            setSelectedVehicleId(vehicles[0].id);
        }
    }, [vehicles, selectedVehicleId]);

    const onSubmit = async (data: TripFormValues) => {
        if (!user || !firestore || !selectedVehicleId) {
            toast({ variant: 'destructive', title: 'Error', description: 'Please select an asset.' });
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
                    model: selectedVehicle?.model,
                    plate: selectedVehicle?.licensePlate || 'TBD'
                },
                createdAt: serverTimestamp(),
            };

            const docRef = await addDocumentNonBlocking(tripCol, tripData);
            if (docRef) {
                setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
            }

            toast({ title: "Mission Synchronized", description: `Trip ${data.busNumber} to ${data.destination} has been deployed.` });
            router.push('/agency/dashboard');
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
        } finally {
            setIsSaving(false);
        }
    };

    if (isUserLoading) return <LoadingSpinner />;

    return (
        <div className="min-h-screen bg-[#f8f5f5] dark:bg-[#181010] font-display text-[#181010] dark:text-white flex flex-col animate-in fade-in duration-700">
            <header className="sticky top-0 z-50 bg-white dark:bg-[#230f0f] border-b border-gray-200 dark:border-gray-800 px-4 py-4 shadow-sm">
                <div className="flex items-center justify-between max-w-xl mx-auto">
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                            <ArrowLeftIcon size={20} />
                        </Button>
                        <h1 className="text-xl font-black uppercase tracking-tighter">Schedule Trip</h1>
                    </div>
                    <button type="button" className="text-primary font-black uppercase tracking-widest text-[10px] hover:opacity-70 transition-opacity">Drafts</button>
                </div>
            </header>

            <main className="max-w-xl mx-auto w-full p-4 pb-40">
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                    <section>
                        <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4 px-1">Route Intelligence</h2>
                        <div className="bg-white dark:bg-[#230f0f] rounded-[2rem] p-6 shadow-sm border border-gray-100 dark:border-gray-800 space-y-6 relative overflow-hidden">
                            <div className="absolute left-10 top-[4.5rem] bottom-10 w-0.5 border-l-2 border-dashed border-primary/20 z-0"></div>
                            <div className="flex items-start gap-4 relative z-10">
                                <div className="mt-6 text-primary">
                                    <CircleDot size={20} className="animate-pulse" />
                                </div>
                                <div className="flex-1">
                                    <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 ml-1">Origin Terminal</Label>
                                    <select 
                                        className="w-full bg-secondary/50 dark:bg-black/20 border-none rounded-xl h-14 px-4 font-bold text-base focus:ring-1 focus:ring-primary outline-none appearance-none cursor-pointer text-foreground"
                                        {...form.register('origin')}
                                    >
                                        <option>Douala (Littoral)</option>
                                        <option>Yaoundé (Centre)</option>
                                        <option>Bafoussam (West)</option>
                                        <option>Kribi (South)</option>
                                        <option>Bamenda (North West)</option>
                                    </select>
                                </div>
                            </div>
                            <div className="flex items-start gap-4 relative z-10">
                                <div className="mt-6 text-primary">
                                    <MapPin size={20} />
                                </div>
                                <div className="flex-1">
                                    <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1 ml-1">Destination Hub</Label>
                                    <select 
                                        className="w-full bg-secondary/50 dark:bg-black/20 border-none rounded-xl h-14 px-4 font-bold text-base focus:ring-1 focus:ring-primary outline-none appearance-none cursor-pointer text-foreground"
                                        {...form.register('destination')}
                                    >
                                        <option>Yaoundé (Centre)</option>
                                        <option>Douala (Littoral)</option>
                                        <option>Bafoussam (West)</option>
                                        <option>Kribi (South)</option>
                                        <option>Limbe (South West)</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </section>

                    <section>
                        <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4 px-1">Departure Schedule</h2>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white dark:bg-[#230f0f] rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-800">
                                <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1">Departure Date</Label>
                                <div className="flex items-center gap-3">
                                    <CalendarIcon className="text-primary size-5" />
                                    <input 
                                        className="bg-transparent border-none p-0 focus:ring-0 text-base font-black uppercase w-full outline-none cursor-pointer text-foreground" 
                                        type="date"
                                        {...form.register('departureDate')}
                                    />
                                </div>
                            </div>
                            <div className="bg-white dark:bg-[#230f0f] rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-800">
                                <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1">Launch Time</Label>
                                <div className="flex items-center gap-3">
                                    <Clock className="text-primary size-5" />
                                    <input 
                                        className="bg-transparent border-none p-0 focus:ring-0 text-base font-black w-full outline-none cursor-pointer text-foreground" 
                                        type="time"
                                        {...form.register('departureTime')}
                                    />
                                </div>
                            </div>
                        </div>
                    </section>

                    <section>
                        <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4 px-1">Asset Metadata</h2>
                        <div className="bg-white dark:bg-[#230f0f] rounded-[2rem] p-6 shadow-sm border border-gray-100 dark:border-gray-800 space-y-6">
                            <div className="space-y-3">
                                <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1">Service Tier Selection</Label>
                                <div className="grid grid-cols-2 gap-4">
                                    <label className={cn(
                                        "flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all cursor-pointer",
                                        currentClass === 'classic' ? "bg-primary/5 border-primary shadow-lg shadow-primary/10" : "bg-secondary/50 border-transparent opacity-60"
                                    )}>
                                        <input type="radio" value="classic" className="sr-only" {...form.register('busClass')} />
                                        <Bus className={cn("size-6", currentClass === 'classic' ? "text-primary" : "text-muted-foreground")} />
                                        <span className="text-[10px] font-black uppercase tracking-widest">Classic Deck</span>
                                        <span className="text-[8px] font-bold opacity-60">75 SEATS • 3|2</span>
                                    </label>
                                    <label className={cn(
                                        "flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all cursor-pointer",
                                        currentClass === 'vip' ? "bg-amber-500/5 border-amber-500 shadow-lg shadow-amber-500/10" : "bg-secondary/50 border-transparent opacity-60"
                                    )}>
                                        <input type="radio" value="vip" className="sr-only" {...form.register('busClass')} />
                                        <Star className={cn("size-6", currentClass === 'vip' ? "text-amber-500" : "text-muted-foreground")} />
                                        <span className="text-[10px] font-black uppercase tracking-widest">VIP Luxury</span>
                                        <span className="text-[8px] font-bold opacity-60">68 SEATS • SPEC</span>
                                    </label>
                                </div>
                            </div>

                            <div className="space-y-3">
                                <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1">Digital Asset ID (Bus Number)</Label>
                                <div className="relative group">
                                    <Hash className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    <Input required className="h-14 pl-12 rounded-2xl bg-secondary/50 border-none font-black text-base uppercase tracking-[0.2em] shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20 text-foreground" placeholder="e.g. VIP-04-YDE" {...form.register('busNumber')} />
                                </div>
                            </div>
                        </div>
                    </section>

                    <section>
                        <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4 px-1">Pricing & Capacity</h2>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white dark:bg-[#230f0f] rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-800 focus-within:border-primary/50 transition-all">
                                <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1">Per Seat Fare (₣)</Label>
                                <div className="flex items-center gap-2">
                                    <span className="font-black text-primary text-lg">₣</span>
                                    <input 
                                        className="bg-transparent border-none p-0 focus:ring-0 text-2xl font-black tracking-tighter w-full outline-none text-foreground" 
                                        type="number"
                                        {...form.register('price')}
                                    />
                                </div>
                            </div>
                            <div className="bg-white dark:bg-[#230f0f] rounded-2xl p-5 shadow-sm border border-gray-100 dark:border-gray-800 opacity-60">
                                <Label className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 ml-1">Manifest Capacity</Label>
                                <div className="flex items-center gap-3">
                                    <Bus size={20} className="text-primary" />
                                    <input 
                                        readOnly
                                        className="bg-transparent border-none p-0 focus:ring-0 text-2xl font-black tracking-tighter w-full outline-none text-foreground cursor-default" 
                                        type="number"
                                        {...form.register('totalSeats')}
                                    />
                                </div>
                            </div>
                        </div>
                    </section>
                </form>
            </main>

            <footer className="fixed bottom-0 left-0 right-0 p-6 bg-white/80 dark:bg-[#181010]/80 backdrop-blur-xl border-t border-gray-100 dark:border-gray-800 z-50 shadow-2xl">
                <div className="max-w-xl mx-auto flex flex-col items-center">
                    <Button 
                        onClick={form.handleSubmit(onSubmit)} 
                        disabled={isSaving}
                        className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl shadow-2xl shadow-primary/40 flex items-center justify-center gap-3 transition-all active:scale-[0.98] group relative overflow-hidden"
                    >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                        <Zap size={20} className="relative z-10 group-hover:scale-110 transition-transform" />
                        <span className="text-sm uppercase tracking-[0.2em] relative z-10">{isSaving ? 'SYNCHRONIZING...' : 'INITIALIZE MISSION'}</span>
                    </Button>
                    <p className="text-center text-[8px] font-black text-muted-foreground mt-4 uppercase tracking-[0.4em] opacity-40">EATALYFT MANAGEMENT PROTOCOL v2.0.4</p>
                </div>
            </footer>
        </div>
    );
}
