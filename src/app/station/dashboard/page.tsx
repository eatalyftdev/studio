'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useAuth, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, getDoc, collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Bus, QrCode, Activity, MapPin, Users, Ticket,
    ChevronRight, ShieldCheck, Clock, CheckCircle2,
    LayoutDashboard, BookOpen, Settings, LogOut, Zap,
    PlayCircle, Navigation, AlertTriangle, XCircle, BarChart3
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import { performLogout } from '@/lib/logout';
import { useToast } from '@/hooks/use-toast';
import StationNav from '@/components/station/station-nav';

type UserProfile = {
    name: string;
    email: string;
    stationName: string;
    stationId?: string;
    managedAgencyId: string;
};

type AgencyProfile = { name: string; isVerified?: boolean };
type BusTrip = {
    id: string; origin: string; destination: string;
    price: number; occupancy: number; totalSeats: number;
    status: string; departureAt: any; busNumber?: string;
    stationId?: string; stationName?: string;
};
type BusTicket = { id: string; status: string; checkedIn?: boolean; amount?: number; price?: number; };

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

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [agency, setAgency] = useState<AgencyProfile | null>(null);
    const [agencyId, setAgencyId] = useState<string | null>(null);
    const [isProfileLoading, setIsProfileLoading] = useState(true);
    const [actionTripId, setActionTripId] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState<TripStatus | null>(null);

    useEffect(() => {
        if (!user || !firestore) return;
        (async () => {
            const snap = await getDoc(doc(firestore, 'users', user.uid));
            if (snap.exists()) {
                const d = snap.data() as UserProfile;
                setProfile(d);
                setAgencyId(d.managedAgencyId);
                const agSnap = await getDoc(doc(firestore, 'agencies', d.managedAgencyId));
                if (agSnap.exists()) setAgency(agSnap.data() as AgencyProfile);
            }
            setIsProfileLoading(false);
        })();
    }, [user, firestore]);

    const tripsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(collection(firestore, 'trips'), where('agencyId', '==', agencyId), orderBy('departureAt', 'desc'), limit(10));
    }, [agencyId, firestore]);

    const ticketsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(collection(firestore, 'bus'), where('agencyId', '==', agencyId), limit(100));
    }, [agencyId, firestore]);

    const { data: trips, isLoading: isTripsLoading } = useCollection<BusTrip>(tripsQuery);
    const { data: tickets } = useCollection<BusTicket>(ticketsQuery);

    const stats = useMemo(() => {
        const validTickets = tickets?.filter(t => t.id !== '_init') ?? [];
        const checkedIn = validTickets.filter(t => t.checkedIn).length;
        const revenue = validTickets.filter(t => t.status !== 'cancelled').reduce((s, t) => s + Number(t.amount || t.price || 0), 0);
        return { total: validTickets.length, checkedIn, revenue };
    }, [tickets]);

    const recentTrips = useMemo(() => trips?.filter(t => t.id !== '_init') ?? [], [trips]);

    // Actionable trips = scheduled, boarding, or in_progress (not yet done)
    const actionableTrips = useMemo(() => recentTrips.filter(t =>
        ['scheduled', 'boarding', 'in_progress'].includes(t.status)
    ).slice(0, 5), [recentTrips]);

    const handleLogout = async () => {
        try { await performLogout(auth, '/signup/agency/login'); }
        catch { toast({ variant: 'destructive', title: 'Logout failed' }); }
    };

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
        <div className="flex min-h-screen bg-background font-display text-foreground">
            {/* Desktop sidebar */}
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-10">
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <div>
                        <span className="text-sm font-black tracking-tighter uppercase block">Station Portal</span>
                        <span className="text-[9px] font-bold text-primary uppercase tracking-widest">{profile?.stationName}</span>
                    </div>
                </div>
                <nav className="flex-1 space-y-1">
                    {[
                        { icon: LayoutDashboard, label: 'Dashboard', href: '/station/dashboard', active: true },
                        { icon: Activity, label: 'Missions', href: '/station/trips' },
                        { icon: QrCode, label: 'Scanner', href: '/station/scan' },
                        { icon: BookOpen, label: 'Bookings', href: '/station/bookings' },
                        { icon: BarChart3, label: 'Analytics', href: '/station/analytics' },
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
                    <div>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Station Portal</p>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">
                            {profile?.stationName || 'My Station'}
                        </h1>
                    </div>
                    <div className="flex items-center gap-3">
                        {agency?.isVerified && <ShieldCheck size={18} className="text-primary" />}
                        <div className="size-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                            <span className="text-primary font-black text-sm">{initials}</span>
                        </div>
                    </div>
                </header>

                <div className="p-6 space-y-6 max-w-4xl mx-auto w-full">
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
                                <p className="text-[10px] font-bold text-primary uppercase tracking-widest truncate">{profile?.stationName}</p>
                            </div>
                        </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-3">
                        {[
                            { label: 'Total Tickets', value: stats.total, icon: Ticket, color: 'text-blue-500', bg: 'bg-blue-500/10' },
                            { label: 'Checked In', value: stats.checkedIn, icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                            { label: 'Revenue (XAF)', value: stats.revenue.toLocaleString(), icon: Zap, color: 'text-primary', bg: 'bg-primary/10' },
                        ].map(s => (
                            <div key={s.label} className="bg-card border border-border/50 rounded-[2rem] p-4 shadow-sm">
                                <div className={cn("size-10 rounded-2xl flex items-center justify-center mb-3", s.bg)}>
                                    <s.icon size={20} className={s.color} />
                                </div>
                                <p className="text-xl font-black truncate">{s.value}</p>
                                <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5 leading-tight">{s.label}</p>
                            </div>
                        ))}
                    </div>

                    {/* Quick actions */}
                    <div className="grid grid-cols-2 gap-3">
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

            <StationNav />
        </div>
    );
}
