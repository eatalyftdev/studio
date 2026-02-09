'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Receipt, MapPin, User, Car, Clock, ShieldCheck, Activity, Eye, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, getDoc, query, orderBy, where, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { GoogleMap, useLoadScript, DirectionsRenderer } from '@react-google-maps/api';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

type Ride = {
  id: string;
  userId: string;
  driverId?: string;
  status: 'searching' | 'matched' | 'driver_arriving' | 'in_progress' | 'completed' | 'cancelled';
  fare: number;
  pickupAddress: string;
  dropoffAddress: string;
  pickupCoords?: { latitude: number; longitude: number };
  dropoffCoords?: { latitude: number; longitude: number };
  distanceKm?: number;
  createdAt: any;
  rideClass?: string;
  paymentStatus?: string;
};

type Driver = {
    id: string;
    firstName: string;
    lastName: string;
};

const mapContainerStyle = {
  width: '100%',
  height: '250px',
  borderRadius: '0.5rem',
};

const mapOptions = {
  disableDefaultUI: true,
  zoomControl: false,
  styles: [
    { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
  ],
};

function RideRouteMap({ ride }: { ride: Ride }) {
    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries: ['places'],
    });
    const [directionsResponse, setDirectionsResponse] = React.useState<google.maps.DirectionsResult | null>(null);

    React.useEffect(() => {
        if (isLoaded && ride.pickupCoords && ride.dropoffCoords) {
            const directionsService = new window.google.maps.DirectionsService();
            directionsService.route({
                origin: { lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude },
                destination: { lat: ride.dropoffCoords.latitude, lng: ride.dropoffCoords.longitude },
                travelMode: window.google.maps.TravelMode.DRIVING,
            }, (result, status) => {
                if (status === 'OK' && result) {
                    setDirectionsResponse(result);
                }
            });
        }
    }, [isLoaded, ride]);

    if (loadError) return <div className="p-4 text-destructive">Map error</div>;
    if (!isLoaded) return <div className="h-40 flex items-center justify-center bg-muted rounded-xl">Loading Map...</div>;

    return (
        <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={ride.pickupCoords ? { lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude } : { lat: 0, lng: 0 }}
            zoom={10}
            options={mapOptions}
        >
            {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true }} />}
        </GoogleMap>
    );
}

const ProfileDisplay = ({ id, type }: { id?: string, type: 'user' | 'driver' }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<{ name: string; avatar: string } | null>(null);
    const collectionName = type === 'user' ? 'users' : 'drivers';

    React.useEffect(() => {
        if (!firestore || !id) {
            setProfile(null);
            return;
        };
        const fetchProfile = async () => {
            const docRef = doc(firestore, collectionName, id);
            const snap = await getDoc(docRef);
            if (snap.exists()) {
                const data = snap.data();
                setProfile({
                    name: `${data.firstName} ${data.lastName?.[0] || ''}.`,
                    avatar: data.photoURL || data.photoUrl || ''
                });
            } else {
                 setProfile({ name: 'Unknown', avatar: '' });
            }
        };
        fetchProfile();
    }, [firestore, id, collectionName]);

    if (!id) return <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-50">Unassigned</span>;
    if (!profile) return <div className="h-4 w-24 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50">
                <AvatarImage src={profile.avatar} />
                <AvatarFallback className="text-[10px] font-black">{profile.name[0]}</AvatarFallback>
            </Avatar>
            <span className="text-xs font-bold text-foreground truncate max-w-[100px]">{profile.name}</span>
        </div>
    );
}

function AssignDriverDialog({ ride, onAssign, onOpenChange }: { ride: Ride, onAssign: () => void, onOpenChange: (open: boolean) => void }) {
    const { toast } = useToast();
    const [selectedDriver, setSelectedDriver] = React.useState<string | null>(null);
    const firestore = useFirestore();
    const [isAssigning, setIsAssigning] = React.useState(false);

    const driversQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'drivers'), where('availability', '==', 'available'));
    }, [firestore]);
    const { data: availableDrivers } = useCollection<Driver>(driversQuery);

    const handleAssign = async () => {
        if (!selectedDriver || !firestore) {
            toast({ title: "Please select a driver.", variant: "destructive" });
            return;
        }

        setIsAssigning(true);
        const rideRef = doc(firestore, 'rides', ride.id);
        const driverRef = doc(firestore, 'drivers', selectedDriver);

        try {
            await runTransaction(firestore, async (tx) => {
                const rideSnap = await tx.get(rideRef);
                const driverSnap = await tx.get(driverRef);

                if (!rideSnap.exists() || rideSnap.data()?.status !== 'searching') {
                    throw new Error("Ride is no longer available for assignment.");
                }
                if (!driverSnap.exists() || driverSnap.data()?.availability !== 'available') {
                    throw new Error("Selected driver is no longer available.");
                }

                tx.update(rideRef, { 
                    driverId: selectedDriver, 
                    status: 'matched',
                    assignedBy: 'dispatch',
                    publicToDrivers: false,
                });
                tx.update(driverRef, { 
                    availability: 'busy', 
                    currentJobId: ride.id 
                });
            });

            toast({ title: "Success", description: `Ride assigned to pilot.` });
            onAssign();

        } catch (error: any) {
            toast({ title: "Assignment Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsAssigning(false);
            onOpenChange(false);
        }
    };

    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Select an available pilot to assign this ride request.</p>
            <Select onValueChange={setSelectedDriver}>
                <SelectTrigger>
                    <SelectValue placeholder="Choose a pilot..." />
                </SelectTrigger>
                <SelectContent>
                    {availableDrivers?.filter(d => d.id !== '_init').map(driver => (
                        <SelectItem key={driver.id} value={driver.id}>
                            {driver.firstName} {driver.lastName}
                        </SelectItem>
                    ))}
                    {availableDrivers?.filter(d => d.id !== '_init').length === 0 && <p className="p-4 text-sm text-muted-foreground text-center">No online pilots.</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedDriver || isAssigning} className="w-full h-12 font-black uppercase tracking-widest text-xs">
                {isAssigning ? 'Assigning...' : 'Confirm Assignment'}
            </Button>
        </div>
    );
}

const getColumns = (
    openAssignDialog: (ride: Ride) => void,
    handleStatusUpdate: (rideId: string, status: Ride['status']) => void,
    handleViewInvoice: (ride: Ride) => void,
    openDetailsDialog: (ride: Ride) => void,
    onViewDetail: (ride: Ride) => void
): ColumnDef<Ride>[] => [
  {
    accessorKey: 'id',
    header: 'Ride ID',
    cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
  },
  {
    accessorKey: 'userId',
    header: 'Passenger',
    cell: ({ row }) => <ProfileDisplay id={row.original.userId} type="user" />
  },
  {
    accessorKey: 'driverId',
    header: 'Pilot',
    cell: ({ row }) => <ProfileDisplay id={row.original.driverId} type="driver" />
  },
  {
    accessorKey: 'createdAt',
    header: 'Booked At',
    cell: ({ row }) => {
        const { createdAt } = row.original;
        if (!createdAt) return 'N/A';
        const date = createdAt.toDate ? createdAt.toDate() : (createdAt.seconds ? new Date(createdAt.seconds * 1000) : new Date(createdAt));
        
        if (isNaN(date.getTime())) {
            return <span className="text-[10px] font-bold text-muted-foreground uppercase">Invalid</span>;
        }
        
        return (
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-foreground uppercase whitespace-nowrap">{format(date, 'p')}</span>
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-tighter">{format(date, 'MMM d, yyyy')}</span>
            </div>
        );
    }
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status;
        const variant = status === 'completed' ? 'default' : (status === 'cancelled' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize h-5 text-[9px] font-black px-2 tracking-tighter">{status.replace('_', ' ')}</Badge>
    },
  },
   {
    accessorKey: 'fare',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} className="text-[10px] font-bold uppercase tracking-widest">
                Fare <ArrowUpDown className="ml-2 h-3 w-3" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-black text-primary">₣{row.original.fare.toLocaleString()}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const ride = row.original;
      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">Management</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => onViewDetail(ride)}>
                    <Eye className="mr-2 h-4 w-4" /> View Detail Receipt
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleViewInvoice(ride)}>
                    <Receipt className="mr-2 h-4 w-4" /> Export Invoice
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!!ride.driverId} onClick={() => openAssignDialog(ride)}>
                    Assign to Pilot
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openDetailsDialog(ride)}>Operational Intel</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">System Actions</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => handleStatusUpdate(ride.id, 'driver_arriving')}>Mark Driver Arriving</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleStatusUpdate(ride.id, 'in_progress')}>Mark In Progress</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleStatusUpdate(ride.id, 'completed')} className="text-green-500">Mark Completed</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleStatusUpdate(ride.id, 'cancelled')} className="text-destructive font-bold">
                    <Trash2 size={16} className="mr-2" /> Terminate & Refund
                </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];

export default function RidesPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);
    const [assigningRide, setAssigningRide] = React.useState<Ride | null>(null);
    const [detailsRide, setDetailsRide] = React.useState<Ride | null>(null);

    const ridesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: rides, isLoading } = useCollection<Ride>(ridesQuery);

    const handleStatusUpdate = async (rideId: string, status: Ride['status']) => {
        if (!firestore) return;

        if (status === 'cancelled') {
            try {
                const result = await cancelMissionAndRefund({
                    missionId: rideId,
                    missionType: 'Ride',
                    reason: 'Administrative termination'
                });
                if (result.success) {
                    toast({ title: 'Ride Terminated', description: 'Payment has been returned to the customer\'s wallet.' });
                } else {
                    throw new Error(result.error);
                }
            } catch (error: any) {
                toast({ variant: 'destructive', title: "Cancellation Failed", description: error.message });
            }
            return;
        }

        const rideRef = doc(firestore, 'rides', rideId);
        try {
            await updateDoc(rideRef, { status });
            toast({ title: 'Status Updated', description: `Ride marked as ${status.replace('_', ' ')}.` });
        } catch (error: any) {
            toast({ title: 'Update Failed', description: error.message, variant: 'destructive' });
        }
    };

    const handleViewInvoice = async (ride: Ride) => {
        if (!firestore) return;
        
        const userRef = doc(firestore, 'users', ride.userId);
        const driverRef = ride.driverId ? doc(firestore, 'drivers', ride.driverId) : null;
        
        const [userSnap, driverSnap] = await Promise.all([
            getDoc(userRef),
            driverRef ? getDoc(driverRef) : Promise.resolve(null)
        ]);

        const userData = userSnap.exists() ? userSnap.data() : null;
        const driverData = driverSnap?.exists() ? driverSnap.data() : null;

        const rideDate = ride.createdAt?.toDate ? ride.createdAt.toDate() : (ride.createdAt?.seconds ? new Date(ride.createdAt.seconds * 1000) : new Date());

        const brandName = ride.rideClass?.toLowerCase().includes('premium') ? 'Lyft Premium' : 'LyftGo';

        const invoiceData: InvoiceData = {
            id: ride.id,
            date: rideDate,
            status: ride.status,
            type: 'Ride',
            customer: {
                name: userData ? `${userData.firstName} ${userData.lastName}` : 'Passenger',
                email: userData?.email,
                phone: userData?.phoneNumber,
                address: ride.dropoffAddress,
            },
            provider: {
                name: brandName,
                details: driverData?.vehicleDetails ? `${driverData.vehicleDetails.model} (${driverData.vehicleDetails.licensePlate})` : 'Eatalyft Network',
            },
            items: [
                { description: `Core Mobility Fare (ID: ${ride.id.substring(0,6)})`, quantity: 1, price: ride.fare * 0.85 },
                { description: 'Platform Service & Safety Fee', quantity: 1, price: ride.fare * 0.10 },
                { description: 'Urban Passenger Insurance', quantity: 1, price: ride.fare * 0.05 },
            ],
            subtotal: ride.fare * 0.85,
            tax: ride.fare * 0.05,
            fees: ride.fare * 0.10,
            total: ride.fare,
            notes: `Official ${brandName} session receipt. This transaction was GPS-tracked and verified by the platform core.`,
        };

        setSelectedInvoice(invoiceData);
    };
    
    const handleDetailNavigate = (ride: Ride) => {
        router.push(`/history/ride/${ride.id}`);
    };

    const columns = React.useMemo(() => getColumns(setAssigningRide, handleStatusUpdate, handleViewInvoice, setDetailsRide, handleDetailNavigate), []);
    const filteredRides = rides?.filter(p => p.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Mobility Archive</CardTitle>
                    <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Global ride history and session auditing</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9 rounded-lg font-bold text-xs uppercase tracking-widest shadow-sm">
                        <Car className="size-3 mr-2" /> Live Fleet
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                    <div className="overflow-x-auto">
                        <DataTable columns={columns} data={filteredRides} filterColumn="id" />
                    </div>
                )}
            </CardContent>
        </Card>

        <Dialog open={!!assigningRide} onOpenChange={(open) => !open && setAssigningRide(null)}>
            <DialogContent className="max-w-md rounded-2xl p-6">
                <DialogHeader className="mb-4">
                    <DialogTitle className="font-black text-xl uppercase tracking-tighter flex items-center gap-2">
                        <Activity className="text-primary size-5" /> Pilot Dispatch
                    </DialogTitle>
                    <DialogDescription className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">RIDE AUDIT #{assigningRide?.id.substring(0,8).toUpperCase()}</DialogDescription>
                </DialogHeader>
                {assigningRide && (
                    <AssignDriverDialog 
                        ride={assigningRide} 
                        onAssign={() => setAssigningRide(null)}
                        onOpenChange={(open) => !open && setAssigningRide(null)}
                    />
                )}
            </DialogContent>
        </Dialog>

        <Dialog open={!!detailsRide} onOpenChange={(open) => !open && setDetailsRide(null)}>
            <DialogContent className="max-w-xl rounded-2xl p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-6 bg-secondary/30 border-b">
                    <DialogTitle className="font-black text-xl uppercase tracking-tighter">Ride Intelligence</DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Mobility segment overview</DialogDescription>
                </DialogHeader>
                <div className="p-6 pt-4 space-y-4">
                    {detailsRide && (
                        <>
                            <RideRouteMap ride={detailsRide} />
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Pickup Address</p>
                                    <p className="text-sm font-medium">{detailsRide.pickupAddress}</p>
                                </div>
                                <div className="space-y-1 text-right">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Dropoff Address</p>
                                    <p className="text-sm font-medium">{detailsRide.dropoffAddress}</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4 border-t border-border/50 pt-3">
                                <div className="space-y-1">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Service Class</p>
                                    <Badge variant="outline" className="uppercase text-[10px]">{detailsRide.rideClass || 'Standard'}</Badge>
                                </div>
                                <div className="space-y-1 text-right">
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Distance Estimate</p>
                                    <p className="text-sm font-black">{detailsRide.distanceKm?.toFixed(1) || 'N/A'} KM</p>
                                </div>
                            </div>
                        </>
                    )}
                </div>
                <div className="p-4 bg-secondary/10 flex justify-end border-t">
                    <Button variant="ghost" onClick={() => setDetailsRide(null)} className="font-bold text-xs uppercase tracking-widest">Close Record</Button>
                </div>
            </DialogContent>
        </Dialog>

        <InvoiceDialog 
            isOpen={!!selectedInvoice} 
            onOpenChange={(open) => !open && setSelectedInvoice(null)} 
            data={selectedInvoice} 
        />
    </div>
  );
}
