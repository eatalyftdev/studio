'use client';

import React, { useState, useEffect } from 'react';
import { useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, query, orderBy, where, getDocs, doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import {
    Bus, TrendingUp, Users, Ticket, Building2, MapPin, Clock, Search,
    ArrowRightLeft, BarChart3, Activity, CheckCircle2, XCircle,
    MoreHorizontal, Eye, Trash2, ShieldCheck, RefreshCw, Calendar
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
    DropdownMenuSeparator, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import SeatMap from '@/components/bus/seat-map';

type Agency = {
    id: string;
    name: string;
    isVerified: boolean;
    operatingCities: string[];
    createdAt?: any;
};

type Trip = {
    id: string;
    agencyId: string;
    origin: string;
    destination: string;
    price: number;
    occupancy: number;
    totalSeats: number;
    status: string;
    departureAt: any;
    busNumber?: string;
    busClass?: string;
    bookedSeats?: string[];
    pendingSeats?: string[];
};

const AgencyNameDisplay = ({ agencyId }: { agencyId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = useState('…');
    useEffect(() => {
        if (!firestore || !agencyId) return;
        getDoc(doc(firestore, 'agencies', agencyId)).then(snap => {
            setName(snap.exists() ? snap.data().name : 'Unknown');
        });
    }, [firestore, agencyId]);
    return <span className="font-bold text-xs truncate">{name}</span>;
};

const STATUS_STYLES: Record<string, string> = {
    scheduled: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
    boarding: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    departed: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    completed: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
    cancelled: 'bg-destructive/10 text-destructive border-destructive/20',
};

export default function AdminTravelPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [search, setSearch] = useState('');
    const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null);
    const [agencies, setAgencies] = useState<Agency[]>([]);
    const [isLoadingAgencies, setIsLoadingAgencies] = useState(true);

    const tripsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'trips'), orderBy('departureAt', 'desc'));
    }, [firestore]);

    const { data: allTrips, isLoading: isTripsLoading } = useCollection<Trip>(tripsQuery);

    useEffect(() => {
        if (!firestore) return;
        getDocs(collection(firestore, 'agencies')).then(snap => {
            setAgencies(snap.docs.map(d => ({ ...(d.data() as Omit<Agency, 'id'>), id: d.id })));
            setIsLoadingAgencies(false);
        });
    }, [firestore]);

    const isLoading = isTripsLoading || isLoadingAgencies;

    const trips = allTrips?.filter(t => t.id !== '_init') || [];

    const filtered = trips.filter(t => {
        if (!search) return true;
        const q = search.toLowerCase();
        return t.origin?.toLowerCase().includes(q) ||
            t.destination?.toLowerCase().includes(q) ||
            t.busNumber?.toLowerCase().includes(q) ||
            t.status?.toLowerCase().includes(q) ||
            t.agencyId?.toLowerCase().includes(q);
    });

    const totalRevenue = trips.reduce((sum, t) => sum + ((t.bookedSeats?.length || 0) * (t.price || 0)), 0);
    const totalBookings = trips.reduce((sum, t) => sum + (t.bookedSeats?.length || 0), 0);
    const activeTrips = trips.filter(t => ['scheduled', 'boarding'].includes(t.status)).length;

    const handleStatusUpdate = async (tripId: string, status: string) => {
        if (!firestore) return;
        try {
            await updateDoc(doc(firestore, 'trips', tripId), { status });
            toast({ title: 'Status Updated', description: `Trip is now ${status}.` });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        }
    };

    const handleDelete = async (tripId: string) => {
        if (!firestore) return;
        try {
            await deleteDoc(doc(firestore, 'trips', tripId));
            toast({ title: 'Trip Removed' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        }
    };

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-black uppercase tracking-tighter">Travel Operations</h2>
                    <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest mt-1">All bus trips across all agencies</p>
                </div>
                <Badge variant="outline" className="font-black text-xs uppercase tracking-widest">
                    {trips.length} Trips
                </Badge>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                    { label: 'Total Revenue', value: `₣${(totalRevenue / 1000).toFixed(0)}K`, icon: TrendingUp, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                    { label: 'Total Bookings', value: totalBookings, icon: Ticket, color: 'text-blue-500', bg: 'bg-blue-500/10' },
                    { label: 'Active Trips', value: activeTrips, icon: Activity, color: 'text-amber-500', bg: 'bg-amber-500/10' },
                    { label: 'Agencies', value: agencies.length, icon: Building2, color: 'text-primary', bg: 'bg-primary/10' },
                ].map(stat => (
                    <Card key={stat.label} className="border-border/50 rounded-[1.5rem]">
                        <CardContent className="p-5">
                            <div className={cn("size-10 rounded-xl flex items-center justify-center mb-3", stat.bg)}>
                                <stat.icon size={20} className={stat.color} />
                            </div>
                            <p className="text-2xl font-black">{stat.value}</p>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{stat.label}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {agencies.length > 0 && (
                <Card className="border-border/50 rounded-[1.5rem]">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-black uppercase tracking-widest">Registered Agencies</CardTitle>
                    </CardHeader>
                    <CardContent className="p-4">
                        <div className="flex flex-wrap gap-2">
                            {agencies.map(agency => (
                                <div key={agency.id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-secondary/50 border border-border/30">
                                    <Building2 size={12} className="text-primary" />
                                    <span className="text-[10px] font-black uppercase tracking-wider">{agency.name}</span>
                                    {agency.isVerified && <ShieldCheck size={10} className="text-emerald-500" />}
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            <Card className="border-border/50 rounded-[1.5rem]">
                <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
                    <div>
                        <CardTitle className="text-sm font-black uppercase tracking-widest">All Trips</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Live trip registry across all agencies</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="relative">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            className="pl-9 h-10 rounded-xl bg-secondary/30 border-border/50 font-bold text-sm"
                            placeholder="Search by route, bus, agency, or status…"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>

                    {filtered.length === 0 ? (
                        <div className="py-20 text-center opacity-30">
                            <Bus size={48} className="mx-auto text-muted-foreground mb-4" />
                            <p className="font-black uppercase tracking-tighter">No trips found</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filtered.map(trip => {
                                const booked = trip.bookedSeats?.length || 0;
                                const total = trip.totalSeats || 75;
                                const percent = Math.round((booked / total) * 100);
                                const departureAt = trip.departureAt?.toDate ? trip.departureAt.toDate() : null;

                                return (
                                    <div key={trip.id} className="flex items-center gap-4 p-4 rounded-2xl border border-border/50 hover:border-primary/20 transition-all bg-card">
                                        <div className="size-10 rounded-xl bg-secondary flex items-center justify-center shrink-0">
                                            <Bus size={18} className="text-primary" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-black text-sm uppercase tracking-tighter">
                                                    {trip.origin?.split(' ')[0]} → {trip.destination?.split(' ')[0]}
                                                </span>
                                                <Badge variant="outline" className={cn("font-black text-[8px] uppercase h-4 px-1.5", STATUS_STYLES[trip.status] || 'bg-secondary')}>
                                                    {trip.status}
                                                </Badge>
                                            </div>
                                            <div className="flex items-center gap-3 mt-1 flex-wrap">
                                                <AgencyNameDisplay agencyId={trip.agencyId} />
                                                {departureAt && (
                                                    <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-60">
                                                        {format(departureAt, 'MMM d · p')}
                                                    </span>
                                                )}
                                                <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-60">
                                                    {booked}/{total} seats · {percent}%
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-xs font-black text-primary hidden md:block">
                                                ₣{((trip.price || 0) * booked).toLocaleString()}
                                            </span>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="rounded-xl size-9">
                                                        <MoreHorizontal size={16} />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="w-52 rounded-2xl p-2">
                                                    <DropdownMenuLabel className="text-[9px] font-black uppercase tracking-widest text-muted-foreground px-2">
                                                        Trip Actions
                                                    </DropdownMenuLabel>
                                                    <DropdownMenuItem onClick={() => setSelectedTrip(trip)} className="rounded-xl gap-3 font-bold text-xs cursor-pointer">
                                                        <Eye size={14} /> View Seat Map
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    {['scheduled', 'boarding', 'departed', 'completed'].map(s => (
                                                        <DropdownMenuItem
                                                            key={s}
                                                            onClick={() => handleStatusUpdate(trip.id, s)}
                                                            className="rounded-xl gap-3 font-bold text-xs capitalize cursor-pointer"
                                                            disabled={trip.status === s}
                                                        >
                                                            <Activity size={14} /> Set {s}
                                                        </DropdownMenuItem>
                                                    ))}
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onClick={() => handleDelete(trip.id)} className="rounded-xl gap-3 font-bold text-xs cursor-pointer text-destructive">
                                                        <Trash2 size={14} /> Delete Trip
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={!!selectedTrip} onOpenChange={() => setSelectedTrip(null)}>
                <DialogContent className="rounded-[2rem] border-border/50 max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="font-black text-lg uppercase tracking-tighter">
                            Seat Manifest — {selectedTrip?.origin} → {selectedTrip?.destination}
                        </DialogTitle>
                        <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                            {selectedTrip?.bookedSeats?.length || 0} / {selectedTrip?.totalSeats || 0} seats occupied
                        </DialogDescription>
                    </DialogHeader>
                    {selectedTrip && (
                        <SeatMap
                            busClass={selectedTrip.busClass as any}
                            bookedSeats={selectedTrip.bookedSeats || []}
                            pendingSeats={selectedTrip.pendingSeats || []}
                            selectedSeats={[]}
                            pricePerSeat={selectedTrip.price || 0}
                            onSeatClick={() => {}}
                            isAdmin
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
