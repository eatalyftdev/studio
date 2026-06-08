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
    LayoutDashboard, Activity, QrCode, Settings, Edit3, Save, X,
    ChevronDown, ChevronUp, History, AlertTriangle, Loader2, DollarSign,
    User, Phone, Hash, Trash2, BarChart3
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import StationNav from '@/components/station/station-nav';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type BusTicket = {
    id: string; customerName: string; from: string; to: string;
    seatNumber: string; amount?: number; price?: number;
    status: string; bookingStatus?: string; checkedIn?: boolean;
    checkedInAt?: any; createdAt?: any; paymentStatus?: string;
    tripId?: string; agentId?: string; deleted?: boolean; phone?: string;
};

type AuditLog = {
    id: string; actionType: string; performedBy: string; performedByRole: string;
    changes: { field: string; from: any; to: any }[];
    timestamp: any; customerName?: string;
};

const PAYMENT_STATUSES = ['paid', 'pending', 'unpaid'] as const;
const BOOKING_STATUSES = ['reserved', 'confirmed', 'cancelled'] as const;

const paymentBadge = (s?: string) => {
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30';
    if (s === 'unpaid') return 'bg-red-500/10 text-red-600 border-red-500/30';
    return 'bg-amber-500/10 text-amber-600 border-amber-500/30';
};

const bookingBadge = (s?: string) => {
    if (s === 'confirmed') return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30';
    if (s === 'cancelled') return 'bg-red-500/10 text-red-600 border-red-500/30';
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
    const [isReady, setIsReady] = useState(false);
    const [search, setSearch] = useState('');
    const [payFilter, setPayFilter] = useState<string>('all');
    const [bookFilter, setBookFilter] = useState<string>('all');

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

    // Delete confirm
    const [deleteId, setDeleteId] = useState<string | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) {
                const d = snap.data();
                setAgencyId(d.managedAgencyId);
                setStationId(d.stationId || null);
                setStationName(d.stationName || '');
            }
            setIsReady(true);
        });
    }, [user, firestore]);

    const ticketsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(
            collection(firestore, 'bus'),
            where('agencyId', '==', agencyId),
            orderBy('createdAt', 'desc')
        );
    }, [agencyId, firestore]);

    const { data: allTickets, isLoading } = useCollection<BusTicket>(ticketsQuery);

    const tickets = useMemo(() => {
        let t = allTickets?.filter(x => x.id !== '_init' && !x.deleted) ?? [];
        if (search.trim()) {
            const q = search.toLowerCase();
            t = t.filter(x =>
                x.customerName?.toLowerCase().includes(q) ||
                x.id.toLowerCase().includes(q) ||
                x.from?.toLowerCase().includes(q) ||
                x.to?.toLowerCase().includes(q) ||
                x.seatNumber?.toLowerCase().includes(q)
            );
        }
        if (payFilter !== 'all') t = t.filter(x => x.paymentStatus === payFilter);
        if (bookFilter !== 'all') t = t.filter(x => (x.bookingStatus || x.status) === bookFilter);
        return t;
    }, [allTickets, search, payFilter, bookFilter]);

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

    const handleDelete = useCallback(async (ticketId: string) => {
        if (!auth?.currentUser) return;
        setIsDeleting(true);
        try {
            const idToken = await auth.currentUser.getIdToken();
            const res = await fetch('/api/station/update-ticket', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                body: JSON.stringify({ ticketId, deleted: true }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                toast({ variant: 'destructive', title: 'Delete Failed', description: data.message || data.error });
                return;
            }
            toast({ title: 'Ticket Removed', description: 'The booking has been soft-deleted.' });
            setDeleteId(null);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        } finally {
            setIsDeleting(false);
        }
    }, [auth, toast]);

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

    if (isUserLoading || !isReady || isLoading) return <LoadingSpinner />;

    const actionTypeBadge = (type: string) => {
        if (type === 'CREATE') return 'bg-emerald-500/10 text-emerald-600';
        if (type === 'DELETE') return 'bg-red-500/10 text-red-600';
        if (type === 'STATUS_CHANGE') return 'bg-blue-500/10 text-blue-600';
        return 'bg-amber-500/10 text-amber-600';
    };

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
                        <span className="text-[9px] font-bold text-primary uppercase tracking-widest">{stationName}</span>
                    </div>
                </div>
                <nav className="flex-1 space-y-1">
                    {[
                        { icon: LayoutDashboard, label: 'Dashboard', href: '/station/dashboard' },
                        { icon: Activity, label: 'Missions', href: '/station/trips' },
                        { icon: QrCode, label: 'Scanner', href: '/station/scan' },
                        { icon: BookOpen, label: 'Bookings', href: '/station/bookings', active: true },
                        { icon: BarChart3, label: 'Analytics', href: '/station/analytics' },
                        { icon: Settings, label: 'Profile', href: '/station/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-11 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} /> {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col pb-32 overflow-x-hidden">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Booking Registry</p>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">My Bookings</h1>
                    </div>
                    <div className="ml-auto">
                        <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">
                            {tickets.length} tickets
                        </Badge>
                    </div>
                </header>

                <div className="p-6 space-y-5 max-w-4xl mx-auto w-full">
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

                    {/* Ticket list */}
                    {tickets.length === 0 ? (
                        <div className="py-32 text-center flex flex-col items-center gap-4 opacity-30 border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Ticket size={48} />
                            <p className="font-black uppercase tracking-tighter">No bookings found</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {tickets.map(ticket => {
                                const isEditing = editId === ticket.id;
                                const bStatus = ticket.bookingStatus || ticket.status;
                                return (
                                    <div key={ticket.id} className={cn(
                                        "bg-card border rounded-[2rem] overflow-hidden transition-all",
                                        bStatus === 'confirmed' ? "border-emerald-500/20" :
                                        bStatus === 'cancelled' ? "border-red-500/20" : "border-border/50"
                                    )}>
                                        {/* Ticket header */}
                                        <div className="p-5">
                                            <div className="flex items-start gap-4 mb-4">
                                                <div className={cn("size-12 rounded-2xl flex items-center justify-center shrink-0",
                                                    bStatus === 'confirmed' ? "bg-emerald-500/10" :
                                                    bStatus === 'cancelled' ? "bg-red-500/10" : "bg-blue-500/10"
                                                )}>
                                                    {bStatus === 'confirmed'
                                                        ? <CheckCircle2 size={20} className="text-emerald-500" />
                                                        : bStatus === 'cancelled'
                                                            ? <XCircle size={20} className="text-red-500" />
                                                            : <Ticket size={20} className="text-blue-500" />
                                                    }
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-black text-sm uppercase tracking-tighter">{ticket.customerName || 'Unknown'}</p>
                                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">
                                                        {ticket.from} → {ticket.to}
                                                    </p>
                                                    <p className="text-[8px] font-mono text-muted-foreground/40 mt-0.5">{ticket.id.slice(0, 18)}…</p>
                                                </div>
                                                <div className="text-right shrink-0 space-y-1">
                                                    <p className="font-black text-sm text-primary">{Number(ticket.amount || ticket.price || 0).toLocaleString()} XAF</p>
                                                    <p className="text-[8px] font-bold text-muted-foreground uppercase">Seat {ticket.seatNumber}</p>
                                                </div>
                                            </div>

                                            {/* Status badges */}
                                            <div className="flex items-center gap-2 flex-wrap mb-4">
                                                <Badge className={cn("font-black text-[7px] uppercase h-5 border", paymentBadge(ticket.paymentStatus))}>
                                                    <DollarSign size={8} className="mr-1" />
                                                    {ticket.paymentStatus || 'pending'}
                                                </Badge>
                                                <Badge className={cn("font-black text-[7px] uppercase h-5 border", bookingBadge(bStatus))}>
                                                    {bStatus || 'reserved'}
                                                </Badge>
                                                <div className="flex items-center gap-1 ml-auto">
                                                    <Clock size={9} className="text-muted-foreground" />
                                                    <p className="text-[8px] font-bold text-muted-foreground">
                                                        {ticket.createdAt?.toDate ? format(ticket.createdAt.toDate(), 'MMM d, HH:mm') : '—'}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Inline edit form */}
                                            {isEditing && (
                                                <div className="space-y-3 p-4 bg-secondary/30 rounded-2xl border border-border/50 mb-4">
                                                    <p className="text-[9px] font-black text-primary uppercase tracking-widest">Edit Booking</p>
                                                    <div className="grid grid-cols-2 gap-3">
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
                                                                    {PAYMENT_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                                                </SelectContent>
                                                            </Select>
                                                        </div>
                                                        <div className="col-span-2">
                                                            <label className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mb-1 flex items-center gap-1">
                                                                <CheckCircle2 size={8} /> Booking Status
                                                            </label>
                                                            <Select value={editForm.bookingStatus} onValueChange={v => setEditForm(f => ({ ...f, bookingStatus: v }))}>
                                                                <SelectTrigger className="h-9 rounded-xl bg-background border-border/50 text-sm font-bold">
                                                                    <SelectValue />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    {BOOKING_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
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

                                            {/* Action row */}
                                            <div className="flex items-center gap-2 pt-3 border-t border-border/30">
                                                {!isEditing && (
                                                    <button
                                                        onClick={() => openEdit(ticket)}
                                                        className="flex items-center gap-1.5 h-8 px-3 rounded-xl bg-primary/10 text-primary font-black text-[8px] uppercase tracking-widest hover:bg-primary/20 transition-all"
                                                    >
                                                        <Edit3 size={11} /> Edit
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => auditTicketId === ticket.id ? setAuditTicketId(null) : loadAuditLogs(ticket.id)}
                                                    className="flex items-center gap-1.5 h-8 px-3 rounded-xl bg-secondary/50 text-muted-foreground font-black text-[8px] uppercase tracking-widest hover:text-foreground transition-all"
                                                >
                                                    <History size={11} />
                                                    {auditTicketId === ticket.id ? 'Hide' : 'History'}
                                                    {auditTicketId === ticket.id ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                                                </button>
                                                <button
                                                    onClick={() => setDeleteId(ticket.id)}
                                                    className="ml-auto flex items-center gap-1.5 h-8 px-3 rounded-xl bg-red-500/10 text-red-500 font-black text-[8px] uppercase tracking-widest hover:bg-red-500/20 transition-all"
                                                >
                                                    <Trash2 size={11} /> Delete
                                                </button>
                                            </div>
                                        </div>

                                        {/* Audit trail panel */}
                                        {auditTicketId === ticket.id && (
                                            <div className="border-t border-border/30 bg-secondary/20 p-5">
                                                <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                                                    <History size={11} /> Audit Timeline
                                                </p>
                                                {isAuditLoading ? (
                                                    <div className="flex items-center gap-2 text-muted-foreground text-[9px] font-bold">
                                                        <Loader2 size={12} className="animate-spin" /> Loading…
                                                    </div>
                                                ) : auditLogs.length === 0 ? (
                                                    <p className="text-[9px] font-bold text-muted-foreground/50">No audit history found.</p>
                                                ) : (
                                                    <div className="space-y-3">
                                                        {auditLogs.map((log, i) => (
                                                            <div key={log.id} className="flex gap-3">
                                                                <div className="flex flex-col items-center">
                                                                    <div className={cn("size-6 rounded-full flex items-center justify-center text-[7px] font-black border", actionTypeBadge(log.actionType))}>
                                                                        {log.actionType[0]}
                                                                    </div>
                                                                    {i < auditLogs.length - 1 && <div className="w-px flex-1 bg-border/30 my-1" />}
                                                                </div>
                                                                <div className="flex-1 pb-3">
                                                                    <div className="flex items-center gap-2 mb-1">
                                                                        <Badge className={cn("font-black text-[7px] uppercase h-4", actionTypeBadge(log.actionType))}>
                                                                            {log.actionType}
                                                                        </Badge>
                                                                        <span className="text-[7px] font-bold text-muted-foreground uppercase tracking-widest">
                                                                            by {log.performedByRole}
                                                                        </span>
                                                                        <span className="text-[7px] font-bold text-muted-foreground/50 ml-auto">
                                                                            {log.timestamp?.toDate ? format(log.timestamp.toDate(), 'MMM d, HH:mm') : '—'}
                                                                        </span>
                                                                    </div>
                                                                    {log.changes?.length > 0 && (
                                                                        <div className="space-y-1">
                                                                            {log.changes.map((c, j) => (
                                                                                <p key={j} className="text-[8px] font-bold text-muted-foreground">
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
                </div>
            </main>

            {/* Delete confirmation dialog */}
            <Dialog open={!!deleteId} onOpenChange={open => !open && setDeleteId(null)}>
                <DialogContent className="rounded-[2rem] border-border/50 max-w-sm">
                    <DialogHeader>
                        <div className="flex items-center gap-3 mb-2">
                            <div className="size-12 rounded-2xl bg-red-500/10 flex items-center justify-center">
                                <AlertTriangle size={20} className="text-red-500" />
                            </div>
                            <div>
                                <DialogTitle className="font-black uppercase tracking-tighter">Delete Ticket?</DialogTitle>
                                <DialogDescription className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
                                    This action is soft — data is preserved in audit logs.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <div className="flex gap-2 justify-end">
                        <Button variant="ghost" className="rounded-xl font-black text-[9px] uppercase" onClick={() => setDeleteId(null)}>
                            Cancel
                        </Button>
                        <Button variant="destructive" className="rounded-xl font-black text-[9px] uppercase"
                            disabled={isDeleting} onClick={() => deleteId && handleDelete(deleteId)}>
                            {isDeleting ? <Loader2 size={12} className="mr-1 animate-spin" /> : <Trash2 size={12} className="mr-1" />}
                            Delete
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            <StationNav />
        </div>
    );
}
