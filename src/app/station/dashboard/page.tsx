'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, getDoc, collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCurrency } from '@/lib/currency';
import {
    Bus, QrCode, Activity, MapPin, Users, Ticket,
    ChevronRight, ShieldCheck, Clock, CheckCircle2,
    PlayCircle, Navigation, AlertTriangle, XCircle, BarChart3,
    CalendarCheck, Ban
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';


type UserProfile = {
    name: string;
    email: string;
    stationName: string;
    stationId?: string;
    managedAgencyId: string;
    photoURL?: string;
    avatarUrl?: string;
    role?: string;
    canViewRevenue?: boolean;
};

type AgencyProfile = { name: string; isVerified?: boolean };
type BusTrip = {
    id: string; origin: string; destination: string;
    price: number; occupancy: number; totalSeats: number;
    status: string; departureAt: any; busNumber?: string;
    stationId?: string; stationName?: string;
    bookedSeats?: string[]; pendingSeats?: string[];
};
type BusTicket = {
    id: string; status: string; bookingStatus?: string; paymentStatus?: string;
    checkedIn?: boolean; amount?: number; price?: number; totalCharge?: number;
    customerName?: string; seatNumber?: string; from?: string; to?: string;
    createdAt?: any; agentId?: string; stationId?: string;
};

type TripStatus = 'boarding' | 'in_progress' | 'completed' | 'delayed' | 'cancelled';

const STATUS_ACTIONS: { status: TripStatus; label: string; desc: string; icon: React.ElementType; color: string; bg: string; border: string; onlyFor?: string[] }[] = [
    { status: 'boarding',    label: 'Start Boarding', desc: 'Open gate for passengers',      icon: PlayCircle,     color: 'text-emerald-600', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', onlyFor: ['scheduled'] },
    { status: 'in_progress', label: 'Start Trip',     desc: 'Mark trip as departed',         icon: Navigation,     color: 'text-blue-600',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    onlyFor: ['boarding'] },
    { status: 'completed',   label: 'Complete Trip',  desc: 'Mark trip as arrived',          icon: CheckCircle2,   color: 'text-teal-600',    bg: 'bg-teal-500/10',    border: 'border-teal-500/30',    onlyFor: ['in_progress'] },
    { status: 'delayed',     label: 'Delay Trip',     desc: 'Notify passengers of delay',    icon: AlertTriangle,  color: 'text-amber-600',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30',   onlyFor: ['scheduled', 'boarding'] },
    { status: 'cancelled',   label: 'Cancel Trip',    desc: 'Cancel and notify all',         icon: XCircle,        color: 'text-red-600',     bg: 'bg-red-500/10',      border: 'border-red-500/30'      },
];

export default function StationDashboardPage() {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();

    const { formatXaf } = useCurrency();
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [agency, setAgency] = useState<AgencyProfile | null>(null);
    const [agencyId, setAgencyId] = useState<string | null>(null);
    const [isProfileLoading, setIsProfileLoading] = useState(true);
    const [actionTripId, setActionTripId] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState<TripStatus | null>(null);

    useEffect(() => {
        if (!user || !firestore) return;
        (async () => {
            const subAgentSnap = await getDoc(doc(firestore, 'sub_agents', user.uid));
            const userSnap = await getDoc(doc(firestore, 'users', user.uid));
            const snap = subAgentSnap.exists() ? subAgentSnap : userSnap;
            if (snap.exists()) {
                const d = snap.data() as UserProfile;
                setProfile({
                    ...d,
                    name: d.name ?? user.displayName ?? 'Station Agent',
                    photoURL: d.photoURL ?? d.avatarUrl ?? user.photoURL ?? undefined,
                });
                setAgencyId(d.managedAgencyId);
                if (d.managedAgencyId) {
                    const agSnap = await getDoc(doc(firestore, 'agencies', d.managedAgencyId));
                    if (agSnap.exists()) setAgency(agSnap.data() as AgencyProfile);
                }
            }
            setIsProfileLoading(false);
        })();
    }, [user, firestore]);

    const tripsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(collection(firestore, 'trips'), where('agencyId', '==', agencyId), orderBy('departureAt', 'desc'), limit(20));
    }, [agencyId, firestore]);

    const ticketsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(collection(firestore, 'bus'), where('agencyId', '==', agencyId), orderBy('createdAt', 'desc'), limit(150));
    }, [agencyId, firestore]);

    const { data: trips, isLoading: isTripsLoading } = useCollection<BusTrip>(tripsQuery);
    const { data: tickets } = useCollection<BusTicket>(ticketsQuery);

    const stats = useMemo(() => {
        const validTickets = (tickets ?? []).filter((t) => {
            if (t.id === '_init') return false;
            if (profile?.stationId && t.stationId && t.stationId !== profile.stationId) return false;
            return true;
        });
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const todayMs = startOfToday.getTime();
        const bookedToday = validTickets.filter((t) => {
            const d = t.createdAt?.toDate?.() ?? (t.createdAt ? new Date(t.createdAt) : null);
            return d && !Number.isNaN(d.getTime()) && d.getTime() >= todayMs;
        }).length;
        const cancelledOrRefunded = validTickets.filter((t) => {
            const b = String(t.bookingStatus || t.status || '').toLowerCase();
            const p = String(t.paymentStatus || '').toLowerCase();
            return b === 'cancelled' || b === 'refunded' || p === 'refunded';
        }).length;
        const checkedIn = validTickets.filter((t) => Boolean(t.checkedIn)).length;
        const awaitingBoarding = validTickets.filter((t) => {
            const b = String(t.bookingStatus || t.status || '').toLowerCase();
            return !t.checkedIn && b !== 'cancelled' && b !== 'refunded';
        }).length;
        const canSeeAgencyRevenue = profile?.role === 'agency_manager' || profile?.role === 'admin' || profile?.canViewRevenue === true;
        const revenueTickets = canSeeAgencyRevenue
            ? validTickets
            : validTickets.filter((t) => t.agentId === user?.uid);
        const revenue = revenueTickets
            .filter((t) => {
                const b = String(t.bookingStatus || t.status || '').toLowerCase();
                return b !== 'cancelled' && b !== 'refunded' && t.paymentStatus === 'paid';
            })
            .reduce((s, t) => s + Number(t.totalCharge ?? t.amount ?? t.price ?? 0), 0);
        return {
            total: validTickets.length,
            bookedToday,
            checkedIn,
            awaitingBoarding,
            cancelledOrRefunded,
            revenue,
            canSeeAgencyRevenue,
            validTickets,
        };
    }, [tickets, profile?.stationId, profile?.role, profile?.canViewRevenue, user?.uid]);

    const recentTrips = useMemo(() => {
        const list = (trips ?? []).filter((t) => t.id !== '_init');
        if (!profile?.stationId) return list;
        return list.filter((t) => !t.stationId || t.stationId === profile.stationId);
    }, [trips, profile?.stationId]);
    const activeTripsCount = useMemo(
        () => recentTrips.filter((t) => ['scheduled', 'boarding', 'in_progress'].includes(t.status)).length,
        [recentTrips],
    );
    const completedTripsCount = useMemo(
        () => recentTrips.filter((t) => t.status === 'completed').length,
        [recentTrips],
    );
    const chartTrips = useMemo(() => [...recentTrips].slice(0, 5).reverse(), [recentTrips]);
    const eligibleForCheckIn = Math.max(0, stats.total - stats.cancelledOrRefunded);
    const checkInRate = eligibleForCheckIn > 0 ? Math.round((stats.checkedIn / eligibleForCheckIn) * 100) : 0;

    // Actionable trips = scheduled, boarding, or in_progress (not yet done)
    const actionableTrips = useMemo(() => recentTrips.filter(t =>
        ['scheduled', 'boarding', 'in_progress'].includes(t.status)
    ).slice(0, 5), [recentTrips]);

    const handleTripAction = async (tripId: string, status: TripStatus) => {
        if (!auth?.currentUser) return;
        setActionLoading(status);
        try {
            const idToken = await auth.currentUser.getIdToken();
            const res = await fetch('/api/trips/update-status', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                body: JSON.stringify({ tripId, status, stationId: profile?.stationId }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                toast({ variant: 'destructive', title: 'Action Failed', description: data.error });
                return;
            }
            const labels: Record<TripStatus, string> = {
                boarding: 'Boarding started — passengers notified.',
                in_progress: 'Trip marked as departed.',
                completed: 'Trip completed — passengers emailed.',
                delayed: 'Delay announced to all passengers.',
                cancelled: 'Trip cancelled — passengers notified.',
            };
            toast({ title: 'Done', description: labels[status] });
            setActionTripId(null);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        } finally {
            setActionLoading(null);
        }
    };

    if (isUserLoading || isProfileLoading || isTripsLoading) return <LoadingSpinner />;

    const initials = profile?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'SM';

    return (
        <div className="min-h-screen bg-background font-display text-foreground">
            <main className="flex flex-col pb-32 overflow-x-hidden">
                {/* Station identity header (non-sticky so PanelTopbar stays clean) */}
                <header className="border-b border-border/50 px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Station Portal</p>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none truncate">
                            {profile?.stationName || 'My Station'}
                        </h1>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                        {agency?.isVerified && <ShieldCheck size={18} className="text-primary" aria-label="Verified agency" />}
                        <Link href="/station/profile" aria-label={profile?.name || 'Station profile'} className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                            <Avatar className="size-10 ring-2 ring-primary/20">
                                <AvatarImage src={profile?.photoURL || user?.photoURL || ''} alt={profile?.name || 'Station Operator'} />
                                <AvatarFallback className="bg-primary/10 text-primary font-black text-xs">{initials}</AvatarFallback>
                            </Avatar>
                        </Link>
                    </div>
                </header>

                <div className="px-4 py-5 sm:p-6 space-y-6 max-w-6xl mx-auto w-full">
                    {/* Agency banner */}
                    <div className="rounded-[2rem] bg-primary/5 border border-primary/20 p-5 flex items-center gap-4">
                        <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                            <Bus size={28} className="text-primary" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Agency</p>
                            <p className="font-black text-lg uppercase tracking-tighter leading-tight truncate">{agency?.name || 'Loading…'}</p>
                            <div className="flex items-center gap-2 mt-1">
                                <MapPin size={10} className="text-primary shrink-0" />
                                <p className="text-[10px] font-bold text-primary uppercase tracking-widest truncate">{profile?.stationName || 'Assigned Station'}</p>
                            </div>
                        </div>
                    </div>

                    {/* Operational Metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        {[
                            { label: 'Total Tickets', value: stats.total.toLocaleString(), icon: Ticket, color: 'text-blue-500', bg: 'bg-blue-500/10' },
                            { label: 'Booked Today', value: stats.bookedToday.toLocaleString(), icon: CalendarCheck, color: 'text-indigo-500', bg: 'bg-indigo-500/10' },
                            { label: 'Checked In', value: stats.checkedIn.toLocaleString(), icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                            { label: 'Awaiting Boarding', value: stats.awaitingBoarding.toLocaleString(), icon: Clock, color: 'text-amber-500', bg: 'bg-amber-500/10' },
                            { label: 'Cancelled / Refunded', value: stats.cancelledOrRefunded.toLocaleString(), icon: Ban, color: 'text-rose-500', bg: 'bg-rose-500/10' },
                            {
                                label: stats.canSeeAgencyRevenue ? 'Paid Collected' : 'My Paid Sales',
                                value: formatXaf(stats.revenue),
                                icon: BarChart3,
                                color: 'text-primary',
                                bg: 'bg-primary/10',
                            },
                        ].map(s => (
                            <div key={s.label} className="bg-card border border-border/50 rounded-2xl p-4 shadow-sm min-w-0">
                                <div className={cn("size-9 rounded-xl flex items-center justify-center mb-2.5", s.bg)}>
                                    <s.icon size={18} className={s.color} />
                                </div>
                                <p className="text-lg font-black tabular-nums truncate">{s.value}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider mt-0.5 leading-tight">{s.label}</p>
                            </div>
                        ))}
                    </div>

                    {/* Live operational analytics */}
                    <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
                        <div className="rounded-[2rem] border border-border/60 bg-card p-4 shadow-sm sm:p-5">
                            <div className="mb-5 flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Operations</p>
                                    <h2 className="mt-1 text-base font-black tracking-tight">Trip occupancy</h2>
                                </div>
                                <Badge variant="outline" className="shrink-0">Latest {chartTrips.length}</Badge>
                            </div>
                            {chartTrips.length ? (
                                <div className="grid grid-cols-5 items-end gap-2 sm:gap-3">
                                    {chartTrips.map((trip) => {
                                        const seatsTaken = Math.max(Number(trip.occupancy || 0), (trip.bookedSeats?.length ?? 0) + (trip.pendingSeats?.length ?? 0));
                                        const occupancy = trip.totalSeats > 0 ? Math.max(0, Math.min(100, Math.round((seatsTaken / trip.totalSeats) * 100))) : 0;
                                        return (
                                            <Link key={trip.id} href={`/station/trips/${encodeURIComponent(trip.id)}`} className="min-w-0 text-center group">
                                                <p className="mb-2 text-[9px] font-black tabular-nums text-foreground">{occupancy}%</p>
                                                <div className="flex h-28 items-end overflow-hidden rounded-xl bg-muted/70 p-1 group-hover:ring-2 group-hover:ring-primary/40 transition-all">
                                                    <div className="w-full rounded-lg bg-primary transition-all" style={{ height: `${Math.max(5, occupancy)}%` }} role="img" aria-label={`${trip.destination || 'Trip'} ${occupancy}% occupied`} />
                                                </div>
                                                <p className="mt-2 truncate text-[8px] font-bold text-muted-foreground">{trip.destination || 'Trip'}</p>
                                            </Link>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="flex h-36 items-center justify-center rounded-2xl border border-dashed border-border text-xs text-muted-foreground">Trip occupancy will appear when trips are scheduled.</div>
                            )}
                        </div>
                        <div className="rounded-[2rem] border border-border/60 bg-card p-4 shadow-sm sm:p-5">
                            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Boarding performance</p>
                            <h2 className="mt-1 text-base font-black tracking-tight">Ticket check-ins</h2>
                            <div className="mt-5 flex items-end justify-between gap-3">
                                <p className="text-4xl font-black tabular-nums">{checkInRate}<span className="text-lg text-muted-foreground">%</span></p>
                                <p className="text-right text-[10px] font-bold text-muted-foreground">{stats.checkedIn.toLocaleString()} of {eligibleForCheckIn.toLocaleString()} eligible</p>
                            </div>
                            <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted">
                                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${checkInRate}%` }} />
                            </div>
                            <div className="mt-5 grid grid-cols-3 gap-2">
                                <div className="rounded-xl bg-muted/50 p-3">
                                    <p className="text-lg font-black tabular-nums">{stats.awaitingBoarding.toLocaleString()}</p>
                                    <p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground">Awaiting</p>
                                </div>
                                <div className="rounded-xl bg-muted/50 p-3">
                                    <p className="text-lg font-black tabular-nums">{activeTripsCount}</p>
                                    <p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground">Active trips</p>
                                </div>
                                <div className="rounded-xl bg-muted/50 p-3">
                                    <p className="text-lg font-black tabular-nums">{completedTripsCount}</p>
                                    <p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground">Completed</p>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Quick actions */}
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                        <Link href="/station/scan" className="bg-primary text-white rounded-[2rem] p-5 flex flex-col gap-3 shadow-xl shadow-primary/20 active:scale-95 transition-all">
                            <QrCode size={28} />
                            <div>
                                <p className="font-black text-sm uppercase tracking-tighter">Scan Ticket</p>
                                <p className="text-[9px] font-bold opacity-70 uppercase tracking-widest">Validate boarding</p>
                            </div>
                        </Link>
                        <Link href="/station/trips" className="bg-card border border-border/50 rounded-[2rem] p-5 flex flex-col gap-3 shadow-sm active:scale-95 transition-all">
                            <Activity size={28} className="text-primary" />
                            <div>
                                <p className="font-black text-sm uppercase tracking-tighter">Missions</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">View all trips</p>
                            </div>
                        </Link>
                    </div>

                    {/* ── TRIP ACTION PANEL ── */}
                    {actionableTrips.length > 0 && (
                        <section>
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Trip Control Panel</h2>
                                <Badge variant="outline" className="border-primary/20 text-primary text-[8px] font-black uppercase tracking-widest">
                                    Live Controls
                                </Badge>
                            </div>
                            <div className="space-y-3">
                                {actionableTrips.map(trip => (
                                    <div key={trip.id} className="bg-card border border-border/50 rounded-[2rem] p-5 space-y-4">
                                        {/* Trip header */}
                                        <div className="flex items-center gap-4">
                                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                                                <Bus size={20} className="text-primary" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-black text-sm uppercase tracking-tighter truncate">{trip.origin} → {trip.destination}</p>
                                                <div className="flex items-center gap-3 mt-1">
                                                    <div className="flex items-center gap-1">
                                                        <Clock size={10} className="text-muted-foreground" />
                                                        <p className="text-[9px] font-bold text-muted-foreground">
                                                            {trip.departureAt?.toDate ? format(trip.departureAt.toDate(), 'MMM d, HH:mm') : '—'}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-1">
                                                        <Users size={10} className="text-muted-foreground" />
                                                        <p className="text-[9px] font-bold text-muted-foreground">{trip.occupancy}/{trip.totalSeats}</p>
                                                    </div>
                                                </div>
                                            </div>
                                            <Badge className={cn("font-black text-[8px] uppercase h-5 shrink-0",
                                                trip.status === 'boarding' ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30" :
                                                "bg-blue-500/10 text-blue-600 border-blue-500/30"
                                            )}>{trip.status}</Badge>
                                        </div>

                                        {/* Action buttons — filtered by current trip status */}
                                        <div className="grid grid-cols-2 gap-2">
                                            {STATUS_ACTIONS
                                              .filter(a => !a.onlyFor || a.onlyFor.includes(trip.status))
                                              .map(action => {
                                                const Icon = action.icon;
                                                const isActive = actionLoading === action.status && actionTripId === trip.id;
                                                return (
                                                    <button
                                                        key={action.status}
                                                        onClick={() => {
                                                            setActionTripId(trip.id);
                                                            handleTripAction(trip.id, action.status);
                                                        }}
                                                        disabled={!!actionLoading}
                                                        className={cn(
                                                            "flex items-center gap-2.5 p-3 rounded-2xl border transition-all text-left",
                                                            action.bg, action.border, action.color,
                                                            "hover:brightness-95 active:scale-95 disabled:opacity-40"
                                                        )}
                                                    >
                                                        <Icon size={16} className="shrink-0" />
                                                        <div className="min-w-0">
                                                            <p className="text-[9px] font-black uppercase tracking-widest leading-none truncate">
                                                                {isActive ? 'Updating…' : action.label}
                                                            </p>
                                                            <p className="text-[8px] font-bold opacity-60 uppercase tracking-widest mt-0.5 truncate">{action.desc}</p>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Recent trips */}
                    {recentTrips.length > 0 && (
                        <section>
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Recent Missions</h2>
                                <Link href="/station/trips" className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center gap-1">
                                    View all <ChevronRight size={12} />
                                </Link>
                            </div>
                            <div className="space-y-3">
                                {recentTrips.slice(0, 5).map(trip => (
                                    <div key={trip.id} className="bg-card border border-border/50 rounded-[2rem] p-5 flex items-center gap-4">
                                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
                                            <Bus size={20} className="text-primary" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter truncate">{trip.origin} → {trip.destination}</p>
                                            <div className="flex items-center gap-3 mt-1">
                                                <div className="flex items-center gap-1">
                                                    <Clock size={10} className="text-muted-foreground" />
                                                    <p className="text-[9px] font-bold text-muted-foreground">
                                                        {trip.departureAt?.toDate ? format(trip.departureAt.toDate(), 'MMM d, HH:mm') : '—'}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <Users size={10} className="text-muted-foreground" />
                                                    <p className="text-[9px] font-bold text-muted-foreground">{trip.occupancy}/{trip.totalSeats}</p>
                                                </div>
                                            </div>
                                        </div>
                                        <Badge className={cn("font-black text-[8px] uppercase h-5 shrink-0",
                                            trip.status === 'completed' ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
                                            trip.status === 'boarding'  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30" :
                                            trip.status === 'scheduled' ? "bg-blue-500/10 text-blue-500 border-blue-500/20" :
                                            trip.status === 'cancelled' ? "bg-red-500/10 text-red-500 border-red-500/20" :
                                            "bg-amber-500/10 text-amber-500 border-amber-500/20"
                                        )}>{trip.status}</Badge>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {recentTrips.length === 0 && !isTripsLoading && (
                        <div className="py-24 text-center flex flex-col items-center gap-4 opacity-30 border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Bus size={48} className="text-muted-foreground" />
                            <p className="font-black uppercase tracking-tighter">No missions yet</p>
                        </div>
                    )}
                </div>
            </main>

            
        </div>
    );
}
