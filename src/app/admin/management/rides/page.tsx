'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Receipt, MapPin, User, Car, Clock, ShieldCheck, Activity, Eye, Trash2, Banknote } from 'lucide-react';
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
import { collection, doc, getDoc, query, orderBy, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { GoogleMap, DirectionsRenderer } from '@react-google-maps/api';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { updateMissionStatusAction, collectCashPaymentAction, refundMissionAction } from '../../admin-actions';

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

const mapContainerStyle = { width: '100%', height: '250px', borderRadius: '0.5rem' };
const mapOptions = {
  disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID',
  styles: [{ elementType: "geometry", stylers: [{ color: "#242f3e" }] }, { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] }],
};

function RideRouteMap({ ride }: { ride: Ride }) {
    const { isLoaded, loadError } = useGoogleMaps();
    const [directions, setDirections] = React.useState<google.maps.DirectionsResult | null>(null);

    React.useEffect(() => {
        if (isLoaded && ride.pickupCoords && ride.dropoffCoords) {
            const svc = new window.google.maps.DirectionsService();
            svc.route({ origin: { lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude }, destination: { lat: ride.dropoffCoords.latitude, lng: ride.dropoffCoords.longitude }, travelMode: window.google.maps.TravelMode.DRIVING }, (res, stat) => {
                if (stat === 'OK') setDirections(res);
            });
        }
    }, [isLoaded, ride]);

    if (!isLoaded) return <div className="h-40 bg-muted animate-pulse rounded-xl" />;
    return <GoogleMap mapContainerStyle={mapContainerStyle} center={ride.pickupCoords ? { lat: ride.pickupCoords.latitude, lng: ride.pickupCoords.longitude } : { lat: 0, lng: 0 }} zoom={10} options={mapOptions}>{directions && <DirectionsRenderer directions={directions} options={{ suppressMarkers: true }} />}</GoogleMap>;
}

const ProfileDisplay = ({ id, type }: { id?: string, type: 'user' | 'driver' }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<{ name: string; avatar: string } | null>(null);
    React.useEffect(() => {
        if (!firestore || !id) return;
        getDoc(doc(firestore, type === 'user' ? 'users' : 'drivers', id)).then(snap => {
            if (snap.exists()) {
                const data = snap.data();
                setProfile({ name: `${data.firstName} ${data.lastName?.[0] || ''}.`, avatar: data.photoURL || data.photoUrl || '' });
            }
        });
    }, [firestore, id, type]);
    if (!id) return <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-50">Unassigned</span>;
    if (!profile) return <div className="h-4 w-24 bg-muted animate-pulse rounded"></div>;
    return <div className="flex items-center gap-2"><Avatar className="h-6 w-6 border border-border/50"><AvatarImage src={profile.avatar} /><AvatarFallback>{profile.name[0]}</AvatarFallback></Avatar><span className="text-xs font-bold">{profile.name}</span></div>;
}

export default function RidesPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);
    const [detailsRide, setDetailsRide] = React.useState<Ride | null>(null);

    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), orderBy('createdAt', 'desc')) : null, [firestore]);
    const { data: rides, isLoading } = useCollection<Ride>(ridesQuery);

    const handleStatusUpdate = async (rideId: string, status: Ride['status']) => {
        const result = await updateMissionStatusAction('ride', rideId, status);
        if (result.success) toast({ title: 'Status Synchronized', description: `Ride marked as ${status}.` });
    };

    const handleRefund = async (ride: Ride) => {
        const result = await refundMissionAction(ride.id, 'Ride', 'Administrative termination');
        if (result.success) toast({ title: 'Mission Terminated', description: 'Paid amount returned to user wallet.' });
        else toast({ variant: 'destructive', title: 'Refund Failed', description: (result as { error?: string }).error });
    };

    const handleCollectCash = async (ride: Ride) => {
        const result = await collectCashPaymentAction('ride', ride.id, 'Admin Node');
        if (result.success) toast({ title: "Cash Verified", description: "Ledger updated via Admin SDK." });
    };

    const handleViewInvoice = async (ride: Ride) => {
        if (!firestore) return;
        const [userSnap, driverSnap] = await Promise.all([getDoc(doc(firestore, 'users', ride.userId)), ride.driverId ? getDoc(doc(firestore, 'drivers', ride.driverId)) : Promise.resolve(null)]);
        const userData = userSnap.exists() ? userSnap.data() : null;
        const driverData = driverSnap?.exists() ? driverSnap.data() : null;
        
        setSelectedInvoice({
            id: ride.id,
            date: ride.createdAt?.toDate ? ride.createdAt.toDate() : new Date(),
            status: ride.status,
            type: 'Ride',
            customer: { name: userData ? `${userData.firstName} ${userData.lastName}` : 'Guest', email: userData?.email, address: ride.dropoffAddress },
            provider: { name: ride.rideClass || 'Lyft Mobility', details: driverData?.vehicleDetails ? `${driverData.vehicleDetails.model} (${driverData.vehicleDetails.licensePlate})` : 'Pending' },
            items: [{ description: 'Core Mobility Fare', quantity: 1, price: ride.fare }],
            subtotal: ride.fare * 0.9,
            total: ride.fare,
        });
    };

    const columns: ColumnDef<Ride>[] = [
      { accessorKey: 'id', header: 'Ride ID', cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase">#{row.original.id.substring(0, 8)}</span> },
      { accessorKey: 'userId', header: 'Passenger', cell: ({ row }) => <ProfileDisplay id={row.original.userId} type="user" /> },
      { accessorKey: 'driverId', header: 'Pilot', cell: ({ row }) => <ProfileDisplay id={row.original.driverId} type="driver" /> },
      { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge variant={row.original.status === 'completed' ? 'default' : 'secondary'} className="capitalize h-5 text-[9px] font-black px-2">{row.original.status}</Badge> },
      { accessorKey: 'fare', header: () => <div className="text-right">Fare</div>, cell: ({ row }) => <div className="text-right font-black text-primary">₣{(row.original.fare || 0).toLocaleString()}</div> },
      { id: 'actions', cell: ({ row }) => (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="rounded-full"><MoreHorizontal className="h-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] uppercase font-bold">Control</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setDetailsRide(row.original)}><Eye className="mr-2 h-4 w-4" /> Intel</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleViewInvoice(row.original)}><Receipt className="mr-2 h-4 w-4" /> Invoice</DropdownMenuItem>
                {row.original.paymentStatus !== 'paid' && <DropdownMenuItem onSelect={() => handleCollectCash(row.original)} className="text-green-500 font-bold"><Banknote className="mr-2 h-4 w-4" /> Confirm Cash</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleStatusUpdate(row.original.id, 'in_progress')}>Force Progress</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleStatusUpdate(row.original.id, 'completed')} className="text-green-500">Force Complete</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => handleRefund(row.original)} className="text-destructive font-bold"><Trash2 size={16} className="mr-2" /> Terminate & Refund</DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      )},
    ];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <CardTitle className="text-xl font-black uppercase tracking-tight">Mobility Ledger</CardTitle>
                <Badge variant="outline" className="h-9 px-4 rounded-lg font-black text-[10px] uppercase tracking-widest bg-background/50 border-primary/20 text-primary">Admin SDK Hub</Badge>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : <DataTable columns={columns} data={rides?.filter(p => p.id !== '_init') || []} filterColumn="id" />}
            </CardContent>
        </Card>

        <Dialog open={!!detailsRide} onOpenChange={(open) => !open && setDetailsRide(null)}>
            <DialogContent className="max-w-xl rounded-2xl p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-6 bg-secondary/30 border-b"><DialogTitle className="font-black text-xl uppercase tracking-tighter">Ride Intelligence</DialogTitle></DialogHeader>
                <div className="p-6 pt-4 space-y-4">{detailsRide && <><RideRouteMap ride={detailsRide} /><div className="grid grid-cols-2 gap-4"><div><p className="text-[10px] font-bold text-muted-foreground uppercase">Pickup</p><p className="text-sm font-medium">{detailsRide.pickupAddress}</p></div><div className="text-right"><p className="text-[10px] font-bold text-muted-foreground uppercase">Dropoff</p><p className="text-sm font-medium">{detailsRide.dropoffAddress}</p></div></div></>}</div>
                <div className="p-4 bg-secondary/10 flex justify-end border-t"><Button variant="ghost" onClick={() => setDetailsRide(null)} className="font-bold text-xs uppercase">Close Audit</Button></div>
            </DialogContent>
        </Dialog>

        <InvoiceDialog isOpen={!!selectedInvoice} onOpenChange={(open) => !open && setSelectedInvoice(null)} data={selectedInvoice} />
    </div>
  );
}
