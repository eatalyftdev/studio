'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, updateDoc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { 
    Bus, 
    Calendar, 
    Ticket, 
    Wallet, 
    Search, 
    Bell, 
    ArrowRightLeft, 
    Plus, 
    LayoutDashboard, 
    BarChart3, 
    Settings,
    ChevronRight,
    Users,
    TrendingUp,
    Activity,
    Truck,
    MoreVertical,
    Megaphone,
    LogOut,
    Zap,
    Wifi,
    LayoutGrid,
    QrCode,
    ShieldCheck
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { format } from 'date-fns';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { sendBusTripNotification } from '@/ai/flows/bus-notification-flow';

type AgencyProfile = {
    id: string;
    name: string;
    operatingCities: string[];
    fleet: { bus75: number; bus65: number; bus50: number; bus30: number; bus18: number; };
    isVerified: boolean;
    logoUrl?: string;
};

type BusTrip = {
    id: string;
    origin: string;
    destination: string;
    price: number;
    occupancy: number;
    totalSeats: number;
    status: string;
    departureAt: any;
    busNumber?: string;
    vehicleDetails?: { plate: string };
};

type VehicleAsset = {
    id: string;
    isOnline: boolean;
    availability: string;
    vehicleDetails?: {
        type?: string;
        seater?: number;
    };
};

const StatCard = ({ title, value, trend, icon: Icon, color, subValue }: { title: string, value: string, trend: string, icon: any, color: string, subValue?: string }) => (
    <div className="flex min-w-[160px] flex-1 flex-col gap-3 rounded-2xl p-5 bg-card border border-border/50 shadow-sm hover:border-primary/30 transition-all duration-500 group">
        <div className="flex items-center justify-between">
            <div className={cn("p-2 rounded-xl bg-secondary group-hover:bg-primary/10 transition-colors", color)}>
                <Icon size={20} />
            </div>
            <span className="text-emerald-500 text-[10px] font-black uppercase tracking-widest bg-emerald-500/10 px-2 py-0.5 rounded-md">{trend}</span>
        </div>
        <div className="space-y-1">
            <p className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.2em]">{title}</p>
            <p className="text-foreground text-2xl font-black tracking-tighter">{value}</p>
            {subValue && <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">{subValue}</p>}
        </div>
    </div>
);

export default function AgencyDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const pathname = usePathname();
    const [isPinging, setIsPinging] = useState<string | null>(null);
    const [resolvedAgencyId, setResolvedAgencyId] = useState<string | null>(null);

    // Resolve the Agency ID (Owner UID) even if the user is a sub-agent
    useEffect(() => {
        if (!user || !firestore) return;
        const resolveId = async () => {
            const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
            if (userDocSnap.exists()) {
                const userData = userDocSnap.data();
                setResolvedAgencyId(userData.role === 'sub_agent' ? userData.managedAgencyId : user.uid);
            } else {
                setResolvedAgencyId(user.uid);
            }
        };
        resolveId();
    }, [user, firestore]);

    const agencyRef = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return doc(firestore, 'agencies', resolvedAgencyId);
    }, [resolvedAgencyId, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);

    const fleetQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(
            collection(firestore, 'drivers'),
            where('managedAgencyId', '==', resolvedAgencyId)
        );
    }, [resolvedAgencyId, firestore]);

    const { data: fleetMembers, isLoading: isFleetLoading } = useCollection<VehicleAsset>(fleetQuery);

    const upcomingTripsQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('agencyId', '==', resolvedAgencyId),
            where('status', 'in', ['scheduled', 'boarding']),
            orderBy('departureAt', 'asc'),
            limit(10)
        );
    }, [resolvedAgencyId, firestore]);

    const { data: liveTrips, isLoading: isTripsLoading } = useCollection<BusTrip>(upcomingTripsQuery);

    const allTripsQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('agencyId', '==', resolvedAgencyId)
        );
    }, [resolvedAgencyId, firestore]);

    const { data: allTrips, isLoading: isAllTripsLoading } = useCollection<BusTrip>(allTripsQuery);

    const { totalFleet, onlineFleet, totalRevenue, completedMissions, loadFactor } = useMemo(() => {
        const validFleet = fleetMembers?.filter(f => f.id !== '_init') || [];
        const onlineCount = validFleet.filter(f => f.isOnline).length;
        
        const validTrips = allTrips?.filter(t => t.id !== '_init') || [];
        let revenue = 0;
        let completedCount = 0;
        let totalOcc = 0;
        let totalCap = 0;

        validTrips.forEach(t => {
            totalOcc += (t.occupancy || 0);
            totalCap += (t.totalSeats || 1);
            if (t.status === 'departed' || t.status === 'completed') {
                revenue += (t.occupancy || 0) * (t.price || 0);
            }
            if (t.status === 'completed') {
                completedCount++;
            }
        });

        const fleetFromProfile = (Number(agency?.fleet?.bus75) || 0) + 
                                (Number(agency?.fleet?.bus65) || 0) + 
                                (Number(agency?.fleet?.bus50) || 0) + 
                                (Number(agency?.fleet?.bus30) || 0) + 
                                (Number(agency?.fleet?.bus18) || 0);

        return { 
            totalFleet: validFleet.length || fleetFromProfile, 
            onlineFleet: onlineCount,
            totalRevenue: revenue,
            completedMissions: completedCount,
            loadFactor: totalCap > 0 ? Math.round((totalOcc / totalCap) * 100) : 0
        };
    }, [agency, allTrips, fleetMembers]);

    const handlePingPassengers = async (tripId: string, type: 'boarding' | 'departure') => {
        setIsPinging(`${tripId}_${type}`);
        try {
            const result = await sendBusTripNotification({ tripId, type });
            if (result.success) {
                toast({
                    title: "Protocol Synced",
                    description: `Dispatched ${type} alerts to ${result.notifiedCount} passengers.`,
                });
            } else {
                throw new Error("Cluster communication failure.");
            }
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: "Ping Failed",
                description: error.message
            });
        } finally {
            setIsPinging(null);
        }
    };

    if (isUserLoading || isAgencyLoading || isTripsLoading || isAllTripsLoading || isFleetLoading) return <LoadingSpinner />;

    if (!agency) return null;

    const trips = liveTrips?.filter(t => t.id !== '_init') || [];
    const pendingOrdersCount = trips.filter(t => t.status === 'boarding').length;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground selection:bg-primary selection:text-white">
            
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12">
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase">Agency Pro</span>
                </div>

                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutDashboard, label: 'Overview', active: pathname === '/agency/dashboard', href: '/agency/dashboard' },
                        { icon: QrCode, label: 'Ticket Scanner', active: pathname === '/agency/scan', href: '/agency/scan' },
                        { icon: Activity, label: 'Manage Missions', active: pathname === '/agency/trips', href: '/agency/trips' },
                        { icon: Bus, label: 'Fleet Registry', active: pathname === '/agency/fleet', href: '/agency/fleet' },
                        { icon: Wallet, label: 'Earnings Ledger', active: pathname === '/agency/wallet', href: '/agency/wallet' },
                        { icon: BarChart3, label: 'Audit Insights', active: pathname === '/agency/insights', href: '/agency/insights' },
                        { icon: Settings, label: 'Configurations', active: pathname === '/agency/profile', href: '/agency/profile' },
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

            <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                    <div className="flex items-center gap-4">
                        <Link href="/agency/profile" className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 relative group active:scale-95 transition-transform">
                            <Avatar className="size-full rounded-xl">
                                <AvatarImage src={agency.logoUrl || user?.photoURL || ''} className="object-cover" />
                                <AvatarFallback className="font-black bg-secondary text-primary">{agency.name[0]}</AvatarFallback>
                            </Avatar>
                            {agency.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1 size-4 border-2 border-background" />}
                        </Link>
                        <div>
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Fleet Intelligence</span>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">{agency.name}</h1>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary">
                            <Search size={20} />
                        </Button>
                        <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                            <Bell size={20} />
                            {pendingOrdersCount > 0 && <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>}
                        </Button>
                    </div>
                </header>

                <div className="p-6 space-y-10 max-w-7xl mx-auto w-full">
                    <section>
                        <div className="flex items-center justify-between mb-6 px-1">
                            <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em]">Operational Metrics</h3>
                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">Live Sync</Badge>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            <Link href="/agency/fleet" className="flex-1 flex">
                                <StatCard 
                                    title="Active Fleet" 
                                    value={`${totalFleet} Assets`} 
                                    subValue={`${onlineFleet} units online`}
                                    trend="Stable" 
                                    icon={Truck} 
                                    color="text-primary"
                                />
                            </Link>
                            <StatCard 
                                title="Completed Missions" 
                                value={`${completedMissions}`} 
                                trend="+12.5%" 
                                icon={Activity} 
                                color="text-blue-500"
                            />
                            <Link href="/agency/wallet" className="flex-1 flex">
                                <StatCard 
                                    title="Gross Settlement" 
                                    value={`₣${totalRevenue.toLocaleString()}`} 
                                    trend="+8.2%" 
                                    icon={Wallet} 
                                    color="text-emerald-500"
                                />
                            </Link>
                        </div>
                    </section>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                        <section className="xl:col-span-8 space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <div className="flex flex-col">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Upcoming Missions</h3>
                                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Verified Inter-City Corridors</p>
                                </div>
                                <Button variant="link" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] group" asChild>
                                    <Link href="/agency/trips">
                                        All Missions <ChevronRight className="size-3 ml-1 group-hover:translate-x-1 transition-transform" />
                                    </Link>
                                </Button>
                            </div>

                            <div className="grid gap-4">
                                {trips.length > 0 ? trips.map(trip => {
                                    const percent = (trip.occupancy / (trip.totalSeats || 1)) * 100;
                                    const isHigh = percent > 80;
                                    const departureAt = trip.departureAt?.toDate ? trip.departureAt.toDate() : new Date();
                                    
                                    return (
                                        <div key={trip.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2rem] p-6 shadow-sm hover:shadow-xl overflow-hidden">
                                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-6">
                                                <div className="flex items-center gap-4 flex-1">
                                                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                                                        <Bus size={24} />
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-lg font-black uppercase tracking-tighter">{trip.origin.split(' ')[0]}</span>
                                                            <ArrowRightLeft className="size-4 text-muted-foreground opacity-40" />
                                                            <span className="text-lg font-black uppercase tracking-tighter">{trip.destination.split(' ')[0]}</span>
                                                        </div>
                                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                                                            Bus: <span className="font-mono text-foreground">{trip.busNumber || 'TBD'}</span> • {format(departureAt, 'p')}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="rounded-xl bg-secondary/50">
                                                                <MoreVertical size={18} />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2">
                                                            <DropdownMenuItem asChild>
                                                                <Link href={`/agency/trips/${trip.id}/seats`} className="rounded-xl py-3 gap-3 font-bold text-xs uppercase cursor-pointer">
                                                                    <LayoutGrid size={14} />
                                                                    Manifest Manager
                                                                </Link>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={() => handlePingPassengers(trip.id, 'boarding')} className="rounded-xl py-3 gap-3 font-bold text-xs uppercase cursor-pointer" disabled={!!isPinging}>
                                                                <Megaphone size={14} />
                                                                Ping Boarding
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onSelect={() => handlePingPassengers(trip.id, 'departure')} className="rounded-xl py-3 gap-3 font-black text-xs uppercase cursor-pointer text-primary" disabled={!!isPinging}>
                                                                <Activity size={14} />
                                                                Ping Departure
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </div>

                                            <div className="space-y-3">
                                                <div className="flex justify-between items-end px-1">
                                                    <div className="flex items-center gap-2">
                                                        <Users size={12} className="text-muted-foreground" />
                                                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Load Factor ({percent.toFixed(0)}%)</span>
                                                    </div>
                                                    <span className="text-xs font-black uppercase tracking-tighter">{trip.occupancy}/{trip.totalSeats} <span className="text-[9px] font-medium text-muted-foreground opacity-60">Seats</span></span>
                                                </div>
                                                <div className="w-full h-2.5 bg-secondary rounded-full overflow-hidden shadow-inner">
                                                    <div className={cn("h-full transition-all duration-1000", isHigh ? "bg-emerald-500" : "bg-primary")} style={{ width: `${percent}%` }}></div>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                }) : (
                                    <div className="py-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2rem]">
                                        <Calendar size={48} className="text-muted-foreground" />
                                        <p className="text-[10px] font-black uppercase tracking-[0.3em]">No upcoming missions</p>
                                    </div>
                                )}
                            </div>
                        </section>

                        <div className="xl:col-span-4 space-y-8">
                            <section className="bg-primary rounded-[2.5rem] p-8 text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                                <div className="relative z-10">
                                    <div className="size-12 rounded-2xl bg-white/20 flex items-center justify-center mb-6">
                                        <Activity size={24} />
                                    </div>
                                    <h4 className="text-2xl font-black uppercase tracking-tighter">OPERATIONAL <br/> VELOCITY</h4>
                                    <p className="text-sm font-medium text-white/80 mt-2 leading-relaxed">
                                        Performance: {loadFactor}% average load factor this cycle.
                                    </p>
                                    <Button variant="secondary" className="mt-8 w-full h-14 rounded-2xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl" asChild>
                                        <Link href="/agency/insights">View Insights</Link>
                                    </Button>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>
            </main>

            <Link href="/agency/trips/new" className="fixed right-6 bottom-32 lg:bottom-10 lg:right-10 flex h-16 w-auto px-8 items-center justify-center gap-3 rounded-[2rem] bg-primary text-white shadow-2xl shadow-primary/40 hover:bg-red-600 active:scale-95 transition-all z-50 group">
                <Plus className="group-hover:rotate-90 transition-transform duration-500" />
                <span className="font-black text-[11px] uppercase tracking-[0.3em]">Deploy Mission</span>
            </Link>

            <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20">
                <Link href="/agency/dashboard" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/dashboard' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <LayoutDashboard size={20} className={cn(pathname === '/agency/dashboard' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Hub</span>
                </Link>
                <Link href="/agency/trips" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/trips' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Activity size={20} className={cn(pathname === '/agency/trips' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Missions</span>
                </Link>
                
                <Link href="/agency/scan" className="relative -top-10 group transition-all">
                    <div className="absolute inset-0 bg-primary/40 rounded-full blur-2xl group-hover:bg-primary/60 transition-all duration-500"></div>
                    <div className="relative bg-primary text-white rounded-[1.5rem] size-16 flex items-center justify-center shadow-2xl shadow-primary/40 border-4 border-background">
                        <QrCode size={28} />
                    </div>
                </Link>

                <Link href="/agency/fleet" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/fleet' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Bus size={20} className={cn(pathname === '/agency/fleet' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Fleet</span>
                </Link>
                <Link href="/agency/profile" className={cn("flex-1 flex flex-col items-center justify-center gap-1.5 transition-all", pathname === '/agency/profile' ? "text-primary scale-110" : "text-muted-foreground opacity-60 hover:opacity-100")}>
                    <Settings size={20} className={cn(pathname === '/agency/profile' && "stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8")} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Config</span>
                </Link>
            </nav>
        </div>
    );
}