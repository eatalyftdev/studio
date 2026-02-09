'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, ChevronDown, Settings, List, MapPin, Clock, Receipt, Eye, Trash2 } from 'lucide-react';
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
import { cancelMissionAndRefund } from '@/ai/flows/payment-flow';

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
  paymentStatus?: string;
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

    if (loadError) return <div className="p-4 text-destructive">Map error</div>;
    if (!isLoaded) return <div className="h-40 flex items-center justify-center bg-muted rounded-xl">Loading Map...</div>;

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
        <div className="space-y-4 max-h-[80vh] overflow-y-auto pr-2">
            <ParcelRouteMap parcel={parcel} />
             <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Tracking ID</p>
                    <p className="font-mono text-xs font-black">{parcel.trackingId}</p>
                </div>
                <div className="space-y-1 text-right">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Status</p>
                    <Badge variant="outline" className="capitalize text-[10px] h-5">{parcel.status}</Badge>
                </div>
             </div>
             <div className="space-y-1 border-t border-border/50 pt-3">
                <p className="text-[10px] font-bold text-muted-foreground uppercase">Route</p>
                <div className="flex items-center gap-2">
                    <MapPin className="h-3 w-3 text-primary" />
                    <p className="text-xs font-medium truncate">{parcel.pickupLocation} ➞ {parcel.dropoffLocation}</p>
                </div>
             </div>
             <div className="grid grid-cols-2 gap-4 border-t border-border/50 pt-3">
                <div className="space-y-1">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Customer</p>
                    <UserDisplay userId={parcel.userId} />
                </div>
                 <div className="space-y-1 text-right">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Agent</p>
                    <p className="text-xs font-bold text-foreground">{agentName || (parcel.agentId ? 'Loading...' : 'Unassigned')}</p>
                </div>
             </div>
             <div className="grid grid-cols-2 gap-4 border-t border-border/50 pt-3">
                <div className="space-y-1">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Total Fare</p>
                    <p className="font-black text-primary">₣{parcel.price.toLocaleString()}</p>
                </div>
                 <div className="space-y-1 text-right">
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Request Date</p>
                    <p className="text-xs font-medium">{!isNaN(parcelDate.getTime()) ? format(parcelDate, 'MMM d, p') : 'Pending'}</p>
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

    if (!customer) return <span className="text-xs opacity-50 animate-pulse">Loading...</span>;

    return (
         <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50">
                <AvatarImage src={customer.avatar} />
                <AvatarFallback className="text-[10px]">{customer.name?.[0] || 'U'}</AvatarFallback>
            </Avatar>
            <span className="text-xs font-bold text-foreground">{customer.name}</span>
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
            <p className="text-sm text-muted-foreground">Select an available agent to assign this delivery to.</p>
            <Select onValueChange={setSelectedPartner}>
                <SelectTrigger>
                    <SelectValue placeholder="Choose an agent..." />
                </SelectTrigger>
                <SelectContent>
                    {availableAgents?.map(agent => (
                        <SelectItem key={agent.id} value={agent.id}>
                            {agent.firstName} {agent.lastName}
                        </SelectItem>
                    ))}
                    {availableAgents?.length === 0 && <p className="p-4 text-sm text-muted-foreground text-center">No online agents.</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedAgent || isAssigning} className="w-full h-12 font-black uppercase tracking-widest text-xs">
                {isAssigning ? 'Assigning...' : 'Confirm Assignment'}
            </Button>
        </div>
    );
}

const getColumns = (
    openAssignDialog: (parcel: Parcel) => void,
    openDetailsDialog: (parcel: Parcel) => void,
    handleStatusUpdate: (parcelId: string, status: Parcel['status']) => void,
    handleViewInvoice: (parcel: Parcel) => void,
    onViewDetail: (parcel: Parcel) => void
): ColumnDef<Parcel>[] => [
  {
    accessorKey: 'trackingId',
    header: 'Tracking ID',
    cell: ({ row }) => <Link href={`/track/${row.original.id}`} className="font-mono text-xs font-black uppercase hover:text-primary transition-colors">#{row.original.trackingId}</Link>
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
        
        if (isNaN(date.getTime())) {
            return <span className="text-xs font-medium text-muted-foreground whitespace-nowrap uppercase">Invalid</span>;
        }
        
        return <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">{format(date, 'MMM d, p')}</span>;
    }
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <Badge variant={row.original.status === 'requested' ? 'destructive' : 'secondary'} className="capitalize h-5 text-[10px] px-2 font-black tracking-tighter">{row.original.status.replace('_', ' ')}</Badge>,
  },
   {
    accessorKey: 'price',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")} className="text-[10px] font-bold uppercase tracking-widest">
                Fare <ArrowUpDown className="ml-2 h-3 w-3" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-black text-primary">₣{row.original.price.toLocaleString()}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const parcel = row.original;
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
                <DropdownMenuItem onSelect={() => onViewDetail(parcel)}>
                    <Eye className="mr-2 h-4 w-4" /> View Detail Receipt
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleViewInvoice(parcel)}>
                    <Receipt className="mr-2 h-4 w-4" /> Export Invoice
                </DropdownMenuItem>
                <DropdownMenuItem disabled={!!parcel.agentId} onClick={() => openAssignDialog(parcel)}>
                    Assign to Agent
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => openDetailsDialog(parcel)}>Operational Intel</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest">System Actions</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => handleStatusUpdate(parcel.id, 'pickup')}>Mark Picked Up</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleStatusUpdate(parcel.id, 'in_transit')}>Mark In Transit</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleStatusUpdate(parcel.id, 'delivered')} className="text-green-500">Mark Delivered</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => handleStatusUpdate(parcel.id, 'cancelled')} className="text-destructive font-bold">
                    <Trash2 className="size-4 mr-2" /> Terminate & Refund
                </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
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
    
    const handleStatusUpdate = async (parcelId: string, status: Parcel['status']) => {
        if (!firestore) return;

        if (status === 'cancelled') {
            try {
                const result = await cancelMissionAndRefund({
                    missionId: parcelId,
                    missionType: 'Parcel',
                    reason: 'Administrative termination'
                });
                if (result.success) {
                    toast({ title: 'Parcel Cancelled', description: 'Payment has been returned to the customer\'s wallet.' });
                } else {
                    throw new Error(result.error);
                }
            } catch (error: any) {
                toast({ title: 'Cancellation Failed', description: error.message, variant: 'destructive' });
            }
            return;
        }

        const parcelRef = doc(firestore, 'parcels', parcelId);
        try {
            await updateDoc(parcelRef, { status });
            toast({ title: 'Status Updated', description: `Parcel marked as ${status}.` });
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
            status: parcel.status,
            type: 'Parcel',
            customer: {
                name: userData ? `${userData.firstName} ${userData.lastName}` : 'Guest Customer',
                email: userData?.email,
                phone: userData?.phoneNumber,
                address: parcel.dropoffLocation,
            },
            provider: {
                name: 'E-send Logistics',
                details: agentData ? `${agentData.firstName} ${agentData.lastName} (Fleet Agent)` : 'Automated Dispatch',
            },
            items: [
                { description: `E-send Delivery Service (${parcel.itemName || 'Standard Package'})`, quantity: 1, price: parcel.price * 0.85 },
                { description: 'Insurance Coverage & Logistics Tax', quantity: 1, price: parcel.price * 0.05 },
                { description: 'Platform Handling & Processing', quantity: 1, price: parcel.price * 0.10 },
            ],
            subtotal: parcel.price * 0.85,
            tax: parcel.price * 0.05,
            fees: parcel.price * 0.10,
            total: parcel.price,
            notes: `Official E-send Logistics Receipt. Tracking ID: ${parcel.trackingId}. This transaction is verified by the Eatalyft network.`,
        };

        setSelectedInvoice(invoiceData);
    };

    const handleAssignSuccess = () => {};
    
    const handleDetailNavigate = (parcel: Parcel) => {
        router.push(`/history/parcel/${parcel.id}`);
    };

    const columns = React.useMemo(() => getColumns(openAssignDialog, openDetailsDialog, handleStatusUpdate, handleViewInvoice, handleDetailNavigate), []);
    const filteredParcels = parcels?.filter(p => p.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-secondary/30 border-b border-border/10 pb-6">
                <div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Parcel Logistics</CardTitle>
                    <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Manage and track delivery operations</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => router.push('/admin/settings/parcels')} className="h-9 rounded-lg font-bold text-xs uppercase tracking-widest">
                        <Settings className="size-3 mr-2" /> Fare Config
                    </Button>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button size="sm" className="h-9 rounded-lg font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                                Menu <ChevronDown className="ml-2 h-3 w-3" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48 rounded-xl">
                            <DropdownMenuItem onSelect={() => router.push('/admin/management/parcels')}>
                                <List className="mr-2 h-4 w-4" /> All Orders
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled>Report Archive</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                    <div className="overflow-x-auto">
                        <DataTable columns={columns} data={filteredParcels} filterColumn="trackingId" />
                    </div>
                )}
            </CardContent>
        </Card>

        <Dialog open={!!assigningParcel} onOpenChange={(isOpen) => !isOpen && setAssigningParcel(null)}>
            <DialogContent className="max-w-md rounded-2xl p-6">
                <DialogHeader className="mb-4">
                    <DialogTitle className="font-black text-xl uppercase tracking-tighter">Assign Courier</DialogTitle>
                    <DialogDescription className="font-mono text-[10px] text-muted-foreground uppercase tracking-widest">Ref: #{assigningParcel?.id.substring(0,8)}</DialogDescription>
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

        <Dialog open={!!detailsParcel} onOpenChange={(isOpen) => !isOpen && setDetailsParcel(null)}>
            <DialogContent className="max-w-xl rounded-2xl p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-6 bg-secondary/30 border-b">
                    <DialogTitle className="font-black text-xl uppercase tracking-tighter">Parcel Intelligence</DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Global delivery overview</DialogDescription>
                </DialogHeader>
                <div className="p-6 pt-4">
                    {detailsParcel && <ParcelDetailsDialog parcel={detailsParcel} />}
                </div>
                <div className="p-4 bg-secondary/10 flex justify-end border-t">
                    <Button variant="ghost" onClick={() => setDetailsParcel(null)} className="font-bold text-xs uppercase tracking-widest">Close Record</Button>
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
