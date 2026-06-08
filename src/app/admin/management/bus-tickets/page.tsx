'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import {
  MoreHorizontal, ArrowUpDown, Ticket, Receipt, Building, LayoutGrid,
  CheckCircle2, XCircle, Clock, Search, RefreshCw, Trash2, Ban, ScanLine,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import {
  collection, query, orderBy, doc, getDoc, updateDoc, deleteDoc, Timestamp,
} from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import InvoiceDialog, { type InvoiceData } from '@/components/admin/invoice-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import SeatMap from '@/components/bus/seat-map';
import { cn } from '@/lib/utils';

type BusTicket = {
  id: string;
  userId: string;
  tripId: string;
  agencyId: string;
  customerName?: string;
  customerPhone?: string;
  from: string;
  to: string;
  departureDate: any;
  departureAt: any;
  seatNumber: string;
  price: number;
  status: 'booked' | 'used' | 'cancelled' | 'expired';
  paymentStatus?: string;
  paymentMethod?: string;
  checkedIn?: boolean;
  ticketCode?: string;
  bookedByRole?: string;
  createdAt?: any;
};

type AgencyTrip = {
  id: string;
  busClass: string;
  bookedSeats: string[];
  pendingSeats: string[];
  price: number;
  origin: string;
  destination: string;
};

const STATUS_CONFIG: Record<string, { label: string; cls: string; Icon: React.ElementType }> = {
  booked:   { label: 'Booked',    cls: 'bg-blue-500/10 text-blue-600 border-blue-500/20',      Icon: Ticket },
  used:     { label: 'Used',      cls: 'bg-green-500/10 text-green-600 border-green-500/20',    Icon: CheckCircle2 },
  cancelled: { label: 'Cancelled', cls: 'bg-red-500/10 text-red-600 border-red-500/20',         Icon: XCircle },
  expired:  { label: 'Expired',   cls: 'bg-muted text-muted-foreground border-border',          Icon: Clock },
};

const PAY_STATUS: Record<string, string> = {
  paid:    'bg-green-500/10 text-green-600 border-green-500/20',
  pending: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  failed:  'bg-red-500/10 text-red-600 border-red-500/20',
};

function toDate(val: any): Date {
  if (!val) return new Date();
  if (val.toDate) return val.toDate();
  if (val.seconds) return new Date(val.seconds * 1000);
  return new Date(val);
}

const AgencyName = React.memo(({ agencyId }: { agencyId?: string }) => {
  const firestore = useFirestore();
  const [name, setName] = React.useState<string>('');
  React.useEffect(() => {
    if (!firestore || !agencyId) return;
    getDoc(doc(firestore, 'agencies', agencyId)).then(s => {
      setName(s.exists() ? (s.data()?.name ?? agencyId) : agencyId);
    }).catch(() => setName(agencyId ?? ''));
  }, [firestore, agencyId]);
  return <span className="truncate max-w-[100px] text-[9px] font-bold text-muted-foreground">{name || agencyId || '—'}</span>;
});
AgencyName.displayName = 'AgencyName';

const PassengerCell = React.memo(({ ticket }: { ticket: BusTicket }) => {
  const firestore = useFirestore();
  const [profile, setProfile] = React.useState<{ name: string; avatar: string } | null>(null);
  React.useEffect(() => {
    if (ticket.customerName) { setProfile({ name: ticket.customerName, avatar: '' }); return; }
    if (!firestore || !ticket.userId) { setProfile({ name: 'Passenger', avatar: '' }); return; }
    getDoc(doc(firestore, 'users', ticket.userId)).then(s => {
      const d = s.exists() ? s.data() : null;
      setProfile({ name: d ? `${d.firstName ?? ''} ${d.lastName ?? ''}`.trim() || 'Passenger' : 'Passenger', avatar: d?.photoURL ?? '' });
    }).catch(() => setProfile({ name: 'Passenger', avatar: '' }));
  }, [firestore, ticket]);
  if (!profile) return <div className="h-4 w-20 bg-muted animate-pulse rounded" />;
  return (
    <div className="flex items-center gap-2">
      <Avatar className="size-6 border border-border/50">
        <AvatarImage src={profile.avatar} />
        <AvatarFallback className="text-[9px] font-black">{profile.name[0]}</AvatarFallback>
      </Avatar>
      <div>
        <p className="text-xs font-bold text-foreground truncate max-w-[90px]">{profile.name}</p>
        {ticket.customerPhone && <p className="text-[9px] font-bold text-muted-foreground">{ticket.customerPhone}</p>}
      </div>
    </div>
  );
});
PassengerCell.displayName = 'PassengerCell';

const getColumns = (
  onCancel: (ticket: BusTicket) => void,
  onDelete: (ticket: BusTicket) => void,
  onViewInvoice: (ticket: BusTicket) => void,
  onViewManifest: (ticket: BusTicket) => void,
): ColumnDef<BusTicket>[] => [
  {
    accessorKey: 'ticketCode',
    header: 'Code',
    cell: ({ row }) => (
      <div>
        <p className="font-mono text-[11px] font-black tracking-widest text-primary">
          {row.original.ticketCode ?? row.original.id.substring(0, 8).toUpperCase()}
        </p>
        <p className="text-[9px] text-muted-foreground font-mono">#{row.original.id.substring(0, 8)}</p>
      </div>
    ),
  },
  {
    accessorKey: 'userId',
    header: 'Passenger',
    cell: ({ row }) => <PassengerCell ticket={row.original} />,
  },
  {
    accessorKey: 'route',
    header: 'Route',
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-[10px] font-black text-foreground uppercase truncate max-w-[120px]">
          {row.original.from} → {row.original.to}
        </span>
        <AgencyName agencyId={row.original.agencyId} />
      </div>
    ),
  },
  {
    accessorKey: 'departureDate',
    header: ({ column }) => (
      <Button variant="ghost" size="sm" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
        className="text-[10px] font-bold uppercase tracking-widest -ml-2 h-7">
        Departure <ArrowUpDown className="ml-1 size-3" />
      </Button>
    ),
    cell: ({ row }) => {
      const d = toDate(row.original.departureAt ?? row.original.departureDate);
      return <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap uppercase">{format(d, 'MMM d, HH:mm')}</span>;
    },
    sortingFn: (a, b) => {
      const da = toDate(a.original.departureAt ?? a.original.departureDate).getTime();
      const db = toDate(b.original.departureAt ?? b.original.departureDate).getTime();
      return da - db;
    },
  },
  {
    accessorKey: 'seatNumber',
    header: 'Seat',
    cell: ({ row }) => (
      <Badge variant="outline" className="font-black text-[9px] h-5 px-2 font-mono">
        {row.original.seatNumber}
      </Badge>
    ),
  },
  {
    accessorKey: 'checkedIn',
    header: 'Check-In',
    cell: ({ row }) => {
      const ci = row.original.checkedIn;
      return ci
        ? <Badge className="text-[9px] h-5 px-2 bg-green-500/10 text-green-600 border-green-500/20 font-black">Checked In</Badge>
        : <Badge variant="outline" className="text-[9px] h-5 px-2 text-muted-foreground font-black">Pending</Badge>;
    },
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      const s = row.original.status ?? 'booked';
      const cfg = STATUS_CONFIG[s] ?? STATUS_CONFIG.booked;
      const Icon = cfg.Icon;
      return (
        <Badge variant="outline" className={cn('text-[9px] h-5 px-2 font-black gap-1', cfg.cls)}>
          <Icon className="size-2.5" />{cfg.label}
        </Badge>
      );
    },
  },
  {
    accessorKey: 'paymentStatus',
    header: 'Payment',
    cell: ({ row }) => {
      const ps = row.original.paymentStatus ?? 'pending';
      return (
        <div className="flex flex-col gap-0.5">
          <Badge variant="outline" className={cn('text-[9px] h-5 px-2 font-black capitalize', PAY_STATUS[ps] ?? '')}>
            {ps}
          </Badge>
          {row.original.paymentMethod && (
            <span className="text-[8px] text-muted-foreground font-bold uppercase">
              {row.original.paymentMethod === 'wallet' ? 'Wallet' : 'MoMo'}
            </span>
          )}
        </div>
      );
    },
  },
  {
    accessorKey: 'price',
    header: ({ column }) => (
      <div className="text-right">
        <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className="text-[10px] font-bold uppercase tracking-widest">
          Fare <ArrowUpDown className="ml-2 size-3" />
        </Button>
      </div>
    ),
    cell: ({ row }) => (
      <div className="text-right font-black text-primary text-xs">
        ₣{(row.original.price || 0).toLocaleString()}
      </div>
    ),
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const ticket = row.original;
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="size-8 p-0 hover:bg-secondary rounded-full">
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-xl">
            <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Actions</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onViewInvoice(ticket)}>
              <Receipt className="mr-2 size-4" /> View Invoice
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onViewManifest(ticket)}>
              <LayoutGrid className="mr-2 size-4" /> View Manifest
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {ticket.status === 'booked' && (
              <DropdownMenuItem onSelect={() => onCancel(ticket)} className="text-amber-600 font-bold">
                <Ban className="mr-2 size-4" /> Cancel Ticket
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => onDelete(ticket)} className="text-destructive font-bold">
              <Trash2 className="mr-2 size-4" /> Delete Permanently
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  },
];

export default function BusTicketsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);
  const [manifestTrip, setManifestTrip] = React.useState<AgencyTrip | null>(null);
  const [isManifestOpen, setIsManifestOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');

  const ticketsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'bus'), orderBy('createdAt', 'desc'));
  }, [firestore]);

  const { data: rawTickets, isLoading } = useCollection<BusTicket>(ticketsQuery);
  const tickets = React.useMemo(() => (rawTickets ?? []).filter(t => t.id !== '_init'), [rawTickets]);

  const filtered = React.useMemo(() => {
    if (!search.trim()) return tickets;
    const q = search.toLowerCase();
    return tickets.filter(t =>
      (t.ticketCode ?? '').toLowerCase().includes(q) ||
      (t.customerName ?? '').toLowerCase().includes(q) ||
      (t.from ?? '').toLowerCase().includes(q) ||
      (t.to ?? '').toLowerCase().includes(q) ||
      (t.seatNumber ?? '').toLowerCase().includes(q) ||
      (t.id ?? '').toLowerCase().includes(q)
    );
  }, [tickets, search]);

  const stats = React.useMemo(() => ({
    total: tickets.length,
    booked: tickets.filter(t => t.status === 'booked').length,
    used: tickets.filter(t => t.status === 'used').length,
    cancelled: tickets.filter(t => t.status === 'cancelled').length,
    revenue: tickets.filter(t => t.paymentStatus === 'paid').reduce((s, t) => s + (t.price ?? 0), 0),
  }), [tickets]);

  const handleCancel = async (ticket: BusTicket) => {
    if (!firestore) return;
    if (!confirm(`Cancel ticket ${ticket.ticketCode ?? ticket.id.substring(0, 8)}? This will update the status to cancelled.`)) return;
    try {
      await updateDoc(doc(firestore, 'bus', ticket.id), {
        status: 'cancelled',
        updatedAt: Timestamp.now(),
      });
      toast({ title: 'Ticket cancelled', description: `Ticket ${ticket.ticketCode ?? ''} has been cancelled.` });
    } catch {
      toast({ title: 'Failed to cancel', variant: 'destructive' });
    }
  };

  const handleDelete = async (ticket: BusTicket) => {
    if (!firestore) return;
    if (!confirm(`Permanently delete ticket ${ticket.ticketCode ?? ticket.id.substring(0, 8)}? This cannot be undone.`)) return;
    try {
      await deleteDoc(doc(firestore, 'bus', ticket.id));
      toast({ title: 'Ticket deleted', description: 'Ticket permanently removed from the database.' });
    } catch {
      toast({ title: 'Failed to delete', variant: 'destructive' });
    }
  };

  const handleViewInvoice = async (ticket: BusTicket) => {
    const invoiceData: InvoiceData = {
      id: ticket.id,
      date: toDate(ticket.createdAt),
      status: ticket.status,
      type: 'Bus Ticket',
      customer: {
        name: ticket.customerName ?? 'Passenger',
        phone: ticket.customerPhone,
      },
      provider: {
        name: 'EataLyft Transport',
        details: `Inter-City Bus · Seat ${ticket.seatNumber}`,
      },
      items: [
        { description: `Travel: ${ticket.from} → ${ticket.to} (Seat: ${ticket.seatNumber})`, quantity: 1, price: (ticket.price ?? 0) * 0.92 },
        { description: 'Passenger Travel Insurance', quantity: 1, price: (ticket.price ?? 0) * 0.05 },
        { description: 'Station Processing & Handling', quantity: 1, price: (ticket.price ?? 0) * 0.03 },
      ],
      subtotal: (ticket.price ?? 0) * 0.92,
      tax: (ticket.price ?? 0) * 0.05,
      fees: (ticket.price ?? 0) * 0.03,
      total: ticket.price ?? 0,
      notes: `Ticket Code: ${ticket.ticketCode ?? ticket.id}. Present at the station 30 minutes before departure.`,
    };
    setSelectedInvoice(invoiceData);
  };

  const handleViewManifest = async (ticket: BusTicket) => {
    if (!firestore || !ticket.tripId) return;
    const snap = await getDoc(doc(firestore, 'trips', ticket.tripId));
    if (snap.exists()) {
      setManifestTrip({ ...(snap.data() as Omit<AgencyTrip, 'id'>), id: snap.id });
      setIsManifestOpen(true);
    }
  };

  const columns = React.useMemo(
    () => getColumns(handleCancel, handleDelete, handleViewInvoice, handleViewManifest),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Tickets', value: stats.total, cls: 'text-foreground' },
          { label: 'Active Bookings', value: stats.booked, cls: 'text-blue-600' },
          { label: 'Used / Travelled', value: stats.used, cls: 'text-green-600' },
          { label: 'Revenue (Paid)', value: `₣${stats.revenue.toLocaleString()}`, cls: 'text-primary' },
        ].map(s => (
          <Card key={s.label} className="border border-border/50 shadow-sm">
            <CardContent className="p-4">
              <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{s.label}</p>
              <p className={cn('font-black text-xl mt-1 tracking-tighter', s.cls)}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-none shadow-sm bg-card overflow-hidden">
        <CardHeader className="bg-secondary/30 border-b border-border/10 pb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Ticket size={20} />
            </div>
            <div>
              <CardTitle className="text-xl font-black uppercase tracking-tight">Ticketing Hub</CardTitle>
              <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">
                All booked bus tickets — {tickets.length} total
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                placeholder="Search code, passenger, route…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8 h-9 rounded-xl text-xs font-bold"
              />
            </div>
            <Button variant="outline" size="icon" className="size-9 rounded-xl" onClick={() => setSearch('')}>
              <RefreshCw className="size-3.5" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-12"><LoadingSpinner /></div>
          ) : (
            <div className="overflow-x-auto">
              <DataTable columns={columns} data={filtered} filterColumn="ticketCode" />
            </div>
          )}
        </CardContent>
      </Card>

      <InvoiceDialog
        isOpen={!!selectedInvoice}
        onOpenChange={open => !open && setSelectedInvoice(null)}
        data={selectedInvoice}
      />

      <Dialog open={isManifestOpen} onOpenChange={setIsManifestOpen}>
        <DialogContent className="max-w-2xl rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
              <ScanLine className="text-primary size-6" /> Seat Manifest
            </DialogTitle>
            <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
              Live seat map for trip #{manifestTrip?.id.substring(0, 8)}
            </DialogDescription>
          </DialogHeader>
          <div className="p-8 max-h-[60vh] overflow-y-auto">
            {manifestTrip && (
              <div className="space-y-6">
                <div className="flex items-center justify-between bg-secondary/50 p-5 rounded-2xl border border-border/50">
                  <div>
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Route</p>
                    <h4 className="text-lg font-black uppercase tracking-tighter mt-0.5">
                      {manifestTrip.origin} → {manifestTrip.destination}
                    </h4>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Class</p>
                    <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase mt-0.5">
                      {manifestTrip.busClass}
                    </Badge>
                  </div>
                </div>
                <div className="scale-90 origin-top">
                  <SeatMap
                    busClass={manifestTrip.busClass}
                    pricePerSeat={manifestTrip.price}
                    bookedSeats={manifestTrip.bookedSeats ?? []}
                    pendingSeats={manifestTrip.pendingSeats ?? []}
                    onSeatClick={() => {}}
                    isAdmin
                  />
                </div>
              </div>
            )}
          </div>
          <div className="p-6 bg-secondary/10 flex justify-end border-t border-border/50">
            <Button variant="ghost" className="font-black text-[10px] uppercase tracking-widest"
              onClick={() => setIsManifestOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
