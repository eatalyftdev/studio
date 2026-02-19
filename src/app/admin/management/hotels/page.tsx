'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Building, Star, Plus, ShieldCheck, MapPin, Activity, Calendar, Receipt, User, Trash2, Mail, Lock, Phone, Sparkles } from 'lucide-react';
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
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, query, orderBy, getDoc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { adminDeleteDocument, adminUpdateDocument, createHotelAction } from '../../admin-actions';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Hotel = {
  id: string;
  name: string;
  category: string;
  address: string;
  rating: number;
  isVerified: boolean;
  status: 'active' | 'pending' | 'suspended';
  managerId: string;
  pricePerNight: number;
};

type HotelBooking = {
    id: string;
    userId: string;
    hotelId: string;
    hotelName: string;
    totalAmount: number;
    status: string;
    checkIn: any;
    checkOut: any;
    createdAt: any;
};

const HOTEL_CATEGORIES = [
    { id: 'hotel', label: 'Hotel' },
    { id: 'motel', label: 'Motel' },
    { id: 'resort', label: 'Resort' },
    { id: 'villa', label: 'Villa' },
    { id: 'apartment', label: 'Service Apartment' },
    { id: 'guesthouse', label: 'Guest House' },
    { id: 'lodge', label: 'Lodge' },
];

const hotelSchema = z.object({
  hotelName: z.string().min(2, "Hotel name required"),
  managerName: z.string().min(3, "Manager name required"),
  category: z.string().min(1, "Category required"),
  email: z.string().email("Invalid email"),
  phoneNumber: z.string().min(9, "Valid phone required"),
  address: z.string().min(5, "Address required"),
  pricePerNight: z.coerce.number().min(100, "Min ₣100 per night"),
  password: z.string().min(8, "Security key required (8 chars)"),
});

type HotelFormValue = z.infer<typeof hotelSchema>;

function AddHotelForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    
    const form = useForm<HotelFormValue>({
        resolver: zodResolver(hotelSchema),
        defaultValues: {
            hotelName: '',
            managerName: '',
            category: 'hotel',
            email: '',
            phoneNumber: '',
            address: '',
            pricePerNight: 25000,
            password: '',
        }
    });

    const onSubmit = async (data: HotelFormValue) => {
        setIsSubmitting(true);
        try {
            const result = await createHotelAction(data);
            if (result.success) {
                toast({ title: "Hospitality Node Deployed", description: "Hotel partner and manager initialized via Admin SDK." });
                onFormSubmit();
            } else {
                throw new Error(result.error);
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Deployment Failure", description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="hotelName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Hotel Identity</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="category" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Classification</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                        <SelectValue />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    {HOTEL_CATEGORIES.map(cat => <SelectItem key={cat.id} value={cat.id}>{cat.label}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="managerName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Manager Name</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="pricePerNight" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Base Rate (₣/Night)</FormLabel>
                            <FormControl><Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-black" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Hub Email</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Access Key</FormLabel>
                            <FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Support Mobile</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="address" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Physical Address</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3">
                    <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                        Admin SDK Protocol: This operation bypasses client rules to atomically create both database nodes and authentication credentials.
                    </p>
                </div>

                <Button type="submit" disabled={isSubmitting} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Syncing Network...' : 'Initialize Hotel Hub'}
                </Button>
            </form>
        </Form>
    );
}

const IdentityDisplay = ({ userId, collectionName = 'users' }: { userId: string, collectionName?: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, collectionName, userId)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, userId, collectionName]);

    if (!profile) return <div className="h-4 w-20 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2">
            <Avatar className="size-6 border border-border/50">
                <AvatarImage src={profile.photoURL || profile.photoUrl} />
                <AvatarFallback className="text-[8px] font-black">{profile.firstName?.[0] || profile.name?.[0]}</AvatarFallback>
            </Avatar>
            <span className="text-[10px] font-bold truncate max-w-[100px]">{profile.firstName || profile.name}</span>
        </div>
    );
};

export default function AdminHotelsManagement() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isCreateOpen, setIsCreateOpen] = React.useState(false);

    const hotelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'hotels'), orderBy('name', 'asc')) : null, [firestore]);
    const bookingsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'hotel_bookings'), orderBy('createdAt', 'desc')) : null, [firestore]);

    const { data: hotels, isLoading: isHotelsLoading } = useCollection<Hotel>(hotelsQuery);
    const { data: bookings, isLoading: isBookingsLoading } = useCollection<HotelBooking>(bookingsQuery);

    const handleStatusUpdate = async (id: string, status: string) => {
        const result = await adminUpdateDocument('hotels', id, { status });
        if (result.success) toast({ title: "Node Synchronized", description: `Hotel status set to ${status.toUpperCase()}.` });
    };

    const toggleVerification = async (id: string, current: boolean) => {
        const result = await adminUpdateDocument('hotels', id, { isVerified: !current });
        if (result.success) toast({ title: "Trust Node Updated" });
    };

    const hotelColumns: ColumnDef<Hotel>[] = [
        {
            accessorKey: 'name',
            header: 'Hospitality Hub',
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/10 shrink-0">
                        <Building size={20} />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="font-black text-sm uppercase tracking-tighter truncate">{row.original.name}</span>
                        <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">{row.original.category}</span>
                    </div>
                </div>
            )
        },
        {
            accessorKey: 'managerId',
            header: 'Custodian',
            cell: ({ row }) => <IdentityDisplay userId={row.original.managerId} />
        },
        {
            accessorKey: 'pricePerNight',
            header: 'Base Fare',
            cell: ({ row }) => <span className="font-black text-primary">₣{(row.original.pricePerNight || 0).toLocaleString()}</span>
        },
        {
            accessorKey: 'isVerified',
            header: 'Trust Score',
            cell: ({ row }) => row.original.isVerified ? (
                <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20 gap-1.5 text-[8px] font-black uppercase"><ShieldCheck size={10} /> Verified</Badge>
            ) : <Badge variant="secondary" className="text-[8px] font-black uppercase opacity-40">Pending</Badge>
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="rounded-xl hover:bg-secondary"><MoreHorizontal size={18} /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-[1.5rem] p-2 shadow-2xl">
                            <DropdownMenuLabel className="text-[9px] font-black uppercase tracking-widest opacity-60">Admin Command</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => toggleVerification(row.original.id, row.original.isVerified)} className="gap-2 font-bold py-3"><ShieldCheck size={16}/> Toggle Registry Trust</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'active')} className="text-green-500 font-bold">Activate Node</DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'suspended')} className="text-destructive font-bold">Suspend Node</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            )
        }
    ];

    const bookingColumns: ColumnDef<HotelBooking>[] = [
        {
            accessorKey: 'id',
            header: 'Manifest ID',
            cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase">#{row.original.id.substring(0,8)}</span>
        },
        {
            accessorKey: 'hotelName',
            header: 'Hub Node',
            cell: ({ row }) => <span className="text-xs font-black uppercase tracking-tighter text-foreground">{row.original.hotelName}</span>
        },
        {
            accessorKey: 'userId',
            header: 'Guest',
            cell: ({ row }) => <IdentityDisplay userId={row.original.userId} />
        },
        {
            accessorKey: 'checkIn',
            header: 'Cycle Period',
            cell: ({ row }) => {
                const start = row.original.checkIn?.toDate?.() || new Date();
                const end = row.original.checkOut?.toDate?.() || new Date();
                return <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{format(start, 'MMM d')} ➞ {format(end, 'MMM d')}</span>;
            }
        },
        {
            accessorKey: 'totalAmount',
            header: 'Settlement',
            cell: ({ row }) => <span className="font-black text-primary">₣{row.original.totalAmount.toLocaleString()}</span>
        },
        {
            accessorKey: 'status',
            header: 'State',
            cell: ({ row }) => <Badge variant="outline" className="capitalize text-[8px] font-black h-5 px-2">{row.original.status}</Badge>
        }
    ];

    return (
        <div className="w-full space-y-10 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <Building size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter">Hospitality Registry</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Global Stay & Reservation Audit</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] bg-background/50 border-primary/20 text-primary hidden md:flex">
                        <Activity className="size-3.5 mr-2 animate-pulse" /> Live Grid Synchronization
                    </Badge>
                    <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3">
                        <Plus size={18} /> Register New Hub
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-10">
                <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
                        <div className="flex items-center gap-3">
                            <Building className="text-primary size-5" />
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Authorized Stays</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {isHotelsLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                            <DataTable columns={hotelColumns} data={hotels?.filter(h => h.id !== '_init') || []} filterColumn="name" />
                        )}
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
                        <div className="flex items-center gap-3">
                            <Calendar className="text-primary size-5" />
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Global Reservations Manifest</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent className="p-0">
                        {isBookingsLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                            <DataTable columns={bookingColumns} data={bookings?.filter(b => b.id !== '_init') || []} filterColumn="hotelName" />
                        )}
                    </CardContent>
                </Card>
            </div>

            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="max-w-xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                    <DialogHeader className="p-8 bg-secondary/30 border-b">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Sparkles className="text-primary size-6 animate-pulse" /> Initialize Hospitality Node
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold uppercase tracking-widest mt-1">Deploy a new hotel partner and manager identity node.</DialogDescription>
                    </DialogHeader>
                    <div className="p-8">
                        <AddHotelForm onFormSubmit={() => setIsCreateOpen(false)} />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
