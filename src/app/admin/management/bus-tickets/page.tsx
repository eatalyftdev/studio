'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Ticket, MapPin, Calendar as CalendarIcon, Receipt } from 'lucide-react';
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

type BusTicket = {
  id: string;
  userId: string;
  busId: string;
  from: string;
  to: string;
  departureDate: any;
  seatNumber: string;
  price: number;
  status: 'booked' | 'used' | 'cancelled' | 'expired';
};

const UserDisplay = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = React.useState('Loading...');

    React.useEffect(() => {
        if (!firestore || !userId) return;
        const fetchUser = async () => {
            const userRef = doc(firestore, 'users', userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setName(`${userData.firstName} ${userData.lastName?.[0] || ''}.`);
            } else {
                 setName('Unknown');
            }
        };
        fetchUser();
    }, [firestore, userId]);

    return <span>{name}</span>;
}

const getColumns = (handleViewInvoice: (ticket: BusTicket) => void): ColumnDef<BusTicket>[] => [
  {
    accessorKey: 'id',
    header: 'Ticket ID',
    cell: ({ row }) => <span className="font-mono text-xs uppercase">#{row.original.id.substring(0, 8)}</span>
  },
  {
    accessorKey: 'userId',
    header: 'Passenger',
    cell: ({ row }) => <UserDisplay userId={row.original.userId} />
  },
  {
    accessorKey: 'route',
    header: 'Route',
    cell: ({ row }) => (
        <div className="flex flex-col">
            <span className="text-xs font-bold text-foreground">{row.original.from} ➔ {row.original.to}</span>
            <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-tighter">Inter-City Express</span>
        </div>
    )
  },
  {
    accessorKey: 'departureDate',
    header: 'Departure',
    cell: ({ row }) => {
        const { departureDate } = row.original;
        if (!departureDate) return 'N/A';
        const date = departureDate.toDate ? departureDate.toDate() : new Date(departureDate);
        return format(date, 'MMM d, p');
    }
  },
  {
    accessorKey: 'seatNumber',
    header: 'Seat',
    cell: ({ row }) => <Badge variant="outline" className="font-bold">{row.original.seatNumber}</Badge>
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status || 'booked';
        const variant = status === 'used' ? 'default' : (status === 'cancelled' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize">{status}</Badge>
    },
  },
   {
    accessorKey: 'price',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
                Price <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-bold text-primary">₣{row.original.price ? row.original.price.toFixed(2) : '0.00'}</div>
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Ticket Actions</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => handleViewInvoice(row.original)}>
              <Receipt className="mr-2 h-4 w-4" /> View Invoice
            </DropdownMenuItem>
            <DropdownMenuItem disabled>Print E-Ticket</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive">Revoke Ticket</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function BusTicketsPage() {
    const firestore = useFirestore();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);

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
            date: new Date(), // Booking date
            status: 'paid',
            type: 'Bus Ticket',
            customer: {
                name: userData ? `${userData.firstName} ${userData.lastName}` : 'Passenger',
                email: userData?.email,
                phone: userData?.phoneNumber,
            },
            provider: {
                name: 'Inter-City Express',
                details: `Bus ID: ${ticket.busId}`,
            },
            items: [
                { description: `Travel from ${ticket.from} to ${ticket.to} (Seat: ${ticket.seatNumber})`, quantity: 1, price: ticket.price * 0.92 },
                { description: 'Passenger Insurance', quantity: 1, price: ticket.price * 0.05 },
                { description: 'Station Processing', quantity: 1, price: ticket.price * 0.03 },
            ],
            subtotal: ticket.price * 0.92,
            tax: ticket.price * 0.05,
            fees: ticket.price * 0.03,
            total: ticket.price,
            notes: "This ticket is non-transferable. Please present your digital or printed invoice at the terminal 30 minutes before departure.",
        };

        setSelectedInvoice(invoiceData);
    };
    
    const columns = React.useMemo(() => getColumns(handleViewInvoice), []);
    const filteredTickets = tickets?.filter(p => p.id !== '_init') || [];

  return (
    <div className="flex-1 space-y-4">
        <Card className="border-none shadow-sm bg-card">
            <CardHeader className="pb-4">
                <div className="flex items-center gap-3 mb-2">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Ticket size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-2xl font-black uppercase tracking-tight">Bus Ticketing</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Inter-city travel administration</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
            {isLoading ? <LoadingSpinner /> : (
                <DataTable columns={columns} data={filteredTickets} filterColumn="id" />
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
