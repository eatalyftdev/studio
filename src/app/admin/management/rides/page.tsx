'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Receipt, MapPin, User, Car } from 'lucide-react';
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
import { collection, doc, getDoc, query, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';

type Ride = {
  id: string;
  userId: string;
  driverId?: string;
  status: 'searching' | 'matched' | 'driver_arriving' | 'in_progress' | 'completed' | 'cancelled';
  fare: number;
  pickupLocation: string;
  dropoffLocation: string;
  distanceKm?: number;
  createdAt: any;
  rideClass?: string;
};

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

const getColumns = (handleViewInvoice: (ride: Ride) => void): ColumnDef<Ride>[] => [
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
    header: 'Time',
    cell: ({ row }) => {
        const { createdAt } = row.original;
        if (!createdAt) return 'N/A';
        const date = createdAt.toDate ? createdAt.toDate() : (createdAt.seconds ? new Date(createdAt.seconds * 1000) : new Date(createdAt));
        return <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap uppercase">{format(date, 'p')}</span>;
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
      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Ride Context</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleViewInvoice(row.original)}>
                <Receipt className="mr-2 h-4 w-4" /> View Invoice
                </DropdownMenuItem>
                <DropdownMenuItem disabled>
                    <MapPin className="mr-2 h-4 w-4" /> Live GPS Track
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive font-bold">Terminate Session</DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];

export default function RidesPage() {
    const firestore = useFirestore();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);

    const ridesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: rides, isLoading } = useCollection<Ride>(ridesQuery);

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
                address: ride.dropoffLocation,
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
    
    const columns = React.useMemo(() => getColumns(handleViewInvoice), []);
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

        <InvoiceDialog 
            isOpen={!!selectedInvoice} 
            onOpenChange={(open) => !open && setSelectedInvoice(null)} 
            data={selectedInvoice} 
        />
    </div>
  );
}
