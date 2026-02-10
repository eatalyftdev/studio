'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, ChevronDown, Settings, List, MapPin, Clock, Receipt, Eye, Trash2, Banknote } from 'lucide-react';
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
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useRouter } from 'next/navigation';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, getDoc, query, orderBy, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { GoogleMap, useLoadScript, DirectionsRenderer } from '@react-google-maps/api';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { updateMissionStatusAction, collectCashPaymentAction } from '../../admin-actions';
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

type Parcel = {
  id: string;
  trackingId: string;
  userId: string;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
  price: number;
  createdAt: any;
  agentId?: string;
  pickupCoords?: { lat: number; lng: number };
  dropoffCoords?: { lat: number; lng: number };
  pickupLocation: string;
  dropoffLocation: string;
  itemName?: string;
  paymentStatus?: string;
};

const mapContainerStyle = { width: '100%', height: '250px', borderRadius: '0.5rem' };
const mapOptions = {
  disableDefaultUI: true,
  styles: [{ elementType: "geometry", stylers: [{ color: "#242f3e" }] }, { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] }],
};

function ParcelRouteMap({ parcel }: { parcel: Parcel }) {
    const { isLoaded } = useLoadScript({ googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '', libraries: ['places'] });
    const [directions, setDirections] = React.useState<google.maps.DirectionsResult | null>(null);

    React.useEffect(() => {
        if (isLoaded && parcel.pickupCoords && parcel.dropoffCoords) {
            const svc = new window.google.maps.DirectionsService();
            svc.route({ origin: parcel.pickupCoords, destination: parcel.dropoffCoords, travelMode: window.google.maps.TravelMode.DRIVING }, (res, stat) => {
                if (stat === 'OK') setDirections(res);
            });
        }
    }, [isLoaded, parcel]);

    if (!isLoaded) return <div className="h-40 bg-muted animate-pulse rounded-xl" />;
    return <GoogleMap mapContainerStyle={mapContainerStyle} center={parcel.pickupCoords} zoom={10} options={mapOptions}>{directions && <DirectionsRenderer directions={directions} options={{ suppressMarkers: true }} />}</GoogleMap>;
}

const UserDisplay = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [customer, setCustomer] = React.useState<{ name: string; avatar: string } | null>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, 'users', userId)).then(snap => {
            if (snap.exists()) {
                const d = snap.data();
                setCustomer({ name: `${d.firstName} ${d.lastName?.[0]}.`, avatar: d.photoURL || '' });
            }
        });
    }, [firestore, userId]);

    if (!customer) return <span className="text-xs opacity-50 animate-pulse">Syncing...</span>;
    return (
         <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50"><AvatarImage src={customer.avatar} /><AvatarFallback>{customer.name[0]}</AvatarFallback></Avatar>
            <span className="text-xs font-bold text-foreground">{customer.name}</span>
        </div>
    );
};

export default function ParcelsPage() {
    const { toast } = useToast();
    const router = useRouter();
    const firestore = useFirestore();
    const [detailsParcel, setDetailsParcel] = React.useState<Parcel | null>(null);
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);

    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc')) : null, [firestore]);
    const { data: parcels, isLoading } = useCollection<Parcel>(parcelsQuery);

    const handleStatusUpdate = async (parcelId: string, status: Parcel['status']) => {
        if (status === 'cancelled') {
            try {
                const res = await cancelMissionAndRefund({ missionId: parcelId, missionType: 'Parcel', reason: 'Admin override' });
                if (res.success) toast({ title: 'Parcel Cancelled', description: 'Settlement refunded to user wallet.' });
            } catch (e: any) { toast({ variant: 'destructive', title: 'Cancellation Failed', description: e.message }); }
            return;
        }

        try {
            const res = await updateMissionStatusAction('parcel', parcelId, status);
            if (res.success) toast({ title: 'Status Synchronized', description: `Parcel marked as ${status}.` });
        } catch (e: any) { toast({ variant: 'destructive', title: 'Update Failed', description: e.message }); }
    };

    const handleCollectCash = async (parcel: Parcel) => {
        try {
            const result = await collectCashPaymentAction('parcel', parcel.id, 'Admin Node');
            if (result.success) toast({ title: "Cash Verified", description: "Ledger updated and payout queued." });
        } catch (e: any) { toast({ variant: 'destructive', title: "Error", description: e.message }); }
    };

    const handleViewInvoice = async (parcel: Parcel) => {
        if (!firestore) return;
        const [userSnap, agentSnap] = await Promise.all([getDoc(doc(firestore, 'users', parcel.userId)), parcel.agentId ? getDoc(doc(firestore, 'agents', parcel.agentId)) : Promise.resolve(null)]);
        const userData = userSnap.exists() ? userSnap.data() : null;
        const agentData = agentSnap?.exists() ? agentSnap.data() : null;
        
        setSelectedInvoice({
            id: parcel.id,
            date: parcel.createdAt?.toDate ? parcel.createdAt.toDate() : new Date(),
            status: parcel.status,
            type: 'Parcel',
            customer: { name: userData ? `${userData.firstName} ${userData.lastName}` : 'Guest', email: userData?.email, address: parcel.dropoffLocation },
            provider: { name: 'E-send Logistics', details: agentData ? `${agentData.firstName} ${agentData.lastName} (Agent)` : 'Pending Assignment' },
            items: [{ description: parcel.itemName || 'Asset Delivery', quantity: 1, price: parcel.price }],
            subtotal: parcel.price * 0.9,
            total: parcel.price,
        });
    };

    const columns: ColumnDef<Parcel>[] = [
      { accessorKey: 'trackingId', header: 'Tracking ID', cell: ({ row }) => <span className="font-mono text-xs font-black">#{row.original.trackingId}</span> },
      { accessorKey: 'userId', header: 'Customer', cell: ({ row }) => <UserDisplay userId={row.original.userId} /> },
      { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge variant={row.original.status === 'requested' ? 'destructive' : 'secondary'} className="capitalize h-5 text-[10px] font-black">{row.original.status}</Badge> },
      { accessorKey: 'price', header: () => <div className="text-right">Fare</div>, cell: ({ row }) => <div className="text-right font-black text-primary">₣{row.original.price.toLocaleString()}</div> },
      { id: 'actions', cell: ({ row }) => (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="rounded-full"><MoreHorizontal className="h-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-bold uppercase opacity-60">Control</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleViewInvoice(row.original)}><Receipt className="mr-2 h-4" /> Invoice</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDetailsParcel(row.original)}><Eye className="mr-2 h-4" /> Intel</DropdownMenuItem>
                {row.original.paymentStatus !== 'paid' && <DropdownMenuItem onSelect={() => handleCollectCash(row.original)} className="text-green-500 font-bold"><Banknote className="mr-2 h-4" /> Confirm Cash</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleStatusUpdate(row.original.id, 'pickup')}>Set Picked Up</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleStatusUpdate(row.original.id, 'in_transit')}>Set In Transit</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleStatusUpdate(row.original.id, 'delivered')} className="text-green-500">Set Delivered</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleStatusUpdate(row.original.id, 'cancelled')} className="text-destructive font-bold"><Trash2 className="mr-2 h-4" /> Terminate</DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      )},
    ];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex justify-between items-center flex-row">
                <div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Logistics Ledger</CardTitle>
                    <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Audit of global parcel nodes</CardDescription>
                </div>
                <Badge variant="outline" className="h-9 px-4 font-black text-[10px] uppercase bg-background border-primary/20 text-primary">Admin SDK Hub</Badge>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : <DataTable columns={columns} data={parcels?.filter(p => p.id !== '_init') || []} filterColumn="trackingId" />}
            </CardContent>
        </Card>

        <Dialog open={!!detailsParcel} onOpenChange={(open) => !open && setDetailsParcel(null)}>
            <DialogContent className="max-w-xl rounded-2xl p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-6 bg-secondary/30 border-b"><DialogTitle className="font-black uppercase tracking-tighter">Parcel Intelligence</DialogTitle></DialogHeader>
                <div className="p-6">{detailsParcel && <ParcelRouteMap parcel={detailsParcel} />}</div>
                <div className="p-4 flex justify-end"><Button variant="ghost" onClick={() => setDetailsParcel(null)} className="font-bold text-xs uppercase">Close Audit</Button></div>
            </DialogContent>
        </Dialog>

        <InvoiceDialog isOpen={!!selectedInvoice} onOpenChange={(open) => !open && setSelectedInvoice(null)} data={selectedInvoice} />
    </div>
  );
}
