'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, query, where, orderBy, limit, updateDoc } from 'firebase/firestore';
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
    LayoutGrid
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import Link from 'next/link';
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
    fleet: { bus70: number; bus50: number; bus30: number; };
    isVerified: boolean;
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
    const [isPinging, setIsPinging] = useState<string | null>(null);

    const agencyRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agencies', user.uid);
    }, [user, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);

    const fleetQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'drivers'),
            where('managedAgencyId', '==', user.uid)
        );
    }, [user, firestore]);

    const { data: fleetMembers, isLoading: isFleetLoading } = useCollection<VehicleAsset>(fleetQuery);

    const upcomingTripsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('agencyId', '==', user.uid),
            where('status', 'in', ['scheduled', 'boarding']),
            orderBy('departureAt', 'asc'),
            limit(10)
        );
    }, [user, firestore]);

    const allTripsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'trips'),
            where('agencyId', '==', user.uid)
        );
    }, [user, firestore]);

    const { data: liveTrips, isLoading: isTripsLoading } = useCollection<BusTrip>(upcomingTripsQuery);
    const { data: allTrips, isLoading: isAllTripsLoading } = useCollection<BusTrip>(allTripsQuery);

    const { totalFleet, onlineFleet, loadFactor, totalRevenue, totalPassengers } = useMemo(() => {
        const validFleet = fleetMembers?.filter(f => f.id !== '_init') || [];
        const fleetCount = validFleet.length;
        const onlineCount = validFleet.filter(f => f.isOnline).length;
        
        const validTrips = allTrips?.filter(t => t.id !== '_init') || [];
        let totalOcc = 0;
        let totalCap = 0;
        let revenue = 0;
        let passengers = 0;

        validTrips.forEach(t => {
            totalOcc += (t.occupancy || 0);
            totalCap += (t.totalSeats || 1);
            passengers += (t.occupancy || 0);
            if (t.status === 'departed' || t.status === 'completed') {
                revenue += (t.occupancy || 0) * (t.price || 0);
            }
        });

        const avgOccupancy = totalCap > 0 ? (totalOcc / totalCap) * 100 : 0;

        return { 
            totalFleet: fleetCount || ((Number(agency?.fleet?.bus70) || 0) + (Number(agency?.fleet?.bus50) || 0) + (Number(agency?.fleet?.bus30) || 0)), 
            onlineFleet: onlineCount,
            loadFactor: Math.round(avgOccupancy),
            totalRevenue: revenue,
            totalPassengers: passengers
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

    if (!agency) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-[2.5rem] bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <Bus size={40} />
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tighter">Agency Node Offline</h2>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs leading-relaxed opacity-60">
                    Awaiting operational authorization from the platform core.
                </p>
                <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px] h-12 px-8" onClick={() => window.location.reload()}>
                    Retry Sync
                </Button>
            </div>
        );
    }

    const trips = liveTrips?.filter(t => t.id !== '_init') || [];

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
                        { icon: LayoutDashboard, label: 'Overview', active: true, href: '/agency/dashboard' },
                        { icon: Bus, label: 'Fleet Management', href: '/agency/fleet' },
                        { icon: Ticket, label: 'Ticket Ledger', href: '/admin/management/bus-tickets' },
                        { icon: BarChart3, label: 'Analytics Insights', href: '/agency/insights' },
                        { icon: Wallet, label: 'Settlement', href: '#' },
                        { icon: Activity, label: 'Agency Profile', href: '/agency/profile' },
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

                <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 mt-auto">
                    <p className="text-[9px] font-black uppercase tracking-[0.2em] text-primary mb-2">Protocol Shield</p>
                    <p className="text-[10px] font-medium text-muted-foreground leading-relaxed">System node synchronized with Horizon AM-04 cluster.</p>
                </div>
            </aside>

            <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32 lg:pb-12">
                
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link href="/agency/profile" className="size-12 rounded-2xl p-0.5 border-2 border-primary/20 relative group active:scale-95 transition-transform">
                            <Avatar className="size-full rounded-xl">
                                <AvatarImage src={user?.photoURL || ''} />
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
                            <span className="absolute top-2.5 right-2.5 size-2 bg-primary rounded-full animate-pulse border-2 border-background"></span>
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
                                    subValue={`${onlineFleet} units synchronized`}
                                    trend="Stable" 
                                    icon={Truck} 
                                    color="text-primary"
                                />
                            </Link>
                            <StatCard 
                                title="Passenger Sync" 
                                value={`${totalPassengers}`} 
                                trend="+12.5%" 
                                icon={Ticket} 
                                color="text-blue-500"
                            />
                            <StatCard 
                                title="Gross Settlement" 
                                value={`₣${totalRevenue.toLocaleString()}`} 
                                trend="+8.2%" 
                                icon={Wallet} 
                                color="text-emerald-500"
                            />
                        </div>
                    </section>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                        <section className="xl:col-span-8 space-y-6">
                            <div className="flex items-center justify-between px-1">
                                <div className="flex flex-col">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Upcoming Departures</h3>
                                    <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] opacity-60">Verified Inter-City Missions</p>
                                </div>
                                <Button variant="link" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] group" asChild>
                                    <Link href="/agency/insights">
                                        Full Log <ChevronRight className="size-3 ml-1 group-hover:translate-x-1 transition-transform" />
                                    </Link>
                                </Button>
                            </div>

                            <div className="grid gap-4">
                                {trips.length > 0 ? trips.map(trip => {
                                    const percent = (trip.occupancy / trip.totalSeats) * 100;
                                    const isHigh = percent > 80;
                                    const departureAt = trip.departureAt?.toDate ? trip.departureAt.toDate() : new Date();
                                    
                                    return (
                                        <div key={trip.id} className="group relative bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2rem] p-6 shadow-sm hover:shadow-xl active:scale-[0.99] overflow-hidden">
                                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-6">
                                                <div className="flex items-center gap-4 flex-1">
                                                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-sm">
                                                        <Bus size={24} />
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-lg font-black uppercase tracking-tighter">{trip.origin.split(' ')[0]}</span>
                                                            <ArrowRightLeft className="size-4 text-muted-foreground opacity-40" />
                                                            <span className="text-lg font-black uppercase tracking-tighter">{trip.destination.split(' ')[0]}</span>
                                                        </div>
                                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                                                            Bus: <span className="font-mono text-foreground">{trip.busNumber || 'TBD'}</span> • {trip.vehicleDetails?.plate || 'TBD'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <div className="bg-primary/10 text-primary px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border border-primary/10">
                                                        {format(departureAt, 'p')}
                                                    </div>
                                                    
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="rounded-xl bg-secondary/50">
                                                                <MoreVertical size={18} />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-56 rounded-2xl p-2">
                                                            <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest px-3 py-2 text-muted-foreground">Mission Control</DropdownMenuLabel>
                                                            
                                                            <DropdownMenuItem asChild>
                                                                <Link href={`/agency/trips/${trip.id}/seats`} className="rounded-xl py-3 gap-3 font-bold text-xs uppercase cursor-pointer">
                                                                    <div className="size-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
                                                                        <LayoutGrid size={14} />
                                                                    </div>
                                                                    Manifest Manager
                                                                </Link>
                                                            </DropdownMenuItem>

                                                            <DropdownMenuItem 
                                                                onSelect={() => handlePingPassengers(trip.id, 'boarding')}
                                                                className="rounded-xl py-3 gap-3 font-bold text-xs uppercase cursor-pointer"
                                                                disabled={!!isPinging}
                                                            >
                                                                <div className="size-8 rounded-lg bg-orange-500/10 text-orange-500 flex items-center justify-center">
                                                                    <Megaphone size={14} />
                                                                </div>
                                                                {isPinging === `${trip.id}_boarding` ? 'Pinging...' : 'Start Boarding (Ping)'}
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem 
                                                                onSelect={() => handlePingPassengers(trip.id, 'departure')}
                                                                className="rounded-xl py-3 gap-3 font-black text-xs uppercase cursor-pointer text-primary"
                                                                disabled={!!isPinging}
                                                            >
                                                                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                                                    <Activity size={14} />
                                                                </div>
                                                                {isPinging === `${trip.id}_departure` ? 'Syncing...' : 'Depart Now (Ping)'}
                                                            </DropdownMenuItem>
                                                            <DropdownMenuSeparator className="my-2" />
                                                            <DropdownMenuItem className="rounded-xl py-3 gap-3 font-bold text-xs uppercase cursor-pointer opacity-60">
                                                                <Settings size={14} />
                                                                Edit Mission
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </div>

                                            <div className="space-y-3">
                                                <div className="flex justify-between items-end">
                                                    <div className="flex items-center gap-2">
                                                        <Users size={12} className="text-muted-foreground" />
                                                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Load Factor ({percent.toFixed(0)}%)</span>
                                                    </div>
                                                    <span className="text-xs font-black uppercase tracking-tighter">{trip.occupancy}/{trip.totalSeats} <span className="text-[9px] font-medium text-muted-foreground opacity-60">Seats</span></span>
                                                </div>
                                                <div className="w-full h-2.5 bg-secondary rounded-full overflow-hidden shadow-inner border border-border/20">
                                                    <div 
                                                        className={cn(
                                                            "h-full rounded-full transition-all duration-[2000ms] ease-out",
                                                            isHigh ? "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.4)]" : "bg-primary shadow-[0_0_10px_rgba(242,13,13,0.4)]"
                                                        )} 
                                                        style={{ width: `${percent}%` }}
                                                    ></div>
                                                </div>
                                            </div>
                                            
                                            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                        </div>
                                    )
                                }) : (
                                    <div className="py-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[2rem]">
                                        <Calendar size={48} className="text-muted-foreground" />
                                        <p className="text-[10px] font-black uppercase tracking-[0.3em]">No upcoming missions scheduled</p>
                                    </div>
                                )}
                            </div>
                        </section>

                        <div className="xl:col-span-4 space-y-8">
                            <section className="bg-primary rounded-[2.5rem] p-8 text-white shadow-2xl shadow-primary/20 relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-8 opacity-10 rotate-12 transition-transform group-hover:scale-110">
                                    <TrendingUp size={160} />
                                </div>
                                <div className="relative z-10">
                                    <div className="size-12 rounded-2xl bg-white/20 flex items-center justify-center mb-6">
                                        <Activity size={24} />
                                    </div>
                                    <h4 className="text-2xl font-black uppercase tracking-tighter">OPERATIONAL <br/> VELOCITY</h4>
                                    <p className="text-sm font-medium text-white/80 mt-2 leading-relaxed">
                                        Your agency is performing at {loadFactor}% average occupancy this cycle.
                                    </p>
                                    <Button variant="secondary" className="mt-8 w-full h-14 rounded-2xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl" asChild>
                                        <Link href="/agency/insights">View Insights</Link>
                                    </Button>
                                </div>
                            </section>

                            <section className="space-y-4">
                                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] ml-1 flex items-center gap-2">
                                    <Bus size={12}/> Fleet Connectivity
                                </h3>
                                <div className="bg-card rounded-[2rem] p-6 border border-border/50 shadow-sm space-y-6">
                                    <div className="flex items-center justify-between">
                                        <div className="flex flex-col">
                                            <span className="text-xs font-bold uppercase tracking-widest">Global Assets</span>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-60">Verified Registry</span>
                                        </div>
                                        <span className="text-xl font-black">{totalFleet}</span>
                                    </div>
                                    
                                    <div className="h-px bg-border/50"></div>

                                    <div className="flex items-center justify-between">
                                        <div className="flex flex-col">
                                            <div className="flex items-center gap-2">
                                                <span className="size-1.5 rounded-full bg-green-500 animate-pulse"></span>
                                                <span className="text-xs font-bold uppercase tracking-widest">Active Nodes</span>
                                            </div>
                                            <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-60">Online & Tracking</span>
                                        </div>
                                        <span className="text-xl font-black text-green-500">{onlineFleet}</span>
                                    </div>

                                    <div className="pt-2">
                                        <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden">
                                            <div 
                                                className="h-full bg-green-500 transition-all duration-1000" 
                                                style={{ width: `${totalFleet > 0 ? (onlineFleet / totalFleet) * 100 : 0}%` }}
                                            ></div>
                                        </div>
                                        <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest mt-2 text-center">
                                            {totalFleet > 0 ? Math.round((onlineFleet / totalFleet) * 100) : 0}% Network Visibility
                                        </p>
                                    </div>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>
            </main>

            <Link href="/agency/trips/new" className="fixed right-6 bottom-32 lg:bottom-10 lg:right-10 flex h-16 w-auto px-8 items-center justify-center gap-3 rounded-[2rem] bg-primary text-white shadow-2xl shadow-primary/40 hover:bg-red-600 active:scale-95 transition-all z-50 border border-white/10 group overflow-hidden">
                <Plus className="group-hover:rotate-90 transition-transform duration-500" />
                <span className="font-black text-[11px] uppercase tracking-[0.3em]">Initialize Trip</span>
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
            </Link>

            <nav className="lg:hidden fixed bottom-6 left-6 right-6 z-50 bg-background/80 backdrop-blur-2xl border border-white/10 rounded-[2rem] shadow-2xl shadow-black/50 p-2 flex items-center justify-around h-20">
                <Link href="/agency/dashboard" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-primary scale-110 transition-transform">
                    <LayoutDashboard size={20} className="stroke-[2.5px] bg-primary/10 p-1.5 rounded-lg size-8" />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Hub</span>
                </Link>
                <Link href="/agency/fleet" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-muted-foreground opacity-60 hover:opacity-100 transition-all">
                    <Bus size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Fleet</span>
                </Link>
                <Link href="/agency/insights" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-muted-foreground opacity-60 hover:opacity-100 transition-all">
                    <BarChart3 size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Audit</span>
                </Link>
                <Link href="/agency/profile" className="flex-1 flex flex-col items-center justify-center gap-1.5 text-muted-foreground opacity-60 hover:opacity-100 transition-opacity">
                    <Settings size={20} />
                    <span className="text-[8px] font-black uppercase tracking-[0.2em]">Config</span>
                </Link>
            </nav>
        </div>
    );
}
