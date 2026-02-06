'use client';

import React, { useMemo } from 'react';
import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
    Ticket, 
    Bus, 
    Users, 
    TrendingUp, 
    ArrowUpRight, 
    ChevronRight, 
    Clock, 
    ShieldCheck, 
    Wallet, 
    Bell,
    Navigation,
    Activity as ActivityIcon
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

type AgencyProfile = {
    id: string;
    name: string;
    operatingCities: string[];
    fleet: { bus70: number; bus50: number; bus30: number; };
    isVerified: boolean;
};

const StatCard = ({ title, value, detail, icon: Icon, color }: { title: string, value: string, detail: string, icon: React.ElementType, color: string }) => (
    <Card className="border-none shadow-sm bg-card overflow-hidden group">
        <CardContent className="p-6">
            <div className="flex justify-between items-start mb-4">
                <div className={cn("size-12 rounded-xl flex items-center justify-center text-white shadow-lg transition-transform group-hover:scale-110", color)}>
                    <Icon className="size-6" />
                </div>
                <Badge variant="outline" className="bg-green-500/10 text-green-500 border-green-500/20 text-[9px] font-black uppercase">System Live</Badge>
            </div>
            <div>
                <h3 className="text-3xl font-black tracking-tighter text-foreground">{value}</h3>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{title}</p>
            </div>
            <p className="text-[9px] text-muted-foreground mt-4 opacity-60 uppercase tracking-tighter">{detail}</p>
        </CardContent>
    </Card>
);

export default function AgencyDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();

    const agencyRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'agencies', user.uid);
    }, [user, firestore]);

    const ticketsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'bus'), where('agencyId', '==', user.uid), orderBy('departureDate', 'desc'));
    }, [user, firestore]);

    const { data: agency, isLoading: isAgencyLoading } = useDoc<AgencyProfile>(agencyRef);
    const { data: tickets, isLoading: isTicketsLoading } = useCollection(ticketsQuery);

    if (isUserLoading || isAgencyLoading) return <LoadingSpinner />;

    if (!agency) {
        return (
            <div className="p-20 text-center flex flex-col items-center justify-center gap-6 animate-in fade-in duration-700">
                <div className="size-20 rounded-[2.5rem] bg-secondary flex items-center justify-center mb-2">
                    <Bus className="size-10 text-muted-foreground opacity-20" />
                </div>
                <h2 className="text-xl font-black uppercase tracking-tighter">Agency Node Uninitialized</h2>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-xs leading-relaxed">
                    Your transport agency profile is currently undergoing verification by the platform core.
                </p>
                <Button variant="outline" className="rounded-xl font-black uppercase tracking-widest text-[10px]" onClick={() => window.location.reload()}>
                    Refresh Protocol
                </Button>
            </div>
        );
    }

    const totalFleetCount = (agency.fleet?.bus70 || 0) + (agency.fleet?.bus50 || 0) + (agency.fleet?.bus30 || 0);

    return (
        <div className="flex-1 space-y-8 p-6 md:p-10 bg-background animate-in fade-in duration-700 max-w-7xl mx-auto w-full">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-foreground">Fleet Command</h2>
                    <div className="flex items-center gap-3 mt-2">
                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{agency.name} Operations Hub</p>
                        {agency.isVerified && (
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 border border-primary/20 text-primary text-[8px] font-black uppercase tracking-widest">
                                <ShieldCheck size={10}/> Verified Partner
                            </div>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button variant="outline" className="h-12 rounded-xl font-bold uppercase tracking-widest text-[10px] border-border/50">
                        <Navigation size={14} className="mr-2" /> Route Schedule
                    </Button>
                    <Button className="h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20">
                        Deploy New Trip
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard title="Active Fleet" value={totalFleetCount.toString()} detail={`${agency.operatingCities?.length || 0} Operational Cities`} icon={Bus} color="bg-primary shadow-primary/30" />
                <StatCard title="Tickets Issued" value={tickets?.length.toString() || '0'} detail="Platform-wide volume" icon={Ticket} color="bg-blue-500 shadow-blue-500/30" />
                <StatCard title="Passenger Flow" value="1.2k" detail="Real-time ecosystem sync" icon={Users} color="bg-orange-500 shadow-orange-500/30" />
                <StatCard title="Revenue Stream" value="₣4.5M" detail="Total settlement pool" icon={Wallet} color="bg-emerald-500 shadow-emerald-500/30" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <Card className="lg:col-span-8 border-none shadow-sm overflow-hidden bg-card">
                    <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Recent Manifests</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Audit of latest inter-city bookings</CardDescription>
                        </div>
                        <ActivityIcon className="text-primary size-5 animate-pulse" />
                    </CardHeader>
                    <CardContent className="p-0">
                        {isTicketsLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-secondary/50 border-b border-border/10">
                                        <tr>
                                            <th className="p-4 text-[10px] font-black uppercase tracking-widest">Passenger Node</th>
                                            <th className="p-4 text-[10px] font-black uppercase tracking-widest">Route Intelligence</th>
                                            <th className="p-4 text-[10px] font-black uppercase tracking-widest">Settlement</th>
                                            <th className="p-4 text-[10px] font-black uppercase tracking-widest text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/10">
                                        {tickets?.filter(t => t.id !== '_init').map((ticket: any) => (
                                            <tr key={ticket.id} className="group hover:bg-secondary/30 transition-colors">
                                                <td className="p-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="size-8 rounded-lg bg-secondary flex items-center justify-center font-black text-xs text-muted-foreground uppercase">
                                                            {ticket.userName?.[0] || 'P'}
                                                        </div>
                                                        <span className="text-sm font-bold">{ticket.userName || 'Passenger'}</span>
                                                    </div>
                                                </td>
                                                <td className="p-4">
                                                    <div className="flex flex-col">
                                                        <span className="text-xs font-black uppercase tracking-tighter">{ticket.from} ➞ {ticket.to}</span>
                                                        <span className="text-[9px] font-bold text-muted-foreground uppercase mt-0.5">Seat {ticket.seatNumber}</span>
                                                    </div>
                                                </td>
                                                <td className="p-4">
                                                    <span className="text-sm font-black text-primary uppercase">₣{ticket.price?.toLocaleString()}</span>
                                                </td>
                                                <td className="p-4 text-right">
                                                    <Button variant="ghost" size="icon" className="rounded-xl opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <ChevronRight size={16} />
                                                    </Button>
                                                </td>
                                            </tr>
                                        ))}
                                        {(tickets?.length === 0 || !tickets) && (
                                            <tr>
                                                <td colSpan={4} className="p-20 text-center uppercase font-black text-[10px] text-muted-foreground tracking-[0.3em] opacity-30">No Active Bookings</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <div className="lg:col-span-4 space-y-8">
                    <Card className="border-none shadow-sm overflow-hidden bg-card">
                        <CardHeader className="bg-primary text-white pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                                <ActivityIcon size={18}/> Fleet Status
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6 space-y-6">
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Global Sync</span>
                                    <Badge className="bg-green-500 text-white border-none font-black text-[8px] uppercase animate-pulse">Connected</Badge>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Gateway</span>
                                    <Badge variant="secondary" className="border-none font-black text-[8px] uppercase">EataPay Verified</Badge>
                                </div>
                            </div>
                            
                            <div className="pt-6 border-t border-border/10 space-y-4">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Asset Composition</h4>
                                <div className="space-y-3">
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="font-bold uppercase opacity-60">High Cap (70)</span>
                                        <span className="font-black text-primary">{agency.fleet?.bus70 || 0}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="font-bold uppercase opacity-60">Mid Cap (50)</span>
                                        <span className="font-black text-primary">{agency.fleet?.bus50 || 0}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="font-bold uppercase opacity-60">Fleet Van (30)</span>
                                        <span className="font-black text-primary">{agency.fleet?.bus30 || 0}</span>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="bg-secondary/30 border-none shadow-sm border-dashed border-2 border-border/50">
                        <CardContent className="p-6 text-center">
                            <Bell className="size-8 mx-auto text-muted-foreground opacity-20 mb-4" />
                            <h4 className="text-xs font-black uppercase tracking-widest">Operational Alerts</h4>
                            <p className="text-[10px] text-muted-foreground font-medium mt-2">Critical fleet and system notifications will populate here.</p>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
