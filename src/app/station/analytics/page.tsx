'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, getDoc, collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
    ArrowLeft, BarChart3, Ticket, Wallet, TrendingUp, Users, Search,
    LayoutDashboard, Activity, QrCode, BookOpen, Settings, LogOut,
    ChevronDown, ChevronUp, Hash, Phone, User as UserIcon, Copy, Check,
    MapPin, Bus, CalendarClock, Receipt, ShieldCheck, Banknote,
    Download, Mail, Loader2 as Spin
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import StationNav from '@/components/station/station-nav';
import { useToast } from '@/hooks/use-toast';
import { performLogout } from '@/lib/logout';

type BusTicket = {
    id: string;
    customerName?: string;
    userId?: string;
    bookedBy?: string;
    agentId?: string;
    from?: string;
    to?: string;
    seatNumber?: string;
    amount?: number;
    price?: number;
    totalCharge?: number;
    status?: string;
    bookingStatus?: string;
    paymentStatus?: string;
    paymentMethod?: string;
    phone?: string;
    customerPhone?: string;
    tripId?: string;
    departureAt?: any;
    busNumber?: string;
    busClass?: string;
    createdAt?: any;
    deleted?: boolean;
    agencyEarning?: number;
    subAgentEarning?: number;
};

type UserProfile = {
    name: string;
    stationName?: string;
    stationId?: string;
    managedAgencyId?: string;
    agencyId?: string;
};

type Trip = {
    id: string;
    origin?: string;
    destination?: string;
    departureAt?: any;
    price?: number;
    busNumber?: string;
    busClass?: string;
    agencyId?: string;
    bookedSeats?: string[];
    pendingSeats?: string[];
    status?: string;
};

const ticketAmount = (t: BusTicket) =>
    Number(t.amount ?? t.totalCharge ?? t.price ?? 0);

const paymentBadge = (s?: string) => {
    if (s === 'paid') return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30';
    if (s === 'unpaid') return 'bg-red-500/10 text-red-600 border-red-500/30';
    return 'bg-amber-500/10 text-amber-600 border-amber-500/30';
};

export default function StationAnalyticsPage() {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isReady, setIsReady] = useState(false);
    const [search, setSearch] = useState('');
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const [copiedId,   setCopiedId]   = useState<string | null>(null);
    const [emailingId, setEmailingId] = useState<string | null>(null);

    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) setProfile(snap.data() as UserProfile);
            setIsReady(true);
        });
    }, [user, firestore]);

    // Tickets THIS sub-agent personally booked (agentId is set by /api/station/book-seat)
    const ticketsQuery = useMemoFirebase(() => {
        if (!user?.uid || !firestore) return null;
        return query(
            collection(firestore, 'bus'),
            where('agentId', '==', user.uid),
            orderBy('createdAt', 'desc')
        );
    }, [user?.uid, firestore]);

    const { data: rawTickets, isLoading } = useCollection<BusTicket>(ticketsQuery);

    const tickets = useMemo(
        () => (rawTickets ?? []).filter(t => t.id !== '_init' && !t.deleted),
        [rawTickets]
    );

    // Trips published by THIS agency — used to enrich per-trip groupings
    // (bus tickets only store from/to/amount, not departureAt / busNumber / busClass)
    const agencyKey = profile?.managedAgencyId || profile?.agencyId || null;
    const tripsQuery = useMemoFirebase(() => {
        if (!firestore || !agencyKey) return null;
        return query(
            collection(firestore, 'trips'),
            where('agencyId', '==', agencyKey),
            orderBy('departureAt', 'desc')
        );
    }, [firestore, agencyKey]);

    const { data: rawTrips, isLoading: tripsLoading } = useCollection<Trip>(tripsQuery);

    const tripsMap = useMemo(() => {
        const map = new Map<string, Trip>();
        (rawTrips ?? []).forEach(t => {
            if (t.id && t.id !== '_init') map.set(t.id, t);
        });
        return map;
    }, [rawTrips]);

    // Aggregate stats across every ticket this agent ever sold
    const stats = useMemo(() => {
        const total = tickets.length;
        const paid = tickets.filter(t => t.paymentStatus === 'paid').length;
        const unpaid = tickets.filter(t => t.paymentStatus === 'unpaid').length;
        const pending = total - paid - unpaid;
        const grossRevenue = tickets.reduce((sum, t) => sum + ticketAmount(t), 0);
        const settledRevenue = tickets
            .filter(t => t.paymentStatus === 'paid')
            .reduce((sum, t) => sum + ticketAmount(t), 0);
        const tripIds = new Set(tickets.map(t => t.tripId).filter(Boolean) as string[]);
        const uniqueCustomers = new Set(
            tickets
                .map(t => t.userId || t.bookedBy)
                .filter((u): u is string => !!u && u !== user?.uid)
        );
        const agencyTripCount = (rawTrips ?? []).filter(t => t.id && t.id !== '_init').length;
        return {
            total,
            paid,
            unpaid,
            pending,
            grossRevenue,
            settledRevenue,
            tripCount: tripIds.size,
            agencyTripCount,
            uniqueCustomers: uniqueCustomers.size,
        };
    }, [tickets, user?.uid, rawTrips]);

    // Group tickets by trip — enrich with trip doc so per-trip cards
    // show full route, departure, bus number and class
    const tripGroups = useMemo(() => {
        const map = new Map<string, BusTicket[]>();
        for (const t of tickets) {
            const tid = t.tripId || `_unknown_${t.id}`;
            if (!map.has(tid)) map.set(tid, []);
            map.get(tid)!.push(t);
        }
        const groups = Array.from(map.entries()).map(([tripId, list]) => {
            const head = list[0];
            const trip = tripsMap.get(tripId);
            const total = list.reduce((sum, t) => sum + ticketAmount(t), 0);
            const paidTotal = list
                .filter(t => t.paymentStatus === 'paid')
                .reduce((sum, t) => sum + ticketAmount(t), 0);
            const paidCount = list.filter(t => t.paymentStatus === 'paid').length;
            const tripBookedSeats = trip?.bookedSeats?.length ?? 0;
            const tripPendingSeats = trip?.pendingSeats?.length ?? 0;
            return {
                tripId,
                from: trip?.origin || head.from || '—',
                to: trip?.destination || head.to || '—',
                departureAt: trip?.departureAt || head.departureAt,
                busNumber: trip?.busNumber || head.busNumber,
                busClass: trip?.busClass || head.busClass,
                tripPrice: Number(trip?.price ?? 0),
                tripStatus: trip?.status,
                tripBookedSeats,
                tripPendingSeats,
                tripExists: !!trip,
                tickets: list,
                count: list.length,
                total,
                paidTotal,
                paidCount,
                latest: head.createdAt,
            };
        });
        // Newest activity first
        groups.sort((a, b) => {
            const at = a.latest?.toMillis?.() ?? 0;
            const bt = b.latest?.toMillis?.() ?? 0;
            return bt - at;
        });
        // Apply search (route or trip id)
        if (search.trim()) {
            const q = search.toLowerCase();
            return groups.filter(g =>
                g.from.toLowerCase().includes(q) ||
                g.to.toLowerCase().includes(q) ||
                g.tripId.toLowerCase().includes(q) ||
                g.busNumber?.toLowerCase().includes(q)
            );
        }
        return groups;
    }, [tickets, tripsMap, search]);

    const toggleExpand = (tripId: string) => {
        setExpanded(prev => {
            const next = new Set(prev);
            if (next.has(tripId)) next.delete(tripId);
            else next.add(tripId);
            return next;
        });
    };

    const copyUid = async (uid: string) => {
        try {
            await navigator.clipboard.writeText(uid);
            setCopiedId(uid);
            setTimeout(() => setCopiedId(null), 1500);
            toast({ title: 'UID copied', description: uid });
        } catch {
            toast({ title: 'Copy failed', variant: 'destructive' });
        }
    };

    const downloadCSV = (g: typeof tripGroups[number]) => {
        const agencyName  = profile?.stationName || 'Agency';
        const subAgent    = profile?.name || 'Sub-Agent';
        const depLabel    = g.departureAt?.toDate
            ? format(g.departureAt.toDate(), 'MMM d yyyy HH:mm')
            : 'Unknown';
        const header = [
            `Agency: ${agencyName}`,
            `Sub-Agent: ${subAgent}`,
            `Trip: ${g.from} → ${g.to}  |  ${depLabel}  |  Bus: ${g.busNumber || '—'}`,
            `Trip Reference: ${g.tripId}`,
            '',
            'No,Passenger Name,Phone,Seat,Ticket Price (XAF),Destination,Payment Status',
        ];
        const rows = g.tickets.map((t, i) => [
            String(i + 1),
            `"${(t.customerName || 'Anonymous').replace(/"/g, '""')}"`,
            t.phone || t.customerPhone || '',
            t.seatNumber || '',
            ticketAmount(t).toString(),
            `"${g.to.replace(/"/g, '""')}"`,
            t.paymentStatus || 'pending',
        ].join(','));
        const csv  = [...header, ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        a.href     = url;
        a.download = `manifest_${g.from.replace(/\s+/g, '_')}_${g.to.replace(/\s+/g, '_')}_${g.tripId.slice(0, 8)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const emailManifest = async (tripId: string) => {
        if (emailingId) return;
        setEmailingId(tripId);
        try {
            const res = await fetch('/api/bus/manifest', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tripId }),
            });
            const data = await res.json();
            if (res.ok) {
                toast({
                    title: 'Manifest emailed',
                    description: `Sent to ${data.managerEmail} (${data.passengerCount} passengers)`,
                });
            } else {
                toast({ variant: 'destructive', title: 'Email failed', description: data.error || data.message });
            }
        } catch {
            toast({ variant: 'destructive', title: 'Network error' });
        } finally {
            setEmailingId(null);
        }
    };

    const handleLogout = async () => {
        await performLogout(auth);
    };

    if (isUserLoading || !isReady || isLoading) return <LoadingSpinner />;
    if (!user) {
        router.replace('/login');
        return null;
    }

    const initials = (profile?.name || 'A').split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();

    return (
        <div className="min-h-screen bg-background flex">
            {/* Desktop sidebar */}
            <aside className="hidden lg:flex flex-col w-64 border-r border-border/50 bg-card p-6 sticky top-0 h-screen">
                <div className="flex items-center gap-3 mb-8">
                    <div className="size-12 rounded-2xl bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/20">
                        <Bus size={20} />
                    </div>
                    <div>
                        <span className="text-sm font-black tracking-tighter uppercase block">Station Portal</span>
                        <span className="text-[9px] font-bold text-primary uppercase tracking-widest">{profile?.stationName || 'My Station'}</span>
                    </div>
                </div>
                <nav className="flex-1 space-y-1">
                    {[
                        { icon: LayoutDashboard, label: 'Dashboard', href: '/station/dashboard' },
                        { icon: Activity, label: 'Missions', href: '/station/trips' },
                        { icon: QrCode, label: 'Scanner', href: '/station/scan' },
                        { icon: BookOpen, label: 'Bookings', href: '/station/bookings' },
                        { icon: BarChart3, label: 'Analytics', href: '/station/analytics', active: true },
                        { icon: Settings, label: 'Profile', href: '/station/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-11 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
                <Button variant="ghost" onClick={handleLogout} className="justify-start gap-3 text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-destructive mt-4 rounded-xl">
                    <LogOut size={16} /> Sign Out
                </Button>
            </aside>

            <main className="flex-1 flex flex-col pb-32 overflow-x-hidden">
                {/* Header */}
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" onClick={() => router.push('/station/dashboard')} className="lg:hidden rounded-xl">
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">My Performance</p>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Analytics</h1>
                        </div>
                    </div>
                    <div className="size-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                        <span className="text-primary font-black text-sm">{initials}</span>
                    </div>
                </header>

                <div className="px-6 py-6 space-y-6 max-w-6xl w-full">
                    {/* Settlement notice */}
                    <div className="rounded-[2rem] bg-secondary/40 border border-border/50 p-5 flex items-start gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                            <ShieldCheck size={20} className="text-primary" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-black uppercase tracking-tighter">Settlement Routing</p>
                            <p className="text-[11px] font-medium text-muted-foreground leading-relaxed mt-1">
                                Every ticket you sell is settled directly to the agency manager's wallet. This page is your personal record — track tickets you booked, total revenue you generated, and the customers behind every UID.
                            </p>
                        </div>
                    </div>

                    {/* Aggregate stats */}
                    <section>
                        <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4">Lifetime Performance</h2>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            {[
                                { label: 'Tickets Sold', value: stats.total, icon: Ticket, color: 'text-blue-500', bg: 'bg-blue-500/10' },
                                { label: stats.agencyTripCount > 0 ? `Trips Served / ${stats.agencyTripCount}` : 'Trips Served', value: stats.tripCount, icon: Activity, color: 'text-purple-500', bg: 'bg-purple-500/10' },
                                { label: 'Gross Revenue (XAF)', value: stats.grossRevenue.toLocaleString(), icon: TrendingUp, color: 'text-primary', bg: 'bg-primary/10' },
                                { label: 'Settled (Paid) XAF', value: stats.settledRevenue.toLocaleString(), icon: Wallet, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                            ].map(s => (
                                <div key={s.label} className="bg-card border border-border/50 rounded-[1.5rem] p-4 shadow-sm">
                                    <div className={cn("size-10 rounded-2xl flex items-center justify-center mb-3", s.bg)}>
                                        <s.icon size={20} className={s.color} />
                                    </div>
                                    <p className="text-xl font-black truncate">{s.value}</p>
                                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5 leading-tight">{s.label}</p>
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-3 gap-3 mt-3">
                            {[
                                { label: 'Paid', value: stats.paid, color: 'text-emerald-600', bg: 'bg-emerald-500/5 border-emerald-500/20' },
                                { label: 'Pending', value: stats.pending, color: 'text-amber-600', bg: 'bg-amber-500/5 border-amber-500/20' },
                                { label: 'Unpaid', value: stats.unpaid, color: 'text-red-600', bg: 'bg-red-500/5 border-red-500/20' },
                            ].map(p => (
                                <div key={p.label} className={cn("rounded-2xl border p-4", p.bg)}>
                                    <p className={cn("text-2xl font-black", p.color)}>{p.value}</p>
                                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-1">{p.label}</p>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Per-trip records */}
                    <section>
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Per-Trip Records</h2>
                            <Badge variant="outline" className="border-primary/20 text-primary text-[8px] font-black uppercase tracking-widest">
                                {tripGroups.length} {tripGroups.length === 1 ? 'Trip' : 'Trips'}
                            </Badge>
                        </div>

                        <div className="relative mb-4">
                            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                placeholder="Search by route, trip ID, or bus number…"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="pl-11 h-12 rounded-2xl border-border/50 bg-card text-sm"
                            />
                        </div>

                        {tripGroups.length === 0 ? (
                            <div className="rounded-[2rem] bg-card border border-border/50 p-12 text-center">
                                <div className="size-16 rounded-3xl bg-secondary mx-auto flex items-center justify-center mb-4">
                                    <Receipt size={28} className="text-muted-foreground" />
                                </div>
                                <p className="font-black uppercase tracking-tighter text-sm">No tickets yet</p>
                                <p className="text-[11px] font-medium text-muted-foreground mt-2 max-w-xs mx-auto">
                                    Tickets you book through the station scanner or bookings page will appear here, grouped by trip.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {tripGroups.map(g => {
                                    const isOpen = expanded.has(g.tripId);
                                    return (
                                        <div key={g.tripId} className="bg-card border border-border/50 rounded-[1.5rem] overflow-hidden">
                                            <button
                                                onClick={() => toggleExpand(g.tripId)}
                                                className="w-full p-5 flex items-center gap-4 hover:bg-secondary/30 transition-colors text-left"
                                            >
                                                <div className="size-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                    <MapPin size={20} className="text-primary" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-black text-sm uppercase tracking-tighter truncate">
                                                        {g.from} → {g.to}
                                                    </p>
                                                    <div className="flex flex-wrap items-center gap-3 mt-1">
                                                        {g.departureAt?.toDate && (
                                                            <span className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                                                <CalendarClock size={10} />
                                                                {format(g.departureAt.toDate(), 'MMM d, HH:mm')}
                                                            </span>
                                                        )}
                                                        {g.busNumber && (
                                                            <span className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                                                <Bus size={10} />
                                                                {g.busNumber}
                                                            </span>
                                                        )}
                                                        {g.busClass && (
                                                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest h-4 px-1.5 border-border/50">
                                                                {g.busClass}
                                                            </Badge>
                                                        )}
                                                        {!g.tripExists && !tripsLoading && (
                                                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest h-4 px-1.5 border-amber-500/30 text-amber-600">
                                                                Trip Removed
                                                            </Badge>
                                                        )}
                                                        {g.tripExists && (g.tripBookedSeats + g.tripPendingSeats) > 0 && (
                                                            <span className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                                                <Users size={10} />
                                                                {g.tripBookedSeats + g.tripPendingSeats} seats filled
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className="font-black text-base tracking-tighter">XAF {g.total.toLocaleString()}</p>
                                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        {g.count} {g.count === 1 ? 'ticket' : 'tickets'}
                                                    </p>
                                                </div>
                                                {isOpen ? <ChevronUp size={18} className="text-muted-foreground shrink-0" /> : <ChevronDown size={18} className="text-muted-foreground shrink-0" />}
                                            </button>

                                            {isOpen && (
                                                <div className="border-t border-border/50">
                                                    {/* Action bar — Download CSV + Email Manifest */}
                                                    <div className="flex items-center gap-2 px-5 pt-4 pb-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => downloadCSV(g)}
                                                            className="flex items-center gap-2 h-9 px-4 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground text-[11px] font-black uppercase tracking-widest transition-colors"
                                                        >
                                                            <Download size={13} />
                                                            Download CSV
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => emailManifest(g.tripId)}
                                                            disabled={!!emailingId}
                                                            className="flex items-center gap-2 h-9 px-4 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-[11px] font-black uppercase tracking-widest transition-colors disabled:opacity-50"
                                                        >
                                                            {emailingId === g.tripId
                                                                ? <><Spin size={12} className="animate-spin" /> Sending…</>
                                                                : <><Mail size={13} /> Email Manager</>
                                                            }
                                                        </button>
                                                    </div>

                                                    {/* Trip-level summary */}
                                                    <div className="grid grid-cols-3 gap-3 p-5 bg-secondary/20">
                                                        <div>
                                                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Tickets</p>
                                                            <p className="text-lg font-black mt-1">{g.count}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Settled</p>
                                                            <p className="text-lg font-black mt-1 text-emerald-600">XAF {g.paidTotal.toLocaleString()}</p>
                                                            <p className="text-[9px] font-bold text-muted-foreground mt-0.5">{g.paidCount} paid</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Trip Total</p>
                                                            <p className="text-lg font-black mt-1 text-primary">XAF {g.total.toLocaleString()}</p>
                                                        </div>
                                                    </div>

                                                    {/* Passengers / UIDs */}
                                                    <div className="p-5 space-y-2">
                                                        <div className="flex items-center gap-2 mb-3">
                                                            <Users size={12} className="text-muted-foreground" />
                                                            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">
                                                                Passengers ({g.tickets.length})
                                                            </p>
                                                        </div>
                                                        {g.tickets.map(t => {
                                                            const customerUid = t.userId || t.bookedBy || '';
                                                            const isWalkIn = !customerUid || customerUid === user?.uid;
                                                            return (
                                                                <div key={t.id} className="rounded-xl border border-border/40 bg-secondary/10 p-3 hover:bg-secondary/30 transition-colors">
                                                                    <div className="flex items-start justify-between gap-3">
                                                                        <div className="flex items-start gap-3 min-w-0 flex-1">
                                                                            <div className="size-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                                                <UserIcon size={14} className="text-primary" />
                                                                            </div>
                                                                            <div className="min-w-0 flex-1">
                                                                                <p className="font-bold text-sm truncate">{t.customerName || 'Anonymous'}</p>
                                                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                                                                                    {t.seatNumber && (
                                                                                        <span className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                                                                            <Hash size={10} /> Seat {t.seatNumber}
                                                                                        </span>
                                                                                    )}
                                                                                    {(t.phone || t.customerPhone) && (
                                                                                        <span className="flex items-center gap-1 text-[10px] font-bold text-muted-foreground">
                                                                                            <Phone size={10} /> {t.phone || t.customerPhone}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                {/* UID row */}
                                                                                <div className="mt-2 flex items-center gap-2">
                                                                                    {isWalkIn ? (
                                                                                        <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest h-5 px-2 bg-amber-500/5 text-amber-700 border-amber-500/20">
                                                                                            Walk-in (no UID)
                                                                                        </Badge>
                                                                                    ) : (
                                                                                        <button
                                                                                            onClick={() => copyUid(customerUid)}
                                                                                            className="flex items-center gap-2 text-[10px] font-mono font-bold bg-secondary/60 hover:bg-secondary px-2.5 py-1 rounded-lg transition-colors group"
                                                                                            title="Copy customer UID"
                                                                                        >
                                                                                            <span className="text-muted-foreground">UID</span>
                                                                                            <span className="text-foreground truncate max-w-[140px]">{customerUid.slice(0, 12)}…</span>
                                                                                            {copiedId === customerUid
                                                                                                ? <Check size={11} className="text-emerald-500" />
                                                                                                : <Copy size={11} className="text-muted-foreground group-hover:text-primary" />
                                                                                            }
                                                                                        </button>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                        <div className="text-right shrink-0">
                                                                            <p className="font-black text-sm tracking-tighter">XAF {ticketAmount(t).toLocaleString()}</p>
                                                                            <Badge variant="outline" className={cn("mt-1 text-[8px] font-black uppercase tracking-widest h-4 px-1.5", paymentBadge(t.paymentStatus))}>
                                                                                {t.paymentStatus || 'pending'}
                                                                            </Badge>
                                                                            {t.paymentMethod && (
                                                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 flex items-center justify-end gap-1">
                                                                                    <Banknote size={9} /> {t.paymentMethod}
                                                                                </p>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </div>
            </main>

            <StationNav />
        </div>
    );
}
