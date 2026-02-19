'use client';

/**
 * @fileOverview Hospitality Stay Manifest Terminal.
 * High-fidelity booking audit node for Hotel Managers.
 * Synchronized with the global mission manifest and identity hubs.
 */

import React, { useState, useMemo } from 'react';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Calendar, 
    Users, 
    Clock, 
    CheckCircle2, 
    XCircle, 
    Search, 
    ArrowRight,
    Filter,
    Activity,
    ShieldCheck,
    Receipt,
    MoreVertical,
    User,
    BedDouble
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { adminUpdateDocument } from '@/app/admin/admin-actions';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type Booking = {
    id: string;
    userId: string;
    hotelId: string;
    hotelName: string;
    totalAmount: number;
    status: 'booked' | 'checked_in' | 'completed' | 'cancelled';
    checkIn: any;
    checkOut: any;
    createdAt: any;
};

const IdentityNode = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, 'users', userId)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, userId]);

    if (!profile) return <div className="h-4 w-24 bg-secondary animate-pulse rounded-lg"></div>;

    return (
        <div className="flex items-center gap-3">
            <Avatar className="size-10 border-2 border-border/50 rounded-xl shadow-sm">
                <AvatarImage src={profile.photoURL} className="object-cover" />
                <AvatarFallback className="font-black text-xs bg-secondary text-primary uppercase">
                    {profile.firstName?.[0] || 'U'}
                </AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-sm font-black uppercase tracking-tighter truncate text-foreground leading-none">
                    {profile.firstName} {profile.lastName}
                </span>
                <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                    Verified Guest node
                </span>
            </div>
        </div>
    );
};

export default function HotelBookingsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');

    const bookingsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'hotel_bookings'), 
            where('hotelId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user, firestore]);

    const { data: bookings, isLoading } = useCollection<Booking>(bookingsQuery);

    const handleStatusUpdate = async (id: string, status: string) => {
        const result = await adminUpdateDocument('hotel_bookings', id, { status, updatedAt: new Date() });
        if (result.success) {
            toast({ title: "Manifest Synchronized", description: `Stay state updated to ${status.toUpperCase()}.` });
        } else {
            toast({ variant: 'destructive', title: "Sync failure", description: result.error });
        }
    };

    const filteredBookings = useMemo(() => {
        const valid = bookings?.filter(b => b.id !== '_init') || [];
        if (!searchQuery.trim()) return valid;
        const q = searchQuery.toLowerCase();
        return valid.filter(b => b.id.toLowerCase().includes(q));
    }, [bookings, searchQuery]);

    const { activeManifest, historyArchive } = useMemo(() => {
        return {
            activeManifest: filteredBookings.filter(b => ['booked', 'checked_in'].includes(b.status)),
            historyArchive: filteredBookings.filter(b => ['completed', 'cancelled'].includes(b.status))
        };
    }, [filteredBookings]);

    if (isUserLoading || isLoading) return <LoadingSpinner />;

    return (
        <div className="flex-1 flex flex-col space-y-10 animate-in fade-in duration-1000">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <Calendar size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Stay Manifests</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Real-time property reservation ledger</p>
                    </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="relative group flex-1 sm:w-64">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-12 pl-11 rounded-2xl bg-card border-border/50 shadow-inner font-bold text-sm focus-visible:ring-primary/20" 
                            placeholder="Filter Ref ID..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <Badge variant="outline" className="hidden md:flex h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <Activity size={14} className="mr-2 animate-pulse" /> GRID SYNC ACTIVE
                    </Badge>
                </div>
            </header>

            <Tabs defaultValue="active" className="w-full">
                <TabsList className="bg-secondary/30 h-14 p-1.5 rounded-[1.5rem] border border-border/50 inline-flex gap-1 mb-8">
                    <TabsTrigger value="active" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-8 data-[state=active]:bg-card data-[state=active]:shadow-lg h-full transition-all">
                        Active Node ({activeManifest.length})
                    </TabsTrigger>
                    <TabsTrigger value="history" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-8 data-[state=active]:bg-card data-[state=active]:shadow-lg h-full transition-all">
                        Archive ({historyArchive.length})
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="active" className="m-0">
                    <div className="grid grid-cols-1 gap-4">
                        {activeManifest.length > 0 ? activeManifest.map((booking) => (
                            <div key={booking.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2.5rem] p-8 shadow-sm hover:shadow-xl overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                                
                                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8 relative z-10">
                                    <div className="flex items-center gap-6 flex-1 min-w-0">
                                        <IdentityNode userId={booking.userId} />
                                        <div className="h-10 w-px bg-border/50 hidden md:block"></div>
                                        <div className="space-y-1">
                                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Cycle Period</p>
                                            <div className="flex items-center gap-3">
                                                <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary font-black text-[10px] h-6">{format(booking.checkIn?.toDate() || new Date(), 'MMM dd')}</Badge>
                                                <ArrowRight size={12} className="text-muted-foreground opacity-40" />
                                                <Badge variant="outline" className="bg-primary/5 border-primary/20 text-primary font-black text-[10px] h-6">{format(booking.checkOut?.toDate() || new Date(), 'MMM dd')}</Badge>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-10 bg-secondary/30 px-8 py-4 rounded-3xl border border-border/50 shadow-inner shrink-0">
                                        <div className="text-right">
                                            <p className="text-2xl font-black text-foreground tracking-tighter leading-none">₣{booking.totalAmount.toLocaleString()}</p>
                                            <p className="text-[8px] font-black text-muted-foreground uppercase tracking-[0.2em] mt-1.5 opacity-60">Gross Yield</p>
                                        </div>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="rounded-2xl size-12 bg-background border border-border/50">
                                                    <MoreVertical size={20} />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-56 rounded-[1.5rem] p-2 shadow-2xl border-border/50">
                                                <DropdownMenuLabel className="text-[9px] font-black uppercase tracking-widest px-3 py-2 text-muted-foreground">Action Node</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                {booking.status === 'booked' && (
                                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(booking.id, 'checked_in')} className="gap-3 py-3 rounded-xl cursor-pointer text-orange-500 font-bold">
                                                        <Clock size={16} /> Confirm Check-In
                                                    </DropdownMenuItem>
                                                )}
                                                {booking.status === 'checked_in' && (
                                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(booking.id, 'completed')} className="gap-3 py-3 rounded-xl cursor-pointer text-green-500 font-black">
                                                        <CheckCircle2 size={16} /> Finalize Mission
                                                    </DropdownMenuItem>
                                                )}
                                                <DropdownMenuItem className="gap-3 py-3 rounded-xl cursor-pointer">
                                                    <User size={16} /> Guest Intel
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onSelect={() => handleStatusUpdate(booking.id, 'cancelled')} className="gap-3 py-3 rounded-xl cursor-pointer text-destructive font-bold">
                                                    <XCircle size={16} /> Abort Reservation
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </div>
                                <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </div>
                        )) : (
                            <div className="py-32 text-center opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2.5rem] bg-secondary/10 flex flex-col items-center justify-center gap-6">
                                <Activity size={64} className="text-muted-foreground" />
                                <div className="space-y-2">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter">Manifest Inactive</h3>
                                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mx-auto leading-relaxed">
                                        Scanning the national grid for incoming hospitality missions...
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="history" className="m-0">
                    <div className="grid grid-cols-1 gap-4">
                        {historyArchive.length > 0 ? historyArchive.map((booking) => (
                            <div key={booking.id} className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border/50 opacity-60 grayscale hover:grayscale-0 hover:opacity-100 transition-all duration-500">
                                <div className="flex items-center gap-6">
                                    <IdentityNode userId={booking.userId} />
                                    <div className="flex flex-col gap-1">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Stay ID: #{booking.id.substring(0,8).toUpperCase()}</span>
                                        <p className="text-xs font-bold uppercase">{format(booking.checkIn?.toDate() || new Date(), 'MMM d')} - {format(booking.checkOut?.toDate() || new Date(), 'MMM d, yyyy')}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-10">
                                    <div className="text-right">
                                        <p className="text-lg font-black text-foreground">₣{booking.totalAmount.toLocaleString()}</p>
                                        <Badge variant="outline" className={cn(
                                            "mt-1 text-[8px] font-black uppercase h-5 px-2",
                                            booking.status === 'completed' ? "text-green-500 border-green-500/20" : "text-destructive border-destructive/20"
                                        )}>
                                            {booking.status}
                                        </Badge>
                                    </div>
                                    <Button variant="ghost" size="icon" className="rounded-xl bg-secondary/50" asChild>
                                        <Link href={`/history/hotel/${booking.id}`}>
                                            <Receipt size={18} />
                                        </Link>
                                    </Button>
                                </div>
                            </div>
                        )) : (
                            <div className="py-20 text-center opacity-20 grayscale border-2 border-dashed border-border/50 rounded-[2rem]">
                                <p className="text-[10px] font-black uppercase tracking-widest">No archived stay manifests</p>
                            </div>
                        )}
                    </div>
                </TabsContent>
            </Tabs>

            <div className="p-10 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <ShieldCheck size={32} />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Security Protocol Active</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                        Every reservation is end-to-end synchronized with the Eatalyft financial ledger. Protocol version v2.0.4 • Secure Node AM-04.
                    </p>
                </div>
            </div>
        </div>
    );
}
