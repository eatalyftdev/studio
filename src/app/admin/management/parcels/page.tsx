'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, ChevronDown, Settings, List, MapPin, Clock, Receipt } from 'lucide-react';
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
import { collection, doc, getDoc, query, orderBy, where, runTransaction, Timestamp, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { GoogleMap, useLoadScript, DirectionsRenderer } from '@react-google-maps/api';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { cn } from '@/lib/utils';

type Parcel = {
  id: string;
  trackingId: string;
  userId: string;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled' | 'assigned';
  price: number;
  createdAt: any;
  agentId?: string;
  userName?: string; 
  userAvatar?: string;
  pickupCoords?: { lat: number; lng: number };
  dropoffCoords?: { lat: number; lng: number };
  pickupLocation: string;
  dropoffLocation: string;
  itemName?: string;
  packageWeight?: number;
};

type Agent = {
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

function ParcelRouteMap({ parcel }: { parcel: Parcel }) {
    const { isLoaded, loadError } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries: ['places'],
    });
    const [directionsResponse, setDirectionsResponse] = React.useState<google.maps.DirectionsResult | null>(null);

    React.useEffect(() => {
        if (isLoaded && parcel.pickupCoords && parcel.dropoffCoords) {
            const directionsService = new window.google.maps.DirectionsService();
            directionsService.route({
                origin: parcel.pickupCoords,
                destination: parcel.dropoffCoords,
                travelMode: window.google.maps.TravelMode.DRIVING,
            }, (result, status) => {
                if (status === 'OK' && result) {
                    setDirectionsResponse(result);
                }
            });
        }
    }, [isLoaded, parcel]);

    if (loadError) return <div>Map cannot be loaded right now, sorry.</div>;
    if (!isLoaded) return <LoadingSpinner />;

    return (
        <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={parcel.pickupCoords || { lat: 0, lng: 0 }}
            zoom={10}
            options={mapOptions}
        >
            {directionsResponse && <DirectionsRenderer directions={directionsResponse} options={{ suppressMarkers: true }} />}
        </GoogleMap>
    );
}


function ParcelDetailsDialog({ parcel, agentName }: { parcel: Parcel; agentName?: string }) {
    if (!parcel) return null;
    const parcelDate = parcel.createdAt?.toDate ? parcel.createdAt.toDate() : (parcel.createdAt?.seconds ? new Date(parcel.createdAt.seconds * 1000) : new Date());

    return (
        <div className="space-y-4">
            <ParcelRouteMap parcel={parcel} />
             <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground">TRACKING ID</p>
                    <p className="font-mono text-sm">{parcel.trackingId}</p>
                </div>
                <div className="space-y-1 text-right">
                    <p className="text-xs font-semibold text-muted-foreground">STATUS</p>
                    <Badge className="capitalize">{parcel.status}</Badge>
                </div>
             </div>
             <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">ROUTE</p>
                <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    <p className="text-sm">{parcel.pickupLocation} ➞ {parcel.dropoffLocation}</p>
                </div>
             </div>
             <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground">CUSTOMER</p>
                    <UserDisplay userId={parcel.userId} />
                </div>
                 <div className="space-y-1 text-right">
                    <p className="text-xs font-semibold text-muted-foreground">AGENT</p>
                    <p className="text-sm font-medium">{agentName || (parcel.agentId ? 'Loading...' : 'Unassigned')}</p>
                </div>
             </div>
             <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground">FARE</p>
                    <p className="font-bold">₣{parcel.price.toFixed(2)}</p>
                </div>
                 <div className="space-y-1 text-right">
                    <p className="text-xs font-semibold text-muted-foreground">DATE</p>
                    <p className="text-sm">{format(parcelDate, 'PPP p')}</p>
                </div>
             </div>
        </div>
    )
}

const UserDisplay = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [customer, setCustomer] = React.useState<{ name: string; avatar: string; } | null>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        const fetchUser = async () => {
            const userRef = doc(firestore, 'users', userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setCustomer({
                    name: `${userData.firstName} ${userData.lastName?.[0] || ''}.`,
                    avatar: userData.photoURL || ''
                });
            } else {
                 setCustomer({ name: 'Unknown User', avatar: '' });
            }
        };
        fetchUser();
    }, [firestore, userId]);

    if (!customer) return <span>Loading...</span>;

    return (
         <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
                <AvatarImage src={customer.avatar} />
                <AvatarFallback>{customer.name?.[0] || 'U'}</AvatarFallback>
            </Avatar>
            <span>{customer.name}</span>
        </div>
    )
}


function AssignAgentDialog({ parcel, onAssign, onOpenChange }: { parcel: Parcel, onAssign: () => void, onOpenChange: (open: boolean) => void }) {
    const { toast } = useToast();
    const [selectedAgent, setSelectedAgent] = React.useState<string | null>(null);
    const firestore = useFirestore();
    const [isAssigning, setIsAssigning] = React.useState(false);

    const agentsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'agents'), where('availability', '==', 'available'));
    }, [firestore]);
    const { data: availableAgents } = useCollection<Agent>(agentsQuery);

    const handleAssign = async () => {
        if (!selectedAgent || !firestore) {
            toast({ title: "Please select an agent.", variant: "destructive" });
            return;
        }

        setIsAssigning(true);
        const parcelRef = doc(firestore, 'parcels', parcel.id);
        const agentRef = doc(firestore, 'agents', selectedAgent);

        try {
            await runTransaction(firestore, async (tx) => {
                const parcelSnap = await tx.get(parcelRef);
                const agentSnap = await tx.get(agentRef);

                if (!parcelSnap.exists() || parcelSnap.data().status !== 'requested') {
                    throw new Error("Parcel is no longer available for assignment.");
                }
                if (!agentSnap.exists() || agentSnap.data().availability !== 'available') {
                    throw new Error("Selected agent is no longer available.");
                }

                tx.update(parcelRef, { 
                    agentId: selectedAgent, 
                    status: 'assigned',
                    assignedBy: 'dispatch',
                    publicToAgents: false,
                });
                tx.update(agentRef, { 
                    availability: 'busy', 
                    currentJobId: parcel.id 
                });
            });

            toast({ title: "Success", description: `Parcel assigned to agent.` });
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
            <p>Select an available agent to assign this delivery to.</p>
            <Select onValueChange={setSelectedAgent}>
                <SelectTrigger>
                    <SelectValue placeholder="Choose an agent..." />
                </SelectTrigger>
                <SelectContent>
                    {availableAgents?.map(agent => (
                        <SelectItem key={agent.id} value={agent.id}>
                            {agent.firstName} {agent.lastName}
                        </SelectItem>
                    ))}
                    {availableAgents?.length === 0 && <p className="p-4 text-sm text-muted-foreground">No online agents.</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedAgent || isAssigning}>
                {isAssigning ? 'Assigning...' : 'Confirm Assignment'}
            </Button>
        </div>
    );
}

const getColumns = (
    openAssignDialog: (parcel: Parcel) => void,
    openDetailsDialog: (parcel: Parcel) => void,
    handleStatusUpdate: (parcelId: string, status: Parcel['status']) => void,
    handleViewInvoice: (parcel: Parcel) => void
): ColumnDef<Parcel>[] => [
  {
    accessorKey: 'trackingId',
    header: 'Tracking ID',
    cell: ({ row }) => <Link href={`/track/${row.original.id}`} className="font-mono hover:underline">{row.original.trackingId}</Link>
  },
  {
    accessorKey: 'userId',
    header: 'Customer',
    cell: ({ row }) => <UserDisplay userId={row.original.userId} />
  },
  {
    accessorKey: 'createdAt',
    header: 'Date',
    cell: ({ row }) => {
        const { createdAt } = row.original;
        if (!createdAt) return 'N/A';
        const date = createdAt.toDate ? createdAt.toDate() : (createdAt.seconds ? new Date(createdAt.seconds * 1000) : new Date(createdAt));
        return format(date, 'PPP');
    }
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant={row.original.status === 'requested' ? 'destructive' : 'secondary'} className="capitalize">{row.original.status.replace('_', ' ')}</Badge>,
  },
   {
    accessorKey: 'price',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
                Fare <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-bold text-primary">₣{row.original.price.toFixed(2)}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const parcel = row.original;
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => handleViewInvoice(parcel)}>
              <Receipt className="mr-2 h-4 w-4" /> View Invoice
            </DropdownMenuItem>
             <DropdownMenuItem disabled={!!parcel.agentId} onClick={() => openAssignDialog(parcel)}>
                Assign to Agent
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => openDetailsDialog(parcel)}>View Details</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Manual Status Update</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => handleStatusUpdate(parcel.id, 'pickup')}>Mark as Picked Up</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleStatusUpdate(parcel.id, 'in_transit')}>Mark as In Transit</DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleStatusUpdate(parcel.id, 'delivered')}>Mark as Delivered</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function ParcelsPage() {
    const { toast } = useToast();
    const router = useRouter();
    const firestore = useFirestore();
    const [assigningParcel, setAssigningParcel] = React.useState<Parcel | null>(null);
    const [detailsParcel, setDetailsParcel] = React.useState<Parcel | null>(null);
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);

    const parcelsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: parcels, isLoading } = useCollection<Parcel>(parcelsQuery);

    const openAssignDialog = (parcel: Parcel) => {
        setAssigningParcel(parcel);
    };
    
    const openDetailsDialog = (parcel: Parcel) => {
        setDetailsParcel(parcel);
    }
    
    const handleManualStatusUpdate = async (parcelId: string, status: Parcel['status']) => {
        if (!firestore) return;
        const parcelRef = doc(firestore, 'parcels', parcelId);
        try {
            await updateDoc(parcelRef, { status });
            toast({ title: 'Status Updated', description: `Parcel ${parcelId.substring(0,6)} marked as ${status}.` });
        } catch (error: any) {
            toast({ title: 'Update Failed', description: error.message, variant: 'destructive' });
        }
    };

    const handleViewInvoice = async (parcel: Parcel) => {
        if (!firestore) return;
        
        const userRef = doc(firestore, 'users', parcel.userId);
        const agentRef = parcel.agentId ? doc(firestore, 'agents', parcel.agentId) : null;
        
        const [userSnap, agentSnap] = await Promise.all([
            getDoc(userRef),
            agentRef ? getDoc(agentRef) : Promise.resolve(null)
        ]);

        const userData = userSnap.exists() ? userSnap.data() : null;
        const agentData = agentSnap?.exists() ? agentSnap.data() : null;

        const parcelDate = parcel.createdAt?.toDate ? parcel.createdAt.toDate() : (parcel.createdAt?.seconds ? new Date(parcel.createdAt.seconds * 1000) : new Date());

        const invoiceData: InvoiceData = {
            id: parcel.id,
            date: parcelDate,
            status: parcel.status === 'delivered' ? 'paid' : 'pending',
            type: 'Parcel',
            customer: {
                name: userData ? `${userData.firstName} ${userData.lastName}` : 'Guest Customer',
                email: userData?.email,
                phone: userData?.phoneNumber,
                address: parcel.dropoffLocation,
            },
            provider: {
                name: agentData ? `${agentData.firstName} ${agentData.lastName}` : 'Eatalyft Logistics',
                details: 'Verified Delivery Fleet Partner',
            },
            items: [
                { description: `Parcel Delivery: ${parcel.itemName || 'Package'} (${parcel.packageWeight || 0}kg)`, quantity: 1, price: parcel.price * 0.85 },
                { description: 'Insurance Coverage & Logistics Tax', quantity: 1, price: parcel.price * 0.05 },
                { description: 'Platform Handling & Processing', quantity: 1, price: parcel.price * 0.10 },
            ],
            subtotal: parcel.price * 0.85,
            tax: parcel.price * 0.05,
            fees: parcel.price * 0.10,
            total: parcel.price,
            notes: `Official Tracking ID: ${parcel.trackingId}. This delivery is insured under our Partner Protection program.`,
        };

        setSelectedInvoice(invoiceData);
    };

    const handleAssignSuccess = () => {};
    
    const columns = React.useMemo(() => getColumns(openAssignDialog, openDetailsDialog, handleManualStatusUpdate, handleViewInvoice), []);
    const filteredParcels = parcels?.filter(p => p.id !== '_init') || [];

  return (
    <>
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <div>
                    <CardTitle>Parcel Delivery Management</CardTitle>
                    <CardDescription>View, manage, and assign all parcel deliveries.</CardDescription>
                </div>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline">
                            Menu <ChevronDown className="ml-2 h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                         <DropdownMenuItem onSelect={() => router.push('/admin/management/parcels')}>
                           <List className="mr-2 h-4 w-4" />
                           <span>All Orders</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => router.push('/admin/settings/parcels')}>
                            <Settings className="mr-2 h-4 w-4" />
                            <span>Fare Settings</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </CardHeader>
            <CardContent>
            {isLoading ? <LoadingSpinner /> : (
                <DataTable columns={columns} data={filteredParcels} filterColumn="trackingId" />
            )}
            </CardContent>
        </Card>
        </div>
        <div className={cn("hidden", !!assigningParcel && "block")}>
            <Dialog open={!!assigningParcel} onOpenChange={(isOpen) => !isOpen && setAssigningParcel(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Assign Parcel #{assigningParcel?.id.substring(0,6)}</DialogTitle>
                    </DialogHeader>
                    {assigningParcel && (
                        <AssignAgentDialog 
                            parcel={assigningParcel}
                            onAssign={handleAssignSuccess}
                            onOpenChange={(open) => !open && setAssigningParcel(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </div>
        <div className={cn("hidden", !!detailsParcel && "block")}>
            <Dialog open={!!detailsParcel} onOpenChange={(isOpen) => !isOpen && setDetailsParcel(null)}>
                <DialogContent className="sm:max-w-[625px]">
                    <DialogHeader>
                        <DialogTitle>Parcel Details</DialogTitle>
                        <DialogDescription>
                            Complete overview of the delivery.
                        </DialogDescription>
                    </DialogHeader>
                    {detailsParcel && <ParcelDetailsDialog parcel={detailsParcel} />}
                </DialogContent>
            </Dialog>
        </div>

        <InvoiceDialog 
            isOpen={!!selectedInvoice} 
            onOpenChange={(open) => !open && setSelectedInvoice(null)} 
            data={selectedInvoice} 
        />
    </>
  );
}
