'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Ticket, MapPin, Calendar as CalendarIcon, Receipt, Building, LayoutGrid, Eye } from 'lucide-react';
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
import { collection, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import SeatMap from '@/components/bus/seat-map';

type BusTicket = {
  id: string;
  userId: string;
  tripId: string;
  busId: string;
  from: string;
  to: string;
  departureDate: any;
  seatNumber: string;
  price: number;
  status: 'booked' | 'used' | 'cancelled' | 'expired';
};

type Trip = {
    id: string;
    busClass: string;
    bookedSeats: string[];
    pendingSeats: string[];
    price: number;
    origin: string;
    destination: string;
};

const ProfileDisplay = ({ id }: { id: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<{ name: string; avatar: string } | null>(null);

    React.useEffect(() => {
        if (!firestore || !id) return;
        const fetchProfile = async () => {
            const userRef = doc(firestore, 'users', id);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setProfile({
                    name: `${userData.firstName} ${userData.lastName?.[0] || ''}.`,
                    avatar: userData.photoURL || ''
                });
            } else {
                 setProfile({ name: 'Passenger', avatar: '' });
            }
        };
        fetchProfile();
    }, [firestore, id]);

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

const getColumns = (handleViewInvoice: (ticket: BusTicket) => void, handleViewManifest: (ticket: BusTicket) => void): ColumnDef<BusTicket>[] => [
  {
    accessorKey: 'id',
    header: 'Ticket ID',
    cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
  },
  {
    accessorKey: 'userId',
    header: 'Passenger',
    cell: ({ row }) => <ProfileDisplay id={row.original.userId} />
  },
  {
    accessorKey: 'route',
    header: 'Route',
    cell: ({ row }) => (
        <div className="flex flex-col">
            <span className="text-[10px] font-black text-foreground uppercase truncate max-w-[120px]">{row.original.from} ➞ {row.original.to}</span>
            <span className="text-[9px] text-muted-foreground uppercase font-black tracking-widest mt-0.5">#{row.original.busId}</span>
        </div>
    )
  },
  {
    accessorKey: 'departureDate',
    header: 'Departure',
    cell: ({ row }) => {
        const { departureDate } = row.original;
        if (!departureDate) return 'N/A';
        const date = departureDate.toDate ? departureDate.toDate() : (departureDate.seconds ? new Date(departureDate.seconds * 1000) : new Date(departureDate));
        return <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap uppercase">{format(date, 'MMM d, p')}</span>;
    }
  },
  {
    accessorKey: 'seatNumber',
    header: 'Seat',
    cell: ({ row }) => <Badge variant="outline" className="font-black text-[9px] h-5 px-2">{row.original.seatNumber}</Badge>
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status || 'booked';
        const variant = status === 'used' ? 'default' : (status === 'cancelled' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize h-5 text-[9px] font-black px-2 tracking-tighter">{status}</Badge>
    },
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
    cell: ({ row }) => <div className="text-right font-black text-primary">₣{(row.original.price || 0).toLocaleString()}</div>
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
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Boarding Pass</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => handleViewInvoice(row.original)}>
                    <Receipt className="mr-2 h-4 w-4" /> View Invoice
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => handleViewManifest(row.original)}>
                    <LayoutGrid className="mr-2 h-4 w-4" /> Manifest Intelligence
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive font-bold">Invalidate Ticket</DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];

export default function BusTicketsPage() {
    const firestore = useFirestore();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);
    const [manifestTrip, setManifestTrip] = React.useState<Trip | null>(null);
    const [isManifestOpen, setIsManifestOpen] = React.useState(false);

    const ticketsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'bus'), orderBy('departureDate', 'desc'));
    }, [firestore]);

    const { data: tickets, isLoading } = useCollection<BusTicket>(ticketsQuery);

    const handleViewInvoice = async (ticket: BusTicket) => {
        if (!firestore) return;
        
        const userRef = doc(firestore, 'users', ticket.userId);
        const userSnap = await getDoc(userRef);
        const userData = userSnap.exists() ? userSnap.data() : null;

        const invoiceData: InvoiceData = {
            id: ticket.id,
            date: new Date(), 
            status: ticket.status,
            type: 'Bus Ticket',
            customer: {
                name: userData ? `${userData.firstName} ${userData.lastName}` : 'Passenger',
                email: userData?.email,
                phone: userData?.phoneNumber,
            },
            provider: {
                name: 'E-Travey Express',
                details: `Inter-City High-Speed Bus (ID: ${ticket.busId})`,
            },
            items: [
                { description: `Core Travel: ${ticket.from} ➞ ${ticket.to} (Seat: ${ticket.seatNumber})`, quantity: 1, price: (ticket.price || 0) * 0.92 },
                { description: 'Passenger Travel Insurance', quantity: 1, price: (ticket.price || 0) * 0.05 },
                { description: 'Station Processing & Handling', quantity: 1, price: (ticket.price || 0) * 0.03 },
            ],
            subtotal: (ticket.price || 0) * 0.92,
            tax: (ticket.price || 0) * 0.05,
            fees: (ticket.price || 0) * 0.03,
            total: (ticket.price || 0),
            notes: `Official E-Travey travel voucher. Please present this invoice at the station terminal 30 minutes before departure. Non-refundable.`,
        };

        setSelectedInvoice(invoiceData);
    };

    const handleViewManifest = async (ticket: BusTicket) => {
        if (!firestore || !ticket.tripId) return;
        const tripSnap = await getDoc(doc(firestore, 'trips', ticket.tripId));
        if (tripSnap.exists()) {
            setManifestTrip({ id: tripSnap.id, ...tripSnap.data() } as Trip);
            setIsManifestOpen(true);
        }
    }
    
    const columns = React.useMemo(() => getColumns(handleViewInvoice, handleViewManifest), []);
    const filteredTickets = tickets?.filter(p => p.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Ticket size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Ticketing Hub</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Inter-city transport administration</CardDescription>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9 rounded-lg font-bold text-xs uppercase tracking-widest shadow-sm">
                        <Building className="size-3 mr-2" /> Station Live
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                    <div className="overflow-x-auto">
                        <DataTable columns={columns} data={filteredTickets} filterColumn="id" />
                    </div>
                )}
            </CardContent>
        </Card>

        <InvoiceDialog 
            isOpen={!!selectedInvoice} 
            onOpenChange={(open) => !open && setSelectedInvoice(null)} 
            data={selectedInvoice} 
        />

        <Dialog open={isManifestOpen} onOpenChange={setIsManifestOpen}>
            <DialogContent className="max-w-2xl rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                        <LayoutGrid className="text-primary size-6" /> Manifest Intelligence
                    </DialogTitle>
                    <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
                        Node audit for mission #{manifestTrip?.id.substring(0,8)}
                    </DialogDescription>
                </DialogHeader>
                <div className="p-8 max-h-[60vh] overflow-y-auto no-scrollbar">
                    {manifestTrip && (
                        <div className="space-y-10">
                            <div className="flex items-center justify-between bg-secondary/50 p-6 rounded-[1.5rem] border border-border/50">
                                <div>
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Route Node</p>
                                    <h4 className="text-lg font-black uppercase tracking-tighter">{manifestTrip.origin.split(' ')[0]} ➞ {manifestTrip.destination.split(' ')[0]}</h4>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Service Class</p>
                                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase">{manifestTrip.busClass}</Badge>
                                </div>
                            </div>
                            <div className="scale-90 origin-top">
                                <SeatMap 
                                    busClass={manifestTrip.busClass}
                                    pricePerSeat={manifestTrip.price}
                                    bookedSeats={manifestTrip.bookedSeats}
                                    pendingSeats={manifestTrip.pendingSeats}
                                    onSeatClick={() => {}}
                                    isAdmin={true}
                                />
                            </div>
                        </div>
                    )}
                </div>
                <div className="p-6 bg-secondary/10 flex justify-end border-t border-border/50">
                    <Button variant="ghost" className="font-black text-[10px] uppercase tracking-widest" onClick={() => setIsManifestOpen(false)}>Close Ledger</Button>
                </div>
            </DialogContent>
        </Dialog>
    </div>
  );
}
