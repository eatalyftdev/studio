'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { collection, query, where, getDoc, doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
    MapPin, Users, Bus, ArrowLeft, LayoutDashboard, Activity,
    QrCode, Settings, Building2, ShieldCheck, Clock, ChevronRight, Phone, Mail
} from 'lucide-react';
import Link from 'next/link';
import AgencyNav from '@/components/agency/agency-nav';
import { usePathname } from 'next/navigation';

type SubStation = {
    id: string;
    stationName: string;
    managerName?: string;
    name?: string;
    email?: string;
    phoneNumber?: string;
    role: string;
    status?: string;
    managedAgencyId?: string;
    createdAt?: any;
};

type AgencyProfile = { name: string; isVerified?: boolean };

export default function AgencyStationsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();
    const [resolvedAgencyId, setResolvedAgencyId] = useState<string | null>(null);
    const [agency, setAgency] = useState<AgencyProfile | null>(null);

    useEffect(() => {
        if (!user || !firestore) return;
        const resolve = async () => {
            const snap = await getDoc(doc(firestore, 'users', user.uid));
            if (snap.exists()) {
                const d = snap.data();
                if (!['agency_manager'].includes(d.role)) {
                    router.push('/agency/dashboard');
                    return;
                }
                const agencyId = d.role === 'sub_agent' ? d.managedAgencyId : user.uid;
                setResolvedAgencyId(agencyId);
                const agencySnap = await getDoc(doc(firestore, 'agencies', agencyId));
                if (agencySnap.exists()) {
                    setAgency(agencySnap.data() as AgencyProfile);
                }
            } else {
                setResolvedAgencyId(user.uid);
            }
        };
        resolve();
    }, [user, firestore, router]);

    const stationsQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(
            collection(firestore, 'users'),
            where('managedAgencyId', '==', resolvedAgencyId),
            where('role', '==', 'sub_agent')
        );
    }, [resolvedAgencyId, firestore]);

    const { data: allStations, isLoading: isStationsLoading } = useCollection<SubStation>(stationsQuery);
    const stations = allStations?.filter(s => s.id !== '_init') ?? [];

    if (isUserLoading || !resolvedAgencyId || isStationsLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground">

            {/* Desktop sidebar */}
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12">
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase">Agency Pro</span>
                </div>
                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutDashboard, label: 'Overview',        href: '/agency/dashboard' },
                        { icon: QrCode,          label: 'Ticket Scanner',  href: '/agency/scan' },
                        { icon: Activity,        label: 'Manage Missions', href: '/agency/trips' },
                        { icon: MapPin,          label: 'Stations',        href: '/agency/stations', active: pathname === '/agency/stations' },
                        { icon: Users,           label: 'Team',            href: '/agency/sub-accounts' },
                        { icon: Settings,        label: 'Configurations',  href: '/agency/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col pb-32 overflow-x-hidden">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">{agency?.name || 'Agency'}</p>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Stations</h1>
                        </div>
                    </div>
                    <Link href="/agency/sub-accounts" className="rounded-2xl h-11 px-5 font-black uppercase tracking-widest text-[10px] border border-border/50 flex items-center gap-2 hover:bg-secondary/50 transition-all">
                        <Users size={14} /> Manage Team
                    </Link>
                </header>

                <div className="p-6 space-y-4 max-w-4xl mx-auto w-full">

                    {/* Summary stats */}
                    <div className="grid grid-cols-3 gap-3 mb-2">
                        <div className="bg-card border border-border/50 rounded-[2rem] p-5">
                            <div className="size-10 rounded-2xl bg-primary/10 flex items-center justify-center mb-3">
                                <MapPin size={18} className="text-primary" />
                            </div>
                            <p className="text-xl font-black">{stations.length}</p>
                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">Total Stations</p>
                        </div>
                        <div className="bg-card border border-border/50 rounded-[2rem] p-5">
                            <div className="size-10 rounded-2xl bg-emerald-500/10 flex items-center justify-center mb-3">
                                <ShieldCheck size={18} className="text-emerald-500" />
                            </div>
                            <p className="text-xl font-black text-emerald-500">{stations.filter(s => s.status === 'active' || !s.status).length}</p>
                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">Active</p>
                        </div>
                        <div className="bg-card border border-border/50 rounded-[2rem] p-5">
                            <div className="size-10 rounded-2xl bg-amber-500/10 flex items-center justify-center mb-3">
                                <Clock size={18} className="text-amber-500" />
                            </div>
                            <p className="text-xl font-black text-amber-500">{stations.filter(s => s.status === 'pending').length}</p>
                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">Pending</p>
                        </div>
                    </div>

                    {stations.length === 0 ? (
                        <div className="py-40 text-center flex flex-col items-center gap-6 opacity-30 border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Building2 size={64} />
                            <p className="font-black text-xl uppercase tracking-tighter">No Stations</p>
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-xs leading-relaxed">
                                Add sub-station accounts from the Team panel.
                            </p>
                            <Button variant="outline" className="rounded-xl px-8 h-12 font-black uppercase tracking-widest text-[10px]" onClick={() => router.push('/agency/sub-accounts')}>
                                Add Station
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {stations.map(station => (
                                <div key={station.id} className="bg-card border border-border/50 rounded-[2rem] p-5 space-y-4 hover:border-primary/30 transition-all">
                                    <div className="flex items-center gap-4">
                                        <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                            <MapPin size={22} className="text-primary" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter truncate">{station.stationName || 'Unnamed Station'}</p>
                                            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5 truncate">
                                                Manager: {station.managerName || station.name || '—'}
                                            </p>
                                        </div>
                                        <Badge className={cn(
                                            "font-black text-[8px] uppercase h-5 border shrink-0",
                                            station.status === 'pending'
                                                ? 'bg-amber-500/10 text-amber-600 border-amber-500/30'
                                                : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                                        )}>
                                            {station.status === 'pending' ? 'Pending' : 'Active'}
                                        </Badge>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        {station.email && (
                                            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-secondary/50 border border-border/30">
                                                <Mail size={11} className="text-primary shrink-0" />
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest truncate">{station.email}</p>
                                            </div>
                                        )}
                                        {station.phoneNumber && (
                                            <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-secondary/50 border border-border/30">
                                                <Phone size={11} className="text-primary shrink-0" />
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest truncate">{station.phoneNumber}</p>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex gap-2 pt-2 border-t border-border/30">
                                        <Link
                                            href={`/agency/trips?stationId=${station.id}`}
                                            className="flex-1 flex items-center justify-center gap-2 h-9 rounded-2xl bg-primary/10 border border-primary/20 text-primary text-[9px] font-black uppercase tracking-widest transition-all hover:bg-primary/20 active:scale-95"
                                        >
                                            <Bus size={12} /> View Trips
                                        </Link>
                                        <Link
                                            href={`/agency/sub-accounts`}
                                            className="flex-1 flex items-center justify-center gap-2 h-9 rounded-2xl bg-secondary/50 border border-border/50 text-muted-foreground text-[9px] font-black uppercase tracking-widest transition-all hover:bg-secondary active:scale-95"
                                        >
                                            <Settings size={12} /> Manage
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>

            <AgencyNav />
        </div>
    );
}
