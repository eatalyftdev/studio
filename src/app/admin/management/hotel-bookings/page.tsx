'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, BedDouble, Calendar, Receipt, User, MapPin, CheckCircle2, XCircle, Activity, ShieldCheck, DollarSign } from 'lucide-react';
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
import { adminUpdateDocument } from '../../admin-actions';
import { cn } from '@/lib/utils';

type HotelBooking = {
  id: string;
  userId: string;
  hotelId: string;
  hotelName: string;
  totalAmount: number;
  status: 'booked' | 'checked_in' | 'completed' | 'cancelled';
  checkIn: any;
  checkOut: any;
  createdAt: any;
  customerName?: string;
  customerEmail?: string;
};

const IdentityNode = ({ userId, type = 'user' }: { userId: string, type?: 'user' | 'hotel' }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        const coll = type === 'user' ? 'users' : 'hotels';
        getDoc(doc(firestore, coll, userId)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, userId, type]);

    if (!profile) return <div className="h-4 w-20 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-3">
            <Avatar className="size-8 border border-border/50 rounded-lg">
                <AvatarImage src={profile.photoURL || profile.photoUrl} />
                <AvatarFallback className="font-black text-[10px] bg-secondary text-primary uppercase">
                    {(profile.firstName?.[0] || profile.name?.[0] || 'U')}
                </AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold truncate max-w-[120px] uppercase tracking-tighter">
                    {profile.firstName ? `${profile.firstName} ${profile.lastName}` : profile.name}
                </span>
                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                    {type === 'user' ? 'Guest Node' : 'Hub Node'}
                </span>
            </div>
        </div>
    );
};

export default function GlobalStayManifestPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [selectedInvoice, setSelectedInvoice] = React.useState<InvoiceData | null>(null);

    const bookingsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'hotel_bookings'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: bookings, isLoading } = useCollection<HotelBooking>(bookingsQuery);

    const handleStatusUpdate = async (id: string, status: string) => {
        const result = await adminUpdateDocument('hotel_bookings', id, { status, updatedAt: serverTimestamp() });
        if (result.success) toast({ title: "Manifest Updated", description: `Reservation state synchronized to ${status.toUpperCase()}.` });
    };

    const handleViewInvoice = (booking: HotelBooking) => {
        const checkIn = booking.checkIn?.toDate?.() || new Date();
        const checkOut = booking.checkOut?.toDate?.() || new Date();
        
        setSelectedInvoice({
            id: booking.id,
            date: booking.createdAt?.toDate?.() || new Date(),
            status: booking.status,
            type: 'Hotel Order' as any,
            customer: {
                name: booking.customerName || 'Explorer Node',
                email: booking.customerEmail
            },
            provider: {
                name: booking.hotelName,
                details: `Verified Hospitality Hub (Node ID: ${booking.hotelId.substring(0,8)})`
            },
            items: [
                { description: `Elite Accommodation: ${booking.hotelName} (Cycle: ${format(checkIn, 'MMM d')} - ${format(checkOut, 'MMM d')})`, quantity: 1, price: booking.totalAmount }
            ],
            subtotal: booking.totalAmount * 0.95,
            tax: booking.totalAmount * 0.05,
            total: booking.totalAmount,
            notes: `Confirmed reservation at ${booking.hotelName}. Protocol synchronized with the national hospitality grid.`
        });
    };

    const columns: ColumnDef<HotelBooking>[] = [
        {
            accessorKey: 'id',
            header: 'Manifest Ref',
            cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
        },
        {
            accessorKey: 'userId',
            header: 'Guest',
            cell: ({ row }) => <IdentityNode userId={row.original.userId} type="user" />
        },
        {
            accessorKey: 'hotelId',
            header: 'Hub Node',
            cell: ({ row }) => <IdentityNode userId={row.original.hotelId} type="hotel" />
        },
        {
            accessorKey: 'stay',
            header: 'Cycle Period',
            cell: ({ row }) => {
                const start = row.original.checkIn?.toDate?.() || new Date();
                const end = row.original.checkOut?.toDate?.() || new Date();
                return (
                    <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[9px] font-black h-5 border-primary/20 text-primary uppercase">{format(start, 'MMM d')}</Badge>
                        <ArrowRight size={10} className="text-muted-foreground opacity-20" />
                        <Badge variant="outline" className="text-[9px] font-black h-5 border-primary/20 text-primary uppercase">{format(end, 'MMM d')}</Badge>
                    </div>
                );
            }
        },
        {
            accessorKey: 'totalAmount',
            header: () => <div className="text-right">Settlement</div>,
            cell: ({ row }) => <div className="text-right font-black text-foreground">₣{row.original.totalAmount.toLocaleString()}</div>
        },
        {
            accessorKey: 'status',
            header: 'Protocol State',
            cell: ({ row }) => {
                const status = row.original.status || 'booked';
                const config = {
                    booked: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                    checked_in: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
                    completed: 'bg-green-500/10 text-green-500 border-green-500/20',
                    cancelled: 'bg-destructive/10 text-destructive border-destructive/20'
                };
                return <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2 tracking-widest", config[status])}>{status.replace('_', ' ')}</Badge>
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="rounded-xl hover:bg-secondary"><MoreHorizontal size={18} /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2 shadow-2xl">
                            <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">Admin Command</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => handleViewInvoice(row.original)} className="gap-3 py-3 rounded-xl cursor-pointer">
                                <Receipt size={16} /> Inspect Invoice
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'checked_in')} className="text-orange-500 font-bold">Confirm Check-in</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'completed')} className="text-green-500 font-bold">Mark Completed</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'cancelled')} className="text-destructive font-bold">Abort Mission</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            )
        }
    ];

    const filteredBookings = bookings?.filter(b => b.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <Calendar size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Stay Manifests</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60 text-muted-foreground">Global Hospitality Audit Terminal</p>
                    </div>
                </div>
                <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background/50 border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2" /> Admin SDK Synchronized
                </Badge>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
                    <div className="flex items-center gap-3">
                        <Activity className="text-primary size-5 animate-pulse" />
                        <CardTitle className="text-xl font-black uppercase tracking-tight text-foreground">Active Reservations</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredBookings} filterColumn="hotelName" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground shadow-sm border border-border/50"><DollarSign size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-foreground">Revenue Integrity</h4>
                    <p className="text-[9px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                        Stay manifests are synchronized with the user's EataPay wallet node. Final settlement occurs at completed mission status.
                    </p>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-foreground shadow-sm border border-border/50"><CheckCircle2 size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-foreground">Partner Verification</h4>
                    <p className="text-[9px] font-medium text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                        Only reservations processed through authorized hospitality hubs are protected by the national insurance protocol.
                    </p>
                </div>
                <div className="p-8 rounded-[2.5rem] bg-primary/5 border border-primary/10 flex flex-col gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/10"><ShieldCheck size={24}/></div>
                    <h4 className="font-black text-sm uppercase tracking-tighter text-primary">Audit Node Active</h4>
                    <p className="text-[9px] font-black text-primary leading-relaxed uppercase tracking-widest opacity-60">
                        Admin Protocol Node AM-04 is monitoring all stay manifests for geospatial and financial consistency.
                    </p>
                </div>
            </div>

            <InvoiceDialog 
                isOpen={!!selectedInvoice} 
                onOpenChange={(open) => !open && setSelectedInvoice(null)} 
                data={selectedInvoice} 
            />
        </div>
    );
}