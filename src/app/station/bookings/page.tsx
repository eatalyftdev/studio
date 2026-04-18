'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, getDoc, collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    ArrowLeft, BookOpen, Search, User, MapPin, CheckCircle2,
    Clock, XCircle, Ticket, LayoutDashboard, Activity, QrCode, Settings
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';
import StationNav from '@/components/station/station-nav';

type BusTicket = {
    id: string; customerName: string; from: string; to: string;
    seatNumber: string; amount?: number; price?: number;
    status: string; checkedIn?: boolean; checkedInAt?: any;
    createdAt?: any; paymentStatus?: string; tripId?: string;
};

export default function StationBookingsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const [agencyId, setAgencyId] = useState<string | null>(null);
    const [stationName, setStationName] = useState('');
    const [isReady, setIsReady] = useState(false);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'checkedIn' | 'pending' | 'cancelled'>('all');

    useEffect(() => {
        if (!user || !firestore) return;
        getDoc(doc(firestore, 'users', user.uid)).then(snap => {
            if (snap.exists()) {
                const d = snap.data();
                setAgencyId(d.managedAgencyId);
                setStationName(d.stationName || '');
            }
            setIsReady(true);
        });
    }, [user, firestore]);

    const ticketsQuery = useMemoFirebase(() => {
        if (!agencyId || !firestore) return null;
        return query(collection(firestore, 'bus'), where('agencyId', '==', agencyId), orderBy('createdAt', 'desc'));
    }, [agencyId, firestore]);

    const { data: allTickets, isLoading } = useCollection<BusTicket>(ticketsQuery);

    const tickets = useMemo(() => {
        let t = allTickets?.filter(x => x.id !== '_init') ?? [];
        if (search.trim()) {
            const q = search.toLowerCase();
            t = t.filter(x =>
                x.customerName?.toLowerCase().includes(q) ||
                x.id.toLowerCase().includes(q) ||
                x.from?.toLowerCase().includes(q) ||
                x.to?.toLowerCase().includes(q)
            );
        }
        if (filter === 'checkedIn') t = t.filter(x => x.checkedIn);
        else if (filter === 'pending') t = t.filter(x => !x.checkedIn && x.status !== 'cancelled');
        else if (filter === 'cancelled') t = t.filter(x => x.status === 'cancelled');
        return t;
    }, [allTickets, search, filter]);

    if (isUserLoading || !isReady || isLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground">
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
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Bookings</h1>
                    </div>
                </header>

                <div className="p-6 space-y-5 max-w-4xl mx-auto w-full">
                    {/* Search */}
                    <div className="relative">
                        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input className="pl-10 h-12 rounded-2xl bg-secondary/30 border-border/50 font-bold text-sm"
                            placeholder="Search by name, ID, route…"
                            value={search} onChange={e => setSearch(e.target.value)} />
                    </div>

                    {/* Filter tabs */}
                    <div className="flex gap-2 overflow-x-auto pb-1">
                        {(['all', 'pending', 'checkedIn', 'cancelled'] as const).map(f => (
                            <button key={f} onClick={() => setFilter(f)}
                                className={cn("h-8 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest whitespace-nowrap transition-all",
                                    filter === f ? "bg-primary text-white shadow-lg shadow-primary/20" : "bg-secondary/50 text-muted-foreground hover:text-foreground"
                                )}>
                                {f === 'checkedIn' ? 'Checked In' : f.charAt(0).toUpperCase() + f.slice(1)}
                            </button>
                        ))}
                    </div>

                    {/* Ticket count */}
                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">
                        {tickets.length} booking{tickets.length !== 1 ? 's' : ''}
                    </p>

                    {/* Ticket list */}
                    {tickets.length === 0 ? (
                        <div className="py-32 text-center flex flex-col items-center gap-4 opacity-30 border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Ticket size={48} />
                            <p className="font-black uppercase tracking-tighter">No bookings found</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {tickets.map(ticket => (
                                <div key={ticket.id} className={cn("bg-card border rounded-[2rem] p-5",
                                    ticket.checkedIn ? "border-emerald-500/20" :
                                    ticket.status === 'cancelled' ? "border-red-500/20" : "border-border/50"
                                )}>
                                    <div className="flex items-start gap-4 mb-3">
                                        <div className={cn("size-12 rounded-2xl flex items-center justify-center shrink-0",
                                            ticket.checkedIn ? "bg-emerald-500/10" :
                                            ticket.status === 'cancelled' ? "bg-red-500/10" : "bg-blue-500/10"
                                        )}>
                                            {ticket.checkedIn
                                                ? <CheckCircle2 size={20} className="text-emerald-500" />
                                                : ticket.status === 'cancelled'
                                                    ? <XCircle size={20} className="text-red-500" />
                                                    : <Ticket size={20} className="text-blue-500" />
                                            }
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter">{ticket.customerName || 'Unknown'}</p>
                                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">
                                                {ticket.from} → {ticket.to}
                                            </p>
                                            <p className="text-[8px] font-bold text-muted-foreground/50 mt-0.5 font-mono">{ticket.id.slice(0, 16)}…</p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="font-black text-sm text-primary">{Number(ticket.amount || ticket.price || 0).toLocaleString()} XAF</p>
                                            <p className="text-[8px] font-bold text-muted-foreground uppercase">Seat {ticket.seatNumber}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between pt-3 border-t border-border/50">
                                        <div className="flex items-center gap-2">
                                            <Clock size={10} className="text-muted-foreground" />
                                            <p className="text-[8px] font-bold text-muted-foreground">
                                                {ticket.createdAt?.toDate ? format(ticket.createdAt.toDate(), 'MMM d, HH:mm') : '—'}
                                            </p>
                                        </div>
                                        <Badge className={cn("font-black text-[7px] uppercase h-4",
                                            ticket.checkedIn ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" :
                                            ticket.status === 'cancelled' ? "bg-red-500/10 text-red-500 border-red-500/20" :
                                            "bg-blue-500/10 text-blue-500 border-blue-500/20"
                                        )}>
                                            {ticket.checkedIn ? 'Boarded' : ticket.status}
                                        </Badge>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>
            <StationNav />
        </div>
    );
}
