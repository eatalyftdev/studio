'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Bus, ArrowUpDown, Clock, MapPin, Users, Activity, Eye, Trash2, ArrowRightLeft, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import SeatMap from '@/components/bus/seat-map';
import { cn } from '@/lib/utils';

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
    const [name, setName] = React.useState('...');

    React.useEffect(() => {
        if (!firestore || !agencyId) return;
        getDoc(doc(firestore, 'agencies', agencyId)).then(snap => {
            if (snap.exists()) setName(snap.data().name);
            else setName('Unknown Agency');
        });
    }, [firestore, agencyId]);

    return <span className="text-xs font-bold text-foreground truncate max-w-[120px]">{name}</span>;
};

const getColumns = (
    handleStatusUpdate: (id: string, status: string) => void,
    handleDelete: (id: string) => void,
    openManifest: (trip: Trip) => void
): ColumnDef<Trip>[] => [
  {
    accessorKey: 'id',
    header: 'ID',
    cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
  },
  {
    accessorKey: 'agencyId',
    header: 'Carrier',
    cell: ({ row }) => <AgencyNameDisplay agencyId={row.original.agencyId} />
  },
  {
    accessorKey: 'route',
    header: 'Route Corridor',
    cell: ({ row }) => (
        <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase text-foreground">{row.original.origin.split(' ')[0]}</span>
            <ArrowRightLeft size={10} className="text-muted-foreground opacity-40" />
            <span className="text-[10px] font-black uppercase text-primary">{row.original.destination.split(' ')[0]}</span>
        </div>
    )
  },
  {
    accessorKey: 'departureAt',
    header: 'Departure',
    cell: ({ row }) => {
        const { departureAt } = row.original;
        if (!departureAt) return 'N/A';
        const date = departureAt.toDate ? departureAt.toDate() : (departureAt.seconds ? new Date(departureAt.seconds * 1000) : new Date(departureAt));
        return (
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-foreground whitespace-nowrap uppercase">{format(date, 'p')}</span>
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter">{format(date, 'MMM d, yyyy')}</span>
            </div>
        );
    }
  },
  {
    accessorKey: 'occupancy',
    header: 'Manifest',
    cell: ({ row }) => {
        const booked = row.original.bookedSeats?.length || 0;
        const total = row.original.totalSeats || 75;
        const percent = (booked / total) * 100;
        return (
            <div className="flex flex-col gap-1.5 min-w-[80px]">
                <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest">
                    <span>{booked}/{total}</span>
                    <span className="opacity-40">{Math.round(percent)}%</span>
                </div>
                <div className="w-full h-1 bg-secondary rounded-full overflow-hidden">
                    <div className={cn("h-full transition-all duration-1000", percent > 80 ? "bg-primary" : "bg-green-500")} style={{ width: `${percent}%` }}></div>
                </div>
            </div>
        )
    }
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status || 'scheduled';
        const variant = status === 'completed' || status === 'departed' ? 'default' : (status === 'cancelled' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize h-5 text-[9px] font-black px-2 tracking-tighter">{status}</Badge>
    },
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const trip = row.original;
      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Mission Actions</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => openManifest(trip)}>
                    <Eye className="mr-2 h-4 w-4" /> Audit Manifest
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[9px] uppercase font-bold text-muted-foreground">Update Protocol</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(trip.id, 'boarding')}>Set Boarding</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(trip.id, 'departed')}>Set Departed</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleStatusUpdate(trip.id, 'completed')} className="text-green-500">Mark Completed</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive font-bold" onSelect={() => handleDelete(trip.id)}>
                    <Trash2 className="mr-2 h-4 w-4" /> Scrutinize & Delete
                </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];

export default function AdminTripsManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [selectedTrip, setSelectedTrip] = React.useState<Trip | null>(null);

    const tripsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'trips'), orderBy('departureAt', 'desc'));
    }, [firestore]);

    const { data: trips, isLoading } = useCollection<Trip>(tripsQuery);

    const handleStatusUpdate = async (id: string, status: string) => {
        if (!firestore) return;
        try {
            await updateDoc(doc(firestore, 'trips', id), { status });
            toast({ title: "Mission Updated", description: `Trip status set to ${status}.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Update Failed", description: error.message });
        }
    };

    const handleDelete = async (id: string) => {
        if (!firestore) return;
        try {
            await deleteDoc(doc(firestore, 'trips', id));
            toast({ title: "Mission Scrapped", description: "The trip node has been removed from the core." });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Deletion Failed", description: error.message });
        }
    };

    const columns = React.useMemo(() => getColumns(handleStatusUpdate, handleDelete, setSelectedTrip), []);
    const filteredTrips = trips?.filter(t => t.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <Card className="border-none shadow-sm bg-card overflow-hidden">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Bus size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Inter-City Missions</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Platform-wide trip oversight & auditing</CardDescription>
                        </div>
                    </div>
                    <Badge variant="outline" className="h-9 px-4 rounded-lg font-black text-[10px] uppercase tracking-widest bg-background/50 border-primary/20 text-primary">
                        <Activity className="size-3 mr-2 animate-pulse" /> Live Fleet Sync
                    </Badge>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto">
                            <DataTable columns={columns} data={filteredTrips} filterColumn="id" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={!!selectedTrip} onOpenChange={(open) => !open && setSelectedTrip(null)}>
                <DialogContent className="max-w-2xl rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Users className="text-primary size-6" /> Manifest Intelligence
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            Operational audit for mission #{selectedTrip?.id.substring(0,8)}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 max-h-[60vh] overflow-y-auto no-scrollbar">
                        {selectedTrip && (
                            <div className="space-y-10">
                                <div className="flex items-center justify-between bg-secondary/50 p-6 rounded-[1.5rem] border border-border/50">
                                    <div>
                                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Route Node</p>
                                        <h4 className="text-lg font-black uppercase tracking-tighter">{selectedTrip.origin.split(' ')[0]} ➞ {selectedTrip.destination.split(' ')[0]}</h4>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Service Class</p>
                                        <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase">{selectedTrip.busClass}</Badge>
                                    </div>
                                </div>
                                <div className="scale-90 origin-top">
                                    <SeatMap 
                                        busClass={selectedTrip.busClass}
                                        pricePerSeat={selectedTrip.price}
                                        bookedSeats={selectedTrip.bookedSeats}
                                        pendingSeats={selectedTrip.pendingSeats}
                                        onSeatClick={() => {}}
                                        isAdmin={true}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                    <div className="p-6 bg-secondary/10 flex justify-end border-t border-border/50">
                        <Button variant="ghost" className="font-black text-[10px] uppercase tracking-widest" onClick={() => setSelectedTrip(null)}>Close Auditor</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
