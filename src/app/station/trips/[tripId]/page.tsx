'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import {
    doc, collection, query, where, addDoc, updateDoc,
    arrayUnion, serverTimestamp, getDoc
} from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter
} from '@/components/ui/dialog';
import {
    ArrowLeft, Bus, Users, Armchair, Clock, MapPin,
    CheckCircle2, CreditCard, AlertCircle, User, Phone,
    Ticket, LayoutDashboard, Activity, QrCode, BookOpen, Settings, ArrowRightLeft
} from 'lucide-react';
import SeatMap from '@/components/bus/seat-map';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import Link from 'next/link';
import StationNav from '@/components/station/station-nav';

type Trip = {
    id: string;
    origin: string;
    destination: string;
    totalSeats: number;
    occupancy: number;
    price: number;
    bookedSeats?: string[];
    pendingSeats?: string[];
    status: string;
    busNumber?: string;
    busClass?: 'classic' | 'vip';
    departureAt?: any;
    stationName?: string;
    agencyId?: string;
};

type Booking = {
    id: string;
    customerName: string;
    seatNumber: string;
    status: string;
    paymentStatus?: string;
    phone?: string;
    userId?: string;
    bookedByAgent?: boolean;
    createdAt?: any;
};

const statusColor = (s: string) =>
    s === 'completed'   ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
    s === 'scheduled'   ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
    s === 'boarding'    ? 'bg-primary/10 text-primary border-primary/20' :
    s === 'in_progress' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
    s === 'cancelled'   ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                          'bg-secondary text-muted-foreground border-border/50';

export default function StationTripDetailPage() {
    const params   = useParams();
    const router   = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const tripId = params.tripId as string;

    const [agentProfile, setAgentProfile] = useState<{ agencyId: string; stationId: string; stationName: string } | null>(null);
    const [dialogOpen, setDialogOpen]   = useState(false);
    const [selectedSeat, setSelectedSeat] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const [form, setForm] = useState({
        name: '',
        phone: '',
        paid: false,
    });

    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) {
                const d = snap.data();
                setAgentProfile({
                    agencyId:    d.managedAgencyId || '',
                    stationId:   d.stationId || '',
                    stationName: d.stationName || '',
                });
            }
        });
    }, [user, firestore]);

    const tripRef = useMemoFirebase(() => {
        if (!firestore || !tripId) return null;
        return doc(firestore, 'trips', tripId);
    }, [firestore, tripId]);

    const bookingsQuery = useMemoFirebase(() => {
        if (!firestore || !tripId) return null;
        return query(collection(firestore, 'bus'), where('tripId', '==', tripId));
    }, [firestore, tripId]);

    const { data: trip, isLoading }         = useDoc<Trip>(tripRef);
    const { data: allBookings, isLoading: isBookingsLoading } = useCollection<Booking>(bookingsQuery);

    const bookings = allBookings?.filter(b => b.id !== '_init') ?? [];

    const handleSeatClick = useCallback((seatId: string) => {
        if (!trip) return;
        const isBooked  = trip.bookedSeats?.includes(seatId);
        const isPending = trip.pendingSeats?.includes(seatId);
        if (isBooked || isPending) {
            toast({ variant: 'destructive', title: 'Seat Unavailable', description: `Seat ${seatId} is already reserved.` });
            return;
        }
        setSelectedSeat(seatId);
        setForm({ name: '', phone: '', paid: false });
        setDialogOpen(true);
    }, [trip, toast]);

    const handleConfirmBooking = async () => {
        if (!form.name.trim() || !form.phone.trim()) {
            toast({ variant: 'destructive', title: 'Missing info', description: 'Passenger name and phone are required.' });
            return;
        }
        if (!tripRef || !trip || !agentProfile || !selectedSeat) return;
        setIsSaving(true);
        try {
            const bookingId = `AGT-${Date.now().toString(36).toUpperCase()}`;

            await addDoc(collection(firestore!, 'bus'), {
                bookingId,
                tripId,
                agencyId:      agentProfile.agencyId,
                stationId:     agentProfile.stationId,
                seatNumber:    selectedSeat,
                customerName:  form.name.trim(),
                phone:         form.phone.trim(),
                paymentStatus: form.paid ? 'paid' : 'pending',
                status:        form.paid ? 'confirmed' : 'pending',
                bookedByAgent: true,
                agentId:       user?.uid,
                from:          trip.origin,
                to:            trip.destination,
                amount:        trip.price,
                userId:        '',
                createdAt:     serverTimestamp(),
            });

            if (form.paid) {
                await updateDoc(tripRef, {
                    bookedSeats: arrayUnion(selectedSeat),
                    updatedAt: serverTimestamp(),
                });
            } else {
                await updateDoc(tripRef, {
                    pendingSeats: arrayUnion(selectedSeat),
                    updatedAt: serverTimestamp(),
                });
            }

            toast({
                title: form.paid ? 'Seat Confirmed & Paid' : 'Seat Reserved (Pending Payment)',
                description: `Seat ${selectedSeat} assigned to ${form.name.trim()}.`,
            });
            setDialogOpen(false);
        } catch (err) {
            toast({ variant: 'destructive', title: 'Booking Failed', description: (err as Error).message });
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading || isBookingsLoading || !agentProfile) return <LoadingSpinner />;
    if (!trip) return (
        <div className="min-h-screen flex items-center justify-center">
            <p className="font-black uppercase text-muted-foreground">Trip not found</p>
        </div>
    );

    const bookedPaid    = trip.bookedSeats?.length ?? 0;
    const bookedPending = trip.pendingSeats?.length ?? 0;
    const available     = (trip.totalSeats ?? 0) - bookedPaid - bookedPending;
    const departureDate = trip.departureAt?.toDate?.() ?? null;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground">

            {/* Desktop sidebar */}
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-10">
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <div>
                        <span className="text-sm font-black tracking-tighter uppercase block">Station Portal</span>
                        <span className="text-[9px] font-bold text-primary uppercase tracking-widest">{agentProfile.stationName}</span>
                    </div>
                </div>
                <nav className="flex-1 space-y-1">
                    {[
                        { icon: LayoutDashboard, label: 'Dashboard',  href: '/station/dashboard' },
                        { icon: Activity,        label: 'Missions',   href: '/station/trips', active: true },
                        { icon: QrCode,          label: 'Scanner',    href: '/station/scan' },
                        { icon: BookOpen,        label: 'Bookings',   href: '/station/bookings' },
                        { icon: Settings,        label: 'Profile',    href: '/station/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            'w-full flex items-center gap-4 px-4 h-11 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all',
                            item.active ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                        )}>
                            <item.icon size={16} /> {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col pb-32 overflow-x-hidden">

                {/* Header */}
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Seat Management</p>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">
                                {trip.origin.split(' ')[0]} → {trip.destination.split(' ')[0]}
                            </h1>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        {trip.busNumber && (
                            <Badge variant="outline" className="h-9 px-3 rounded-xl border-primary/20 text-primary font-black uppercase tracking-widest text-[9px] bg-primary/5">
                                Bus #{trip.busNumber}
                            </Badge>
                        )}
                        <Badge className={cn('h-9 px-3 rounded-xl font-black text-[9px] uppercase tracking-widest border', statusColor(trip.status))}>
                            {trip.status}
                        </Badge>
                    </div>
                </header>

                <div className="p-6 md:p-10 flex flex-col lg:grid lg:grid-cols-12 gap-10 items-start max-w-7xl mx-auto w-full">

                    {/* ── LEFT PANEL ── */}
                    <section className="w-full lg:col-span-5 space-y-6 lg:sticky lg:top-28">

                        {/* Trip info strip */}
                        <div className="p-5 rounded-[2rem] bg-card border border-border/50 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                                        <Bus size={22} className="text-primary" />
                                    </div>
                                    <div>
                                        <p className="font-black text-base uppercase tracking-tighter">
                                            {trip.origin} <span className="text-muted-foreground/50">→</span> {trip.destination}
                                        </p>
                                        {departureDate && (
                                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5 flex items-center gap-1">
                                                <Clock size={9} /> {format(departureDate, 'PPP · p')}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <p className="font-black text-primary text-sm">{Number(trip.price).toLocaleString()} XAF</p>
                            </div>
                        </div>

                        {/* Seat stats */}
                        <div className="grid grid-cols-3 gap-3">
                            <div className="p-4 rounded-[1.75rem] bg-card border border-primary/20 shadow-sm text-center">
                                <p className="text-2xl font-black text-primary">{bookedPaid}</p>
                                <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mt-1">Paid</p>
                                <div className="size-2 rounded-full bg-primary mx-auto mt-2" />
                            </div>
                            <div className="p-4 rounded-[1.75rem] bg-card border border-amber-500/20 shadow-sm text-center">
                                <p className="text-2xl font-black text-amber-500">{bookedPending}</p>
                                <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mt-1">Unpaid</p>
                                <div className="size-2 rounded-full bg-amber-500 mx-auto mt-2" />
                            </div>
                            <div className="p-4 rounded-[1.75rem] bg-card border border-emerald-500/20 shadow-sm text-center">
                                <p className="text-2xl font-black text-emerald-500">{available}</p>
                                <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mt-1">Free</p>
                                <div className="size-2 rounded-full bg-emerald-500 mx-auto mt-2" />
                            </div>
                        </div>

                        {/* Booking legend hint */}
                        <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-secondary/40 border border-border/50">
                            <AlertCircle size={14} className="text-muted-foreground shrink-0" />
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                                Tap any <span className="text-foreground font-black">open</span> seat to book it. Paid seats are shown in red, unpaid in amber.
                            </p>
                        </div>

                        {/* Passenger roster */}
                        <div className="rounded-[2rem] bg-card border border-border/50 shadow-sm overflow-hidden">
                            <div className="px-6 py-4 bg-secondary/30 border-b border-border/10 flex items-center justify-between">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.3em]">Passenger Roster</h3>
                                <Badge variant="outline" className="text-[8px] font-black uppercase">{bookings.length} seats</Badge>
                            </div>

                            <div className="divide-y divide-border/10 max-h-[420px] overflow-y-auto no-scrollbar">
                                {bookings.length === 0 ? (
                                    <div className="py-12 text-center space-y-2 opacity-30">
                                        <User className="size-8 mx-auto text-muted-foreground" />
                                        <p className="text-[9px] font-black uppercase tracking-[0.2em]">No bookings yet</p>
                                    </div>
                                ) : bookings.map(b => {
                                    const isPaid = b.paymentStatus === 'paid' || b.status === 'confirmed';
                                    return (
                                        <div key={b.id} className="px-5 py-4 flex items-center gap-4 hover:bg-secondary/20 transition-colors">
                                            {/* Status dot */}
                                            <div className={cn(
                                                'size-9 rounded-xl flex items-center justify-center shrink-0',
                                                isPaid ? 'bg-primary/10' : 'bg-amber-500/10'
                                            )}>
                                                {isPaid
                                                    ? <CreditCard size={16} className="text-primary" />
                                                    : <Clock size={16} className="text-amber-500" />
                                                }
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <p className="text-xs font-black uppercase tracking-tighter truncate">{b.customerName || 'Passenger'}</p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        Seat <span className={cn('font-black', isPaid ? 'text-primary' : 'text-amber-500')}>{b.seatNumber}</span>
                                                    </p>
                                                    {b.phone && (
                                                        <p className="text-[8px] font-bold text-muted-foreground/50 truncate">{b.phone}</p>
                                                    )}
                                                </div>
                                            </div>

                                            <Badge className={cn(
                                                'text-[7px] font-black uppercase h-5 shrink-0 border',
                                                isPaid
                                                    ? 'bg-primary/10 text-primary border-primary/20'
                                                    : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                                            )}>
                                                {isPaid ? 'Paid' : 'Unpaid'}
                                            </Badge>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>

                    {/* ── RIGHT PANEL: SEAT MAP ── */}
                    <section className="lg:col-span-7 w-full animate-in fade-in slide-in-from-right-4 duration-1000">
                        <div className="flex items-center justify-between mb-6 px-1">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Live Seat Map</h3>
                            <div className="flex items-center gap-2">
                                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="text-[9px] font-black uppercase tracking-widest text-emerald-500">Real-time</span>
                            </div>
                        </div>

                        <div className="scale-90 md:scale-100 origin-top">
                            <SeatMap
                                busClass={trip.busClass}
                                bookedSeats={trip.bookedSeats}
                                pendingSeats={trip.pendingSeats}
                                pricePerSeat={trip.price}
                                onSeatClick={handleSeatClick}
                                isAdmin={true}
                            />
                        </div>
                    </section>
                </div>
            </main>

            <StationNav />

            {/* ── BOOKING DIALOG ── */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="rounded-[2.5rem] border-border/50 shadow-2xl max-w-md font-display p-0 overflow-hidden">
                    {/* Dialog header band */}
                    <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-8 pt-8 pb-6 border-b border-border/30">
                        <DialogHeader>
                            <div className="flex items-center gap-4 mb-3">
                                <div className="size-12 rounded-2xl bg-primary/15 border border-primary/20 flex items-center justify-center">
                                    <Ticket size={22} className="text-primary" />
                                </div>
                                <div>
                                    <DialogTitle className="text-xl font-black uppercase tracking-tighter leading-none">
                                        Book Seat {selectedSeat}
                                    </DialogTitle>
                                    <DialogDescription className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground mt-1">
                                        {trip.origin} → {trip.destination}
                                    </DialogDescription>
                                </div>
                            </div>
                        </DialogHeader>
                    </div>

                    {/* Form body */}
                    <div className="px-8 py-6 space-y-5">
                        {/* Passenger name */}
                        <div className="space-y-2">
                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                <User size={10} /> Passenger Name
                            </Label>
                            <Input
                                placeholder="Full name"
                                value={form.name}
                                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                className="h-12 rounded-2xl bg-secondary/30 border-border/50 font-bold"
                            />
                        </div>

                        {/* Phone */}
                        <div className="space-y-2">
                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                <Phone size={10} /> Phone Number
                            </Label>
                            <Input
                                placeholder="+237 6XX XXX XXX"
                                value={form.phone}
                                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                                className="h-12 rounded-2xl bg-secondary/30 border-border/50 font-bold"
                            />
                        </div>

                        {/* Payment status toggle */}
                        <div className="space-y-2">
                            <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                                <CreditCard size={10} /> Payment Status
                            </Label>
                            <div className="grid grid-cols-2 gap-3">
                                <button
                                    type="button"
                                    onClick={() => setForm(f => ({ ...f, paid: false }))}
                                    className={cn(
                                        'flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all duration-300',
                                        !form.paid
                                            ? 'border-amber-500 bg-amber-500/10'
                                            : 'border-border/50 bg-secondary/30 hover:border-amber-500/40'
                                    )}
                                >
                                    <Clock size={18} className={!form.paid ? 'text-amber-500' : 'text-muted-foreground'} />
                                    <span className={cn('text-[9px] font-black uppercase tracking-widest', !form.paid ? 'text-amber-600' : 'text-muted-foreground')}>
                                        Not Paid
                                    </span>
                                    <span className={cn('text-[8px] font-bold uppercase tracking-widest', !form.paid ? 'text-amber-500/70' : 'text-muted-foreground/50')}>
                                        Seat reserved
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setForm(f => ({ ...f, paid: true }))}
                                    className={cn(
                                        'flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all duration-300',
                                        form.paid
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border/50 bg-secondary/30 hover:border-primary/40'
                                    )}
                                >
                                    <CheckCircle2 size={18} className={form.paid ? 'text-primary' : 'text-muted-foreground'} />
                                    <span className={cn('text-[9px] font-black uppercase tracking-widest', form.paid ? 'text-primary' : 'text-muted-foreground')}>
                                        Paid
                                    </span>
                                    <span className={cn('text-[8px] font-bold uppercase tracking-widest', form.paid ? 'text-primary/70' : 'text-muted-foreground/50')}>
                                        Seat confirmed
                                    </span>
                                </button>
                            </div>
                        </div>

                        {/* Price summary */}
                        <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-secondary/40 border border-border/50">
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Ticket Price</span>
                            <span className="font-black text-primary text-sm">{Number(trip.price).toLocaleString()} XAF</span>
                        </div>
                    </div>

                    {/* Footer */}
                    <DialogFooter className="px-8 pb-8 gap-3 flex-row">
                        <Button
                            variant="outline"
                            className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px]"
                            onClick={() => setDialogOpen(false)}
                            disabled={isSaving}
                        >
                            Cancel
                        </Button>
                        <Button
                            className={cn(
                                'flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg transition-all',
                                form.paid
                                    ? 'bg-primary text-white shadow-primary/30'
                                    : 'bg-amber-500 text-white shadow-amber-500/30 hover:bg-amber-600'
                            )}
                            onClick={handleConfirmBooking}
                            disabled={isSaving}
                        >
                            {isSaving ? 'Saving…' : form.paid ? 'Confirm & Mark Paid' : 'Reserve (Unpaid)'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
