'use client';

/**
 * @fileOverview Universal Dispatch Authority Terminal.
 * Central node for real-time fleet oversight and mission manifest tracking.
 * Integrates RTDB presence for partners and Firestore manifests for services.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
    Car, 
    Package, 
    Utensils, 
    Clock, 
    ShieldCheck, 
    Search, 
    MapPin, 
    Activity, 
    ArrowRight,
    Zap,
    ChevronRight,
    Navigation as NavigationIcon,
    ShieldAlert,
    CheckCircle2,
    Truck
} from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy, limit, getDocs } from 'firebase/firestore';
import { Button } from '../ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Input } from '../ui/input';
import { cn } from '@/lib/utils';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import { adminAssignMissionAction } from '@/app/admin/admin-actions';
import { useToast } from '@/hooks/use-toast';

type Partner = {
    id: string;
    firstName: string;
    lastName: string;
    role: 'driver' | 'agent' | 'handyman' | 'nanny';
    isOnline: boolean;
    availability: string;
    photoUrl?: string;
    lastSeen?: any;
    vehicleDetails?: {
        type?: string;
        model?: string;
    };
};

type ActiveMission = {
    id: string;
    publicId?: string | null;
    type: 'ride' | 'food' | 'parcel';
    status: string;
    userId: string;
    agentId?: string;
    driverId?: string;
    route: string;
    value: number;
    timestamp: any;
};

const PartnerTrackItem = ({ partner, presenceState, onSelect }: { partner: Partner, presenceState?: string, onSelect?: (p: Partner) => void }) => {
    const isTrulyOnline = presenceState === 'online';
    const Icon = partner.role === 'driver' ? Car : (partner.role === 'agent' ? Truck : Activity);

    return (
        <div 
            onClick={() => onSelect?.(partner)}
            className={cn(
                "flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all cursor-pointer",
                !isTrulyOnline && "opacity-60 grayscale-[0.5]"
            )}
        >
            <div className="relative shrink-0">
                <Avatar className="size-12 border-2 border-border/50 group-hover:border-primary/30 transition-all shadow-sm rounded-2xl">
                    <AvatarImage src={partner.photoUrl} className="object-cover" />
                    <AvatarFallback className="font-black text-xs bg-secondary text-primary">{partner.firstName[0]}{partner.lastName[0]}</AvatarFallback>
                </Avatar>
                {isTrulyOnline && (
                    <div className="absolute -bottom-1 -right-1 size-4 bg-green-500 rounded-full border-2 border-background shadow-lg flex items-center justify-center">
                        <div className="size-1.5 bg-white rounded-full animate-pulse"></div>
                    </div>
                )}
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                    <p className="font-black text-sm uppercase tracking-tighter truncate">{partner.firstName} {partner.lastName}</p>
                    <Badge variant="outline" className="text-[8px] h-4 font-black uppercase tracking-[0.2em] bg-secondary/50 border-primary/10 text-primary">
                        {partner.role}
                    </Badge>
                </div>
                <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className={cn(
                            "size-1.5 rounded-full shadow-sm",
                            isTrulyOnline ? (partner.availability === 'available' ? "bg-green-500" : "bg-orange-500") : "bg-slate-400"
                        )} />
                        <span className="text-[9px] font-black uppercase tracking-widest opacity-70">
                            {isTrulyOnline ? (partner.availability === 'available' ? 'Grid: Ready' : 'Grid: Busy') : 'Grid: Offline'}
                        </span>
                    </div>
                </div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1" />
        </div>
    );
};

const STATUS_META: Record<string, { label: string; dot: string; badge: string }> = {
    searching:        { label: 'Searching',      dot: 'bg-yellow-400 animate-pulse', badge: 'text-yellow-600 bg-yellow-500/10' },
    matched:          { label: 'Matched',         dot: 'bg-blue-500 animate-pulse',  badge: 'text-blue-600 bg-blue-500/10' },
    accepted:         { label: 'Accepted',        dot: 'bg-blue-500',                badge: 'text-blue-600 bg-blue-500/10' },
    assigned:         { label: 'Assigned',        dot: 'bg-blue-400',                badge: 'text-blue-500 bg-blue-400/10' },
    driver_arriving:  { label: 'En Route',        dot: 'bg-indigo-500 animate-pulse', badge: 'text-indigo-600 bg-indigo-500/10' },
    in_progress:      { label: 'In Progress',     dot: 'bg-green-500 animate-pulse', badge: 'text-green-600 bg-green-500/10' },
    completed:        { label: 'Completed',       dot: 'bg-emerald-500',             badge: 'text-emerald-600 bg-emerald-500/10' },
    cancelled:        { label: 'Cancelled',       dot: 'bg-red-500',                 badge: 'text-red-500 bg-red-500/10' },
    pending:          { label: 'Pending',         dot: 'bg-yellow-400 animate-pulse', badge: 'text-yellow-600 bg-yellow-500/10' },
    preparing:        { label: 'Preparing',       dot: 'bg-orange-400 animate-pulse', badge: 'text-orange-500 bg-orange-400/10' },
    ready:            { label: 'Ready',           dot: 'bg-teal-500',                badge: 'text-teal-600 bg-teal-500/10' },
    out_for_delivery: { label: 'Out for Delivery',dot: 'bg-green-500 animate-pulse', badge: 'text-green-600 bg-green-500/10' },
    requested:        { label: 'Requested',       dot: 'bg-yellow-400 animate-pulse', badge: 'text-yellow-600 bg-yellow-500/10' },
    pickup:           { label: 'Pickup',          dot: 'bg-indigo-500 animate-pulse', badge: 'text-indigo-600 bg-indigo-500/10' },
    in_transit:       { label: 'In Transit',      dot: 'bg-green-500 animate-pulse', badge: 'text-green-600 bg-green-500/10' },
};

const getStatusMeta = (status: string) =>
    STATUS_META[status] ?? { label: status.replace(/_/g, ' '), dot: 'bg-slate-400', badge: 'text-slate-500 bg-slate-400/10' };

const MissionManifestItem = ({ mission, onAssign }: { mission: ActiveMission, onAssign: (m: ActiveMission) => void }) => {
    const Icon = mission.type === 'ride' ? Car : (mission.type === 'food' ? Utensils : Package);
    const typeColor = mission.type === 'ride' ? 'text-primary' : (mission.type === 'food' ? 'text-emerald-500' : 'text-orange-500');
    const isUnassigned = !mission.agentId && !mission.driverId;
    const meta = getStatusMeta(mission.status);

    return (
        <div className="flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all">
            <div className={cn("size-12 rounded-2xl flex items-center justify-center border border-border/50 bg-secondary/50 group-hover:bg-primary/10 transition-colors", typeColor)}>
                <Icon size={24} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                    <div className="space-y-0.5 min-w-0">
                        <p className="font-black text-sm uppercase tracking-tighter truncate text-foreground">
                            {mission.publicId || `${mission.type === 'ride' ? 'Ride' : mission.type === 'food' ? 'Food Order' : 'Parcel'} #${mission.id.substring(0, 6).toUpperCase()}`}
                        </p>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1 truncate">
                            <MapPin size={10} className="shrink-0" /> {mission.route || 'Verified Corridor'}
                        </p>
                    </div>
                    <div className={cn("flex items-center gap-1.5 px-2 py-1 rounded-lg shrink-0", meta.badge)}>
                        <div className={cn("size-1.5 rounded-full shrink-0", meta.dot)} />
                        <span className="text-[8px] font-black uppercase tracking-wider whitespace-nowrap">{meta.label}</span>
                    </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                    <span className="text-xs font-black text-foreground">₣{mission.value?.toLocaleString() || '0'}</span>
                    {isUnassigned ? (
                        <Button
                            size="sm"
                            className="h-7 px-3 rounded-lg font-black text-[8px] uppercase tracking-widest bg-primary hover:bg-red-600 shadow-lg"
                            onClick={() => onAssign(mission)}
                        >
                            Dispatch Authority
                        </Button>
                    ) : (
                        <Badge variant="secondary" className="text-[8px] font-black uppercase opacity-40">Assigned</Badge>
                    )}
                </div>
            </div>
        </div>
    );
};

export default function DispatchPanel() {
    const firestore = useFirestore();
    const presence = useRtdbPresence();
    const { toast } = useToast();

    const [dispatchingMission, setDispatchingMission] = useState<ActiveMission | null>(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const [searchPartner, setSearchPartner] = useState('');

    // 1. Fetch Partner Nodes
    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);

    const { data: drivers } = useCollection<Partner>(driversQuery);
    const { data: agents } = useCollection<Partner>(agentsQuery);

    // 2. Fetch Active Mission Manifests
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', 'in', ['searching', 'matched', 'driver_arriving', 'in_progress']), limit(10)) : null, [firestore]);
    const foodQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'ready', 'out_for_delivery']), limit(10)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), where('status', 'in', ['requested', 'assigned', 'pickup', 'in_transit']), limit(10)) : null, [firestore]);

    const { data: activeRides } = useCollection(ridesQuery);
    const { data: activeFood } = useCollection(foodQuery);
    const { data: activeParcels } = useCollection(parcelsQuery);

    const { availablePartners, busyPartners, inactivePartners, livePartners, missions } = useMemo(() => {
        const partners = [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
        ];

        const activeMissions: ActiveMission[] = [
            ...(activeRides?.filter(r => r.id !== '_init').map(r => ({ id: r.id, publicId: (r as any).publicId, userId: r.userId, driverId: r.driverId, type: 'ride' as const, status: r.status, route: r.dropoffAddress?.split(',')[0], value: r.fare, timestamp: r.createdAt })) || []),
            ...(activeFood?.filter(f => f.id !== '_init').map(f => ({ id: f.id, publicId: (f as any).publicId, userId: f.userId, agentId: f.agentId, type: 'food' as const, status: f.status, route: 'Kitchen Hub', value: f.totalAmount, timestamp: f.orderDate })) || []),
            ...(activeParcels?.filter(p => p.id !== '_init').map(p => ({ id: p.id, publicId: (p as any).publicId, userId: p.userId, agentId: p.agentId, type: 'parcel' as const, status: p.status, route: p.dropoffLocation?.split(',')[0], value: p.price, timestamp: p.createdAt })) || [])
        ].sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

        // A partner is "live" if they are online in RTDB OR if their isOnline flag is true in Firestore
        const onlinePartners = partners.filter(p =>
            presence[p.role]?.[p.id]?.state === 'online' || (p as any).isOnline === true
        );

        return {
            availablePartners: onlinePartners.filter(p => p.availability === 'available'),
            busyPartners: onlinePartners.filter(p => p.availability === 'busy'),
            inactivePartners: partners.filter(p =>
                presence[p.role]?.[p.id]?.state !== 'online' && !(p as any).isOnline
            ),
            livePartners: onlinePartners,
            missions: activeMissions
        };
    }, [drivers, agents, presence, activeRides, activeFood, activeParcels]);

    const handleExecuteDispatch = async (partner: Partner) => {
        if (!dispatchingMission) return;
        setIsSyncing(true);
        try {
            const result = await adminAssignMissionAction({
                missionId: dispatchingMission.id,
                missionType: dispatchingMission.type,
                partnerId: partner.id
            });

            if (result.success) {
                toast({ title: "Authority Dispatched", description: `Mission synced with ${partner.firstName}.` });
                setDispatchingMission(null);
            } else throw new Error((result as { error?: string }).error);
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Sync Failure", description: e.message });
        } finally {
            setIsSyncing(false);
        }
    };

  return (
    <>
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-x divide-border/50">
            <div className="lg:col-span-1 bg-secondary/5 h-full min-h-[600px] flex flex-col">
                <Tabs defaultValue="available" className="w-full flex-1 flex flex-col">
                    <TabsList className="grid w-full grid-cols-4 rounded-none bg-secondary/20 h-14 border-b border-border/50 shrink-0 p-1.5">
                        <TabsTrigger value="available" className="font-black text-[8px] uppercase tracking-tight rounded-xl gap-1 px-1">
                            <div className="size-1.5 rounded-full bg-green-500 animate-pulse"></div>
                            Free ({availablePartners.length})
                        </TabsTrigger>
                        <TabsTrigger value="busy" className="font-black text-[8px] uppercase tracking-tight rounded-xl gap-1 px-1">
                            <div className="size-1.5 rounded-full bg-orange-500 animate-pulse"></div>
                            Busy ({busyPartners.length})
                        </TabsTrigger>
                        <TabsTrigger value="missions" className="font-black text-[8px] uppercase tracking-tight rounded-xl gap-1 px-1">
                            <Activity className="size-3 text-primary" />
                            Jobs ({missions.length})
                        </TabsTrigger>
                        <TabsTrigger value="inactive" className="font-black text-[8px] uppercase tracking-tight rounded-xl gap-1 px-1">
                            Off ({inactivePartners.length})
                        </TabsTrigger>
                    </TabsList>
                    
                    <div className="flex-1 overflow-y-auto no-scrollbar bg-background/50">
                        <TabsContent value="available" className="m-0">
                            {availablePartners.length > 0 && (
                                <div className="px-4 py-2 border-b border-border/30 bg-green-500/5">
                                    <p className="text-[8px] font-black uppercase tracking-widest text-green-600">{availablePartners.length} pilot{availablePartners.length !== 1 ? 's' : ''} ready for dispatch</p>
                                </div>
                            )}
                            {availablePartners.map(p => <PartnerTrackItem key={p.id} partner={p} presenceState="online" onSelect={(p) => setDispatchingMission(missions.find(m => !m.driverId && !m.agentId) || null as any)} />)}
                            {availablePartners.length === 0 && (
                                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                    <ShieldAlert size={48} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">No available pilots online</p>
                                </div>
                            )}
                        </TabsContent>

                        <TabsContent value="busy" className="m-0">
                            {busyPartners.length > 0 && (
                                <div className="px-4 py-2 border-b border-border/30 bg-orange-500/5">
                                    <p className="text-[8px] font-black uppercase tracking-widest text-orange-600">{busyPartners.length} pilot{busyPartners.length !== 1 ? 's' : ''} on active missions</p>
                                </div>
                            )}
                            {busyPartners.map(p => <PartnerTrackItem key={p.id} partner={p} presenceState="online" />)}
                            {busyPartners.length === 0 && (
                                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                    <CheckCircle2 size={48} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">No pilots currently on mission</p>
                                </div>
                            )}
                        </TabsContent>

                        <TabsContent value="missions" className="m-0">
                            {missions.map(m => <MissionManifestItem key={m.id} mission={m} onAssign={setDispatchingMission} />)}
                            {missions.length === 0 && (
                                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                    <Clock size={48} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">Manifest Quiescent</p>
                                </div>
                            )}
                        </TabsContent>

                        <TabsContent value="inactive" className="m-0">
                            {inactivePartners.map(p => <PartnerTrackItem key={p.id} partner={p} presenceState="offline" />)}
                            {inactivePartners.length === 0 && (
                                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                    <ShieldCheck size={48} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">All pilots online</p>
                                </div>
                            )}
                        </TabsContent>
                    </div>
                </Tabs>
            </div>
            <div className="lg:col-span-2 min-h-[600px] relative bg-secondary/5 overflow-hidden">
                <div className="absolute top-6 left-6 z-10 flex flex-col gap-2">
                    <div className="flex gap-2">
                        <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-border/50 text-foreground font-black uppercase tracking-[0.3em] text-[10px] px-4 py-2 shadow-2xl">
                            <NavigationIcon size={12} className="mr-2 text-primary" /> Geospatial Authority
                        </Badge>
                        <Badge className="bg-primary text-white border-none font-black text-[9px] uppercase px-3 py-2 shadow-xl animate-pulse">
                            Live Fleet
                        </Badge>
                    </div>
                    <div className="flex gap-2">
                        <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-green-500/30 text-green-600 font-black text-[9px] uppercase px-3 py-1.5 shadow-xl gap-1.5">
                            <div className="size-2 rounded-full bg-green-500"></div> Available
                        </Badge>
                        <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-orange-500/30 text-orange-600 font-black text-[9px] uppercase px-3 py-1.5 shadow-xl gap-1.5">
                            <div className="size-2 rounded-full bg-orange-500"></div> On Mission
                        </Badge>
                    </div>
                </div>
                <DriverMap />
            </div>
        </div>

        <Dialog open={!!dispatchingMission} onOpenChange={(open) => !open && setDispatchingMission(null)}>
            <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-8 bg-secondary/30 border-b">
                    <DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-3">
                        <Zap className="text-primary size-5" /> Dispatch Authority
                    </DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">
                        Force-pair mission #{dispatchingMission?.id.substring(0,8)} with a live pilot.
                    </DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-6">
                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input 
                            className="h-12 pl-12 rounded-xl bg-secondary/50 border-none font-bold text-xs shadow-inner" 
                            placeholder="Filter online partners..." 
                            value={searchPartner}
                            onChange={(e) => setSearchPartner(e.target.value)}
                        />
                    </div>
                    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 no-scrollbar">
                        {livePartners.filter(p => 
                            (dispatchingMission?.type === 'ride' ? p.role === 'driver' : p.role === 'agent') &&
                            p.availability === 'available' &&
                            (`${p.firstName} ${p.lastName}`).toLowerCase().includes(searchPartner.toLowerCase())
                        ).map(partner => (
                            <div key={partner.id} onClick={() => handleExecuteDispatch(partner)} className="flex items-center justify-between p-4 rounded-2xl bg-card border border-border/50 hover:border-primary/30 transition-all cursor-pointer group active:scale-[0.98]">
                                <div className="flex items-center gap-4">
                                    <Avatar className="size-10 border border-border/50 group-hover:border-primary/20 transition-all">
                                        <AvatarImage src={partner.photoUrl} />
                                        <AvatarFallback className="font-black text-[10px] bg-secondary text-primary">{partner.firstName[0]}</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="font-black text-xs uppercase tracking-tighter">{partner.firstName} {partner.lastName}</p>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase">{partner.vehicleDetails?.model || 'Elite Hub Node'}</p>
                                    </div>
                                </div>
                                <ArrowRight size={16} className="text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                            </div>
                        ))}
                        {livePartners.filter(p => (dispatchingMission?.type === 'ride' ? p.role === 'driver' : p.role === 'agent') && p.availability === 'available').length === 0 && (
                            <div className="py-10 text-center flex flex-col items-center gap-3 opacity-20">
                                <ShieldAlert size={32} />
                                <p className="text-[10px] font-black uppercase tracking-widest">No available nodes found</p>
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    </>
);
}
