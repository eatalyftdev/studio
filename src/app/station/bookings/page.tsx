'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, getDoc, collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    ArrowLeft, BookOpen, Search, CheckCircle2, Clock, XCircle, Ticket,
    Edit3, Save, X, Bus, Calendar, FileText,
    ChevronDown, ChevronUp, History, Loader2, DollarSign,
    User, Phone, Hash, ShieldCheck, ExternalLink
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';

import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type BusTicket = {
    id: string; customerName: string; from: string; to: string;
    seatNumber: string; amount?: number; price?: number; totalCharge?: number;
    status: string; bookingStatus?: string; checkedIn?: boolean;
    checkedInAt?: any; createdAt?: any; paymentStatus?: string;
    tripId?: string; agentId?: string; stationId?: string; deleted?: boolean; phone?: string;
    busNumber?: string; bookingId?: string;
};

type BusTrip = {
    id: string;
    origin?: string;
    destination?: string;
    busNumber?: string;
    departureAt?: any;
    totalSeats?: number;
    bookedSeats?: string[];
    pendingSeats?: string[];
    status?: string;
    stationId?: string;
    stationName?: string;
};

type AuditLog = {
    id: string; actionType: string; performedBy: string; performedByRole: string;
    changes: { field: string; from: any; to: any }[];
    timestamp: any; customerName?: string;
};

const PAYMENT_STATUSES = ['paid', 'pending', 'unpaid', 'refunded'] as const;
const BOOKING_STATUSES = ['reserved', 'confirmed', 'cancelled'] as const;

const PAYMENT_LABELS: Record<string, string> = {
    paid: 'Paid',
    pending: 'Pending payment',
    unpaid: 'Unpaid',
    refunded: 'Refunded',
};

const BOOKING_LABELS: Record<string, string> = {
    reserved: 'Booked',
    booked: 'Booked',
    confirmed: 'Confirmed',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
};

function labelPaymentStatus(s?: string) {
    const key = String(s || 'pending').toLowerCase();
    return PAYMENT_LABELS[key] ?? key;
}

function labelBookingStatus(s?: string) {
    const key = String(s || 'reserved').toLowerCase();
    return BOOKING_LABELS[key] ?? key;
}

function toJsDate(v: any): Date | null {
    if (!v) return null;
    if (typeof v?.toDate === 'function') return v.toDate();
    if (typeof v?.seconds === 'number') return new Date(v.seconds * 1000);
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
}

const paymentBadge = (s?: string) => {
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30';
    if (s === 'unpaid') return 'bg-red-500/10 text-red-600 border-red-500/30';
    if (s === 'refunded') return 'bg-slate-500/10 text-slate-600 border-slate-500/30';
    return 'bg-amber-500/10 text-amber-600 border-amber-500/30';
};

const bookingBadge = (s?: string) => {
    if (s === 'confirmed') return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30';
    if (s === 'cancelled' || s === 'refunded') return 'bg-red-500/10 text-red-600 border-red-500/30';
    return 'bg-blue-500/10 text-blue-600 border-blue-500/30';
};

export default function StationBookingsPage() {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();

    const [agencyId, setAgencyId] = useState<string | null>(null);
    const [stationId, setStationId] = useState<string | null>(null);
    const [stationName, setStationName] = useState('');
    const [userRole, setUserRole] = useState<string>('sub_agent');
    const [isReady, setIsReady] = useState(false);
    const [search, setSearch] = useState('');
    const [payFilter, setPayFilter] = useState<string>('all');
    const [bookFilter, setBookFilter] = useState<string>('all');
    const [collapsedTrips, setCollapsedTrips] = useState<Record<string, boolean>>({});

    // Inline edit state
    const [editId, setEditId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<{ customerName: string; phone: string; seatNumber: string; paymentStatus: string; bookingStatus: string }>({
        customerName: '', phone: '', seatNumber: '', paymentStatus: 'pending', bookingStatus: 'reserved',
    });
    const [isSaving, setIsSaving] = useState(false);

    // Audit trail state
    const [auditTicketId, setAuditTicketId] = useState<string | null>(null);
    const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
    const [isAuditLoading, setIsAuditLoading] = useState(false);


    useEffect(() => {
        if (!user || !firestore) return;
        Promise.all([
            getDoc(doc(firestore, 'sub_agents', user.uid)).catch(() => null),
            getDoc(doc(firestore, 'users', user.uid)).catch(() => null),
        ]).then(([subSnap, userSnap]) => {
            const subData = subSnap?.exists() ? subSnap.data() : null;
            const userData = userSnap?.exists() ? userSnap.data() : null;
            const d = subData || userData;
            if (d) {
                setAgencyId(d.managedAgencyId || userData?.managedAgencyId || null);
                setStationId(d.stationId || userData?.stationId || null);
                setStationName(d.stationName || userData?.stationName || '');
                setUserRole(userData?.role || d.role || 'sub_agent');
            }
            setIsReady(true);
        });
    }, [user, firestore]);

    const tripsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('agencyId', '==', agencyId),
            orderBy('departureAt', 'desc')
        );
    }, [agencyId, firestore]);

    const ticketsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(
            collection(firestore, 'bus'),
            where('agencyId', '==', agencyId),
            orderBy('createdAt', 'desc')
        );
    }, [agencyId, firestore]);

    const { data: allTrips, isLoading: tripsLoading } = useCollection<BusTrip>(tripsQuery);
    const { data: allTickets, isLoading } = useCollection<BusTicket>(ticketsQuery);

    const tripsById = useMemo(() => {
        const map = new Map<string, BusTrip>();
        for (const trip of allTrips ?? []) {
            if (trip.id !== '_init') map.set(trip.id, trip);
        }
        return map;
    }, [allTrips]);

    const tickets = useMemo(() => {
        let t = allTickets?.filter(x => x.id !== '_init' && !x.deleted) ?? [];
        if (stationId && userRole === 'sub_agent') {
            t = t.filter(x => !x.stationId || x.stationId === stationId);
        }
        if (search.trim()) {
            const q = search.toLowerCase();
            t = t.filter(x => {
                const trip = x.tripId ? tripsById.get(x.tripId) : undefined;
                return (
                    x.customerName?.toLowerCase().includes(q) ||
                    x.id.toLowerCase().includes(q) ||
                    x.bookingId?.toLowerCase().includes(q) ||
                    x.from?.toLowerCase().includes(q) ||
                    x.to?.toLowerCase().includes(q) ||
                    x.seatNumber?.toLowerCase().includes(q) ||
                    x.tripId?.toLowerCase().includes(q) ||
                    trip?.busNumber?.toLowerCase().includes(q)
                );
            });
        }
        if (payFilter !== 'all') t = t.filter(x => (x.paymentStatus || 'pending') === payFilter);
        if (bookFilter !== 'all') t = t.filter(x => (x.bookingStatus || x.status || 'reserved') === bookFilter);
        return t;
    }, [allTickets, stationId, userRole, search, payFilter, bookFilter, tripsById]);

    const tripGroups = useMemo(() => {
        const grouped = new Map<string, BusTicket[]>();
        for (const ticket of tickets) {
            const key = ticket.tripId ? ticket.tripId : '__unassigned__';
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key)!.push(ticket);
        }
        const canSeeAllAmounts = userRole === 'agency_manager' || userRole === 'admin';
        return Array.from(grouped.entries()).map(([key, items]) => {
            const trip = key !== '__unassigned__' ? tripsById.get(key) : undefined;
            const head = items[0];
            const depDate = toJsDate(trip?.departureAt);
            const checkedInCount = items.filter(i => Boolean(i.checkedIn)).length;
            const paidItems = items.filter(i => i.paymentStatus === 'paid');
            const pendingCount = items.filter(i => (i.paymentStatus || 'pending') === 'pending' || i.paymentStatus === 'unpaid').length;
            const visiblePaidItems = canSeeAllAmounts
                ? paidItems
                : paidItems.filter(i => !user?.uid || i.agentId === user.uid);
            const paidTotal = visiblePaidItems.reduce((sum, i) => sum + Number(i.totalCharge ?? i.amount ?? i.price ?? 0), 0);
            const bookedSeatsTotal = trip ? ((trip.bookedSeats?.length ?? 0) + (trip.pendingSeats?.length ?? 0)) : items.length;
            return {
                key,
                tripId: key === '__unassigned__' ? null : key,
                trip,
                busNumber: trip?.busNumber || head.busNumber || '—',
                origin: trip?.origin || head.from || 'Origin',
                destination: trip?.destination || head.to || 'Destination',
                departureDate: depDate ? format(depDate, 'MMM d, yyyy') : '—',
                departureTime: depDate ? format(depDate, 'HH:mm') : '—',
                departureMs: depDate?.getTime() ?? 0,
                totalSeats: trip?.totalSeats ?? null,
                bookedSeatsTotal,
                tripStatus: trip?.status || 'scheduled',
                checkedInCount,
                paidCount: paidItems.length,
                pendingCount,
                paidTotal,
                canSeeAllAmounts,
                items: [...items].sort((a, b) => String(a.seatNumber || '').localeCompare(String(b.seatNumber || ''), undefined, { numeric: true })),
            };
        }).sort((a, b) => b.departureMs - a.departureMs);
    }, [tickets, tripsById, userRole, user?.uid]);

    const openEdit = (ticket: BusTicket) => {
        setEditId(ticket.id);
        setEditForm({
            customerName: ticket.customerName || '',
            phone: ticket.phone || '',
            seatNumber: ticket.seatNumber || '',
            paymentStatus: ticket.paymentStatus || 'pending',
            bookingStatus: ticket.bookingStatus || ticket.status || 'reserved',
        });
    };

    const handleSave = useCallback(async (ticket: BusTicket) => {
        if (!auth?.currentUser) return;
        setIsSaving(true);
        try {
            const idToken = await auth.currentUser.getIdToken();
            const res = await fetch('/api/station/update-ticket', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                body: JSON.stringify({
                    ticketId: ticket.id,
                    tripId: ticket.tripId,
                    customerName: editForm.customerName,
                    phone: editForm.phone,
                    seatNumber: editForm.seatNumber,
                    paymentStatus: editForm.paymentStatus,
                    bookingStatus: editForm.bookingStatus,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                toast({ variant: 'destructive', title: 'Update Failed', description: data.message || data.error });
                return;
            }
            toast({ title: 'Ticket Updated', description: `${data.changes?.length || 0} field(s) saved.` });
            setEditId(null);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        } finally {
            setIsSaving(false);
        }
    }, [auth, editForm, toast]);

    const loadAuditLogs = useCallback(async (ticketId: string) => {
        if (!firestore) return;
        setIsAuditLoading(true);
        setAuditTicketId(ticketId);
        try {
            const { getDocs, query: fsQuery, collection: fsCol, where: fsWhere, orderBy: fsOrderBy } = await import('firebase/firestore');
            const q = fsQuery(
                fsCol(firestore, 'ticketAuditLogs'),
                fsWhere('ticketId', '==', ticketId),
                fsOrderBy('timestamp', 'desc')
            );
            const snap = await getDocs(q);
            setAuditLogs(snap.docs.map(d => ({ ...(d.data() as Omit<AuditLog, 'id'>), id: d.id })));
        } catch {
            setAuditLogs([]);
        } finally {
            setIsAuditLoading(false);
        }
    }, [firestore]);

    if (isUserLoading || !isReady || isLoading || tripsLoading) return <LoadingSpinner />;

    const actionTypeBadge = (type: string) => {
        if (type === 'CREATE') return 'bg-emerald-500/10 text-emerald-600';
        if (type === 'DELETE') return 'bg-red-500/10 text-red-600';
        if (type === 'STATUS_CHANGE') return 'bg-blue-500/10 text-blue-600';
        return 'bg-amber-500/10 text-amber-600';
    };

    return (
        <div className="min-h-screen bg-background font-display text-foreground">
            <main className="flex flex-col pb-32 overflow-x-hidden">
                <header className="border-b border-border/50 px-4 sm:px-6 py-4 flex items-center gap-3">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden shrink-0" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div className="min-w-0">
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">
                            {stationName ? `${stationName} · ` : ''}Booking Registry
                        </p>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none truncate">Tickets by Trip</h1>
                    </div>
                    <div className="ml-auto flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className="text-[9px] font-black uppercase tracking-wider border-primary/20 text-primary">
                            {tripGroups.length} trip{tripGroups.length === 1 ? '' : 's'} · {tickets.length} ticket{tickets.length === 1 ? '' : 's'}
                        </Badge>
                    </div>
                </header>

                <div className="p-4 sm:p-6 space-y-5 max-w-5xl mx-auto w-full">
                    {/* Search */}
                    <div className="relative">
                        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            className="pl-10 h-12 rounded-2xl bg-secondary/30 border-border/50 font-bold text-sm"
                            placeholder="Search by name, seat, route…"
                            value={search} onChange={e => setSearch(e.target.value)}
                        />
                    </div>

                    {/* Filter row */}
                    <div className="flex gap-2 flex-wrap">
                        <div className="flex gap-1.5 items-center flex-wrap">
                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Payment:</span>
                            {(['all', ...PAYMENT_STATUSES] as string[]).map(f => (
                                <button key={f} onClick={() => setPayFilter(f)}
                                    className={cn("h-7 px-3 rounded-xl font-black text-[8px] uppercase tracking-widest transition-all",
                                        payFilter === f ? "bg-primary text-white shadow-lg shadow-primary/20" : "bg-secondary/50 text-muted-foreground hover:text-foreground"
                                    )}>
                                    {f}
                                </button>
                            ))}
                        </div>
                        <div className="flex gap-1.5 items-center flex-wrap">
                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Status:</span>
                            {(['all', ...BOOKING_STATUSES] as string[]).map(f => (
                                <button key={f} onClick={() => setBookFilter(f)}
                                    className={cn("h-7 px-3 rounded-xl font-black text-[8px] uppercase tracking-widest transition-all",
                                        bookFilter === f ? "bg-primary text-white shadow-lg shadow-primary/20" : "bg-secondary/50 text-muted-foreground hover:text-foreground"
                                    )}>
                                    {f}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Trip-grouped ticket list */}
                    {tripGroups.length === 0 ? (
                        <div className="py-24 text-center flex flex-col items-center gap-4 opacity-40 border-2 border-dashed border-border/50 rounded-[2rem]">
                            <Ticket size={48} />
                            <p className="font-black uppercase tracking-tighter">No bookings found</p>
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {tripGroups.map((group) => {
                                const isCollapsed = !!collapsedTrips[group.key];
                                return (
                                    <section key={group.key} className="rounded-[2rem] border border-border/60 bg-card shadow-sm overflow-hidden">
                                        {/* Trip group header */}
                                        <div className="border-b border-border/50 bg-primary/5 p-4 sm:p-5 space-y-3">
                                            <div className="flex flex-wrap items-start justify-between gap-3">
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-primary">
                                                            <Bus size={12} /> Bus {group.busNumber}
                                                        </span>
                                                        <Badge variant="outline" className="text-[9px] font-black uppercase">
                                                            {group.tripStatus}
                                                        </Badge>
                                                    </div>
                                                    <h2 className="mt-2 text-base sm:text-lg font-black uppercase tracking-tight truncate">
                                                        {group.origin} → {group.destination}
                                                    </h2>
                                                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-semibold text-muted-foreground">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Calendar size={12} className="text-primary" /> {group.departureDate} · {group.departureTime}
                                                        </span>
                                                        <span className="font-mono text-[10px]">
                                                            Trip ID: {group.tripId || 'Unassigned'}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                    {group.tripId && (
                                                        <>
                                                            <Button asChild size="sm" variant="outline" className="h-9 rounded-xl text-[10px] font-black uppercase tracking-wider">
                                                                <Link href={`/station/manifests?tripId=${encodeURIComponent(group.tripId)}`}>
                                                                    <FileText size={13} className="mr-1.5" /> Manifest
                                                                </Link>
                                                            </Button>
                                                            <Button asChild size="sm" className="h-9 rounded-xl text-[10px] font-black uppercase tracking-wider">
                                                                <Link href={`/station/trips/${encodeURIComponent(group.tripId)}`}>
                                                                    <ExternalLink size={13} className="mr-1.5" /> Open Trip
                                                                </Link>
                                                            </Button>
                                                        </>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-9 rounded-xl px-2.5 text-xs font-bold"
                                                        onClick={() => setCollapsedTrips(prev => ({ ...prev, [group.key]: !prev[group.key] }))}
                                                        aria-expanded={!isCollapsed}
                                                    >
                                                        {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                                                    </Button>
                                                </div>
                                            </div>

                                            {/* Trip group operational summary */}
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                                                <div className="rounded-xl bg-background/80 border border-border/50 px-3 py-2">
                                                    <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Booked Seats</p>
                                                    <p className="text-sm font-black tabular-nums">
                                                        {group.bookedSeatsTotal}{group.totalSeats ? ` / ${group.totalSeats}` : ''}
                                                    </p>
                                                </div>
                                                <div className="rounded-xl bg-background/80 border border-border/50 px-3 py-2">
                                                    <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Passengers</p>
                                                    <p className="text-sm font-black tabular-nums">{group.items.length}</p>
                                                </div>
                                                <div className="rounded-xl bg-background/80 border border-border/50 px-3 py-2">
                                                    <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Boarding</p>
                                                    <p className="text-sm font-black tabular-nums">
                                                        {group.checkedInCount} / {group.items.length} checked in
                                                    </p>
                                                </div>
                                                <div className="rounded-xl bg-background/80 border border-border/50 px-3 py-2">
                                                    <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                                                        {group.canSeeAllAmounts ? 'Paid Summary' : 'Paid / Pending'}
                                                    </p>
                                                    <p className="text-sm font-black tabular-nums text-primary truncate">
                                                        {group.paidTotal > 0 ? `${group.paidTotal.toLocaleString()} XAF` : `${group.paidCount} paid · ${group.pendingCount} pending`}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Passenger rows in this trip */}
                                        {!isCollapsed && (
                                            <div className="divide-y divide-border/50">
                                                {group.items.map((ticket) => {
                                                    const isEditing = editId === ticket.id;
                                                    const bStatus = ticket.bookingStatus || ticket.status || 'reserved';
                                                    const createdDate = toJsDate(ticket.createdAt);
                                                    const canSeeTicketAmount = group.canSeeAllAmounts || !user?.uid || ticket.agentId === user.uid;
                                                    return (
                                                        <div key={ticket.id} className="p-4 sm:p-5">
                                                            <div className="flex flex-wrap items-start gap-3 sm:gap-4 mb-3">
                                                                <div className={cn("size-10 rounded-xl flex items-center justify-center shrink-0",
                                                                    ticket.checkedIn ? "bg-emerald-500/10" :
                                                                    bStatus === 'cancelled' ? "bg-red-500/10" : "bg-blue-500/10"
                                                                )}>
                                                                    {ticket.checkedIn || bStatus === 'confirmed'
                                                                        ? <CheckCircle2 size={18} className="text-emerald-500" />
                                                                        : bStatus === 'cancelled'
                                                                            ? <XCircle size={18} className="text-red-500" />
                                                                            : <Ticket size={18} className="text-blue-500" />
                                                                    }
                                                                </div>
                                                                <div className="flex-1 min-w-0">
                                                                    <p className="font-black text-sm uppercase tracking-tight truncate">{ticket.customerName || 'Unknown passenger'}</p>
                                                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-semibold text-muted-foreground">
                                                                        <span className="font-mono">Ref: {ticket.bookingId || ticket.id.slice(0, 12)}</span>
                                                                        {ticket.phone && <span>Tel: {ticket.phone}</span>}
                                                                        <span>{ticket.from || group.origin} → {ticket.to || group.destination}</span>
                                                                        <span>Bus {group.busNumber}</span>
                                                                    </div>
                                                                </div>
                                                                <div className="text-right shrink-0 space-y-0.5">
                                                                    <p className="font-black text-sm text-primary tabular-nums">
                                                                        {canSeeTicketAmount ? `${Number(ticket.totalCharge ?? ticket.amount ?? ticket.price ?? 0).toLocaleString()} XAF` : 'Scoped'}
                                                                    </p>
                                                                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Seat {ticket.seatNumber || '—'}</p>
                                                                </div>
                                                            </div>

                                                            {/* Status badges */}
                                                            <div className="flex items-center gap-2 flex-wrap mb-3">
                                                                <Badge className={cn("font-black text-[9px] uppercase h-5 border", paymentBadge(ticket.paymentStatus))}>
                                                                    <DollarSign size={9} className="mr-1" />
                                                                    {labelPaymentStatus(ticket.paymentStatus)}
                                                                </Badge>
                                                                <Badge className={cn("font-black text-[9px] uppercase h-5 border", bookingBadge(bStatus))}>
                                                                    {labelBookingStatus(bStatus)}
                                                                </Badge>
                                                                <Badge variant="outline" className={cn("font-black text-[9px] uppercase h-5", ticket.checkedIn ? "border-emerald-500/40 text-emerald-600 bg-emerald-500/5" : "text-muted-foreground")}>
                                                                    {ticket.checkedIn ? 'Checked in' : 'Awaiting boarding'}
                                                                </Badge>
                                                                <div className="flex items-center gap-1 ml-auto">
                                                                    <Clock size={10} className="text-muted-foreground" />
                                                                    <p className="text-[10px] font-semibold text-muted-foreground">
                                                                        {createdDate ? format(createdDate, 'MMM d, HH:mm') : '—'}
                                                                    </p>
                                                                </div>
                                                            </div>

                                                            {/* Inline edit form */}
                                                            {isEditing && (
                                                                <div className="space-y-3 p-4 bg-secondary/30 rounded-2xl border border-border/50 mb-3">
                                                                    <p className="text-[9px] font-black text-primary uppercase tracking-widest">Edit Booking</p>
                                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                                        <div>
                                                                            <label className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1">
                                                                                <User size={8} /> Name
                                                                            </label>
                                                                            <Input
                                                                                className="h-9 rounded-xl bg-background border-border/50 text-sm font-bold"
                                                                                value={editForm.customerName}
                                                                                onChange={e => setEditForm(f => ({ ...f, customerName: e.target.value }))}
                                                                            />
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1">
                                                                                <Phone size={8} /> Phone
                                                                            </label>
                                                                            <Input
                                                                                className="h-9 rounded-xl bg-background border-border/50 text-sm font-bold"
                                                                                value={editForm.phone}
                                                                                onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))}
                                                                            />
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1">
                                                                                <Hash size={8} /> Seat
                                                                            </label>
                                                                            <Input
                                                                                className="h-9 rounded-xl bg-background border-border/50 text-sm font-bold"
                                                                                value={editForm.seatNumber}
                                                                                onChange={e => setEditForm(f => ({ ...f, seatNumber: e.target.value }))}
                                                                            />
                                                                        </div>
                                                                        <div>
                                                                            <label className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1">
                                                                                <DollarSign size={8} /> Payment
                                                                            </label>
                                                                            <Select value={editForm.paymentStatus} onValueChange={v => setEditForm(f => ({ ...f, paymentStatus: v }))}>
                                                                                <SelectTrigger className="h-9 rounded-xl bg-background border-border/50 text-sm font-bold">
                                                                                    <SelectValue />
                                                                                </SelectTrigger>
                                                                                <SelectContent>
                                                                                    {PAYMENT_STATUSES.map(s => <SelectItem key={s} value={s}>{labelPaymentStatus(s)}</SelectItem>)}
                                                                                </SelectContent>
                                                                            </Select>
                                                                        </div>
                                                                        <div className="sm:col-span-2">
                                                                            <label className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1">
                                                                                <CheckCircle2 size={8} /> Booking Status
                                                                            </label>
                                                                            <Select value={editForm.bookingStatus} onValueChange={v => setEditForm(f => ({ ...f, bookingStatus: v }))}>
                                                                                <SelectTrigger className="h-9 rounded-xl bg-background border-border/50 text-sm font-bold">
                                                                                    <SelectValue />
                                                                                </SelectTrigger>
                                                                                <SelectContent>
                                                                                    {BOOKING_STATUSES.map(s => <SelectItem key={s} value={s}>{labelBookingStatus(s)}</SelectItem>)}
                                                                                </SelectContent>
                                                                            </Select>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex gap-2 justify-end">
                                                                        <Button variant="ghost" size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase tracking-widest"
                                                                            onClick={() => setEditId(null)} disabled={isSaving}>
                                                                            <X size={12} className="mr-1" /> Cancel
                                                                        </Button>
                                                                        <Button size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase tracking-widest bg-primary"
                                                                            onClick={() => handleSave(ticket)} disabled={isSaving}>
                                                                            {isSaving ? <Loader2 size={12} className="mr-1 animate-spin" /> : <Save size={12} className="mr-1" />}
                                                                            Save
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* Action row (no ticket deletion) */}
                                                            <div className="flex items-center gap-2 pt-2.5 border-t border-border/30 flex-wrap">
                                                                {!isEditing && (
                                                                    <button
                                                                        onClick={() => openEdit(ticket)}
                                                                        className="flex items-center gap-1.5 h-8 px-3 rounded-xl bg-primary/10 text-primary font-black text-[9px] uppercase tracking-wider hover:bg-primary/20 transition-all"
                                                                    >
                                                                        <Edit3 size={11} /> Edit
                                                                    </button>
                                                                )}
                                                                <button
                                                                    onClick={() => auditTicketId === ticket.id ? setAuditTicketId(null) : loadAuditLogs(ticket.id)}
                                                                    className="flex items-center gap-1.5 h-8 px-3 rounded-xl bg-secondary/50 text-muted-foreground font-black text-[9px] uppercase tracking-wider hover:text-foreground transition-all"
                                                                >
                                                                    <History size={11} />
                                                                    {auditTicketId === ticket.id ? 'Hide' : 'History'}
                                                                    {auditTicketId === ticket.id ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                                                                </button>
                                                                <span className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-muted/60 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                                                                    <ShieldCheck size={11} /> Permanent record
                                                                </span>
                                                            </div>

                                                            {/* Audit trail panel */}
                                                            {auditTicketId === ticket.id && (
                                                                <div className="mt-3 rounded-2xl border border-border/40 bg-secondary/20 p-4">
                                                                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-2">
                                                                        <History size={11} /> Audit Timeline
                                                                    </p>
                                                                    {isAuditLoading ? (
                                                                        <div className="flex items-center gap-2 text-muted-foreground text-[9px] font-bold">
                                                                            <Loader2 size={12} className="animate-spin" /> Loading…
                                                                        </div>
                                                                    ) : auditLogs.length === 0 ? (
                                                                        <p className="text-[9px] font-bold text-muted-foreground/50">No audit history found.</p>
                                                                    ) : (
                                                                        <div className="space-y-2.5">
                                                                            {auditLogs.map((log, i) => (
                                                                                <div key={log.id} className="flex gap-3">
                                                                                    <div className="flex flex-col items-center">
                                                                                        <div className={cn("size-6 rounded-full flex items-center justify-center text-[7px] font-black border", actionTypeBadge(log.actionType))}>
                                                                                            {log.actionType[0]}
                                                                                        </div>
                                                                                        {i < auditLogs.length - 1 && <div className="w-px flex-1 bg-border/30 my-1" />}
                                                                                    </div>
                                                                                    <div className="flex-1 pb-2">
                                                                                        <div className="flex items-center gap-2 mb-1">
                                                                                            <Badge className={cn("font-black text-[7px] uppercase h-4", actionTypeBadge(log.actionType))}>
                                                                                                {log.actionType}
                                                                                            </Badge>
                                                                                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-wider">
                                                                by {log.performedByRole}
                                                                                            </span>
                                                                                            <span className="text-[8px] font-bold text-muted-foreground/60 ml-auto">
                                                                                                {log.timestamp?.toDate ? format(log.timestamp.toDate(), 'MMM d, HH:mm') : '—'}
                                                                                            </span>
                                                                                        </div>
                                                                                        {log.changes?.length > 0 && (
                                                                                            <div className="space-y-0.5">
                                                                {log.changes.map((c, j) => (
                                                                    <p key={j} className="text-[9px] font-semibold text-muted-foreground">
                                                                        <span className="text-foreground">{c.field}</span>: {String(c.from)} → {String(c.to)}
                                                                    </p>
                                                                ))}
                                                                                            </div>
                                                                                        )}
                                                                                    </div>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </section>
                                );
                            })}
                        </div>
                    )}
                </div>
            </main>

            
        </div>
    );
}
