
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
    Wrench, 
    Clock, 
    Wifi, 
    WifiOff, 
    ShieldCheck, 
    User, 
    Truck, 
    ChevronRight, 
    Activity, 
    MapPin,
    Navigation as NavigationIcon,
    CheckCircle2,
    Zap,
    CircleDot
} from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy, limit } from 'firebase/firestore';
import { format, formatDistanceToNow } from 'date-fns';
import { Button } from '../ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { cn } from '@/lib/utils';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';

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
    type: 'ride' | 'food' | 'parcel';
    status: string;
    customerName: string;
    route: string;
    value: number;
    timestamp: any;
};

const PartnerTrackItem = ({ partner, presenceState }: { partner: Partner, presenceState?: string }) => {
    const isTrulyOnline = presenceState === 'online';
    const Icon = partner.role === 'driver' ? Car : (partner.role === 'agent' ? Truck : Activity);
    
    return (
        <div className={cn(
            "flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all",
            !isTrulyOnline && "opacity-60 grayscale-[0.5]"
        )}>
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
                <div className="flex items-center gap-2 mt-1.5">
                    <Icon size={12} className="text-primary opacity-60" />
                    <p className="text-[9px] text-muted-foreground font-black truncate uppercase tracking-widest">
                        {partner.vehicleDetails?.model || partner.vehicleDetails?.type || 'HUB NODE ACTIVE'}
                    </p>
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
                    {partner.lastSeen && (
                        <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">
                            {formatDistanceToNow(partner.lastSeen.toDate(), { addSuffix: false })}
                        </span>
                    )}
                </div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1" />
        </div>
    );
};

const MissionManifestItem = ({ mission }: { mission: ActiveMission }) => {
    const Icon = mission.type === 'ride' ? Car : (mission.type === 'food' ? Utensils : Package);
    const color = mission.type === 'ride' ? 'text-primary' : (mission.type === 'food' ? 'text-emerald-500' : 'text-orange-500');
    
    return (
        <div className="flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all cursor-pointer">
            <div className={cn("size-12 rounded-2xl flex items-center justify-center border border-border/50 bg-secondary/50 group-hover:bg-primary/10 transition-colors", color)}>
                <Icon size={24} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start">
                    <div className="space-y-0.5">
                        <p className="font-black text-sm uppercase tracking-tighter truncate text-foreground">{mission.customerName || 'Syncing User'}</p>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1">
                            <MapPin size={10} /> {mission.route || 'Verified Corridor'}
                        </p>
                    </div>
                    <Badge variant="outline" className={cn("text-[8px] h-4 font-black uppercase border-none", color, color.replace('text-', 'bg-').concat('/10'))}>
                        {mission.status.replace('_', ' ')}
                    </Badge>
                </div>
                <div className="mt-2 flex items-center justify-between">
                    <span className="text-[10px] font-black text-foreground">₣{mission.value?.toLocaleString() || '0'}</span>
                    <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">
                        Ref: #{mission.id.substring(0,6).toUpperCase()}
                    </span>
                </div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1" />
        </div>
    );
};

export default function DispatchPanel() {
    const firestore = useFirestore();
    const presence = useRtdbPresence();

    // 1. Fetch Partner Nodes
    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);

    const { data: drivers, isLoading: driversLoading } = useCollection<Partner>(driversQuery);
    const { data: agents, isLoading: agentsLoading } = useCollection<Partner>(agentsQuery);

    // 2. Fetch Active Mission Manifests
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', 'in', ['searching', 'matched', 'driver_arriving', 'in_progress']), limit(10)) : null, [firestore]);
    const foodQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'ready', 'out_for_delivery']), limit(10)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), where('status', 'in', ['requested', 'assigned', 'pickup', 'in_transit']), limit(10)) : null, [firestore]);

    const { data: activeRides } = useCollection(ridesQuery);
    const { data: activeFood } = useCollection(foodQuery);
    const { data: activeParcels } = useCollection(parcelsQuery);

    // 3. Consolidate Manifest Intelligence
    const { onlinePartners, offlinePartners, missions } = useMemo(() => {
        const partners = [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
        ];

        const activeMissions: ActiveMission[] = [
            ...(activeRides?.filter(r => r.id !== '_init').map(r => ({ id: r.id, type: 'ride' as const, status: r.status, customerName: 'Rider Node', route: r.dropoffAddress?.split(',')[0], value: r.fare, timestamp: r.createdAt })) || []),
            ...(activeFood?.filter(f => f.id !== '_init').map(f => ({ id: f.id, type: 'food' as const, status: f.status, customerName: 'Culinary Node', route: 'Kitchen Hub', value: f.totalAmount, timestamp: f.orderDate })) || []),
            ...(activeParcels?.filter(p => p.id !== '_init').map(p => ({ id: p.id, type: 'parcel' as const, status: p.status, customerName: 'Logistics Node', route: p.dropoffLocation?.split(',')[0], value: p.price, timestamp: p.createdAt })) || [])
        ].sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

        return {
            onlinePartners: partners.filter(p => presence[p.role]?.[p.id]?.state === 'online'),
            offlinePartners: partners.filter(p => presence[p.role]?.[p.id]?.state !== 'online'),
            missions: activeMissions
        };
    }, [drivers, agents, presence, activeRides, activeFood, activeParcels]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 divide-x divide-border/50">
        <div className="lg:col-span-1 bg-secondary/5 h-full min-h-[600px] flex flex-col">
             <Tabs defaultValue="online" className="w-full flex-1 flex flex-col">
                <TabsList className="grid w-full grid-cols-3 rounded-none bg-secondary/20 h-14 border-b border-border/50 shrink-0 p-1.5">
                    <TabsTrigger value="online" className="font-black text-[9px] uppercase tracking-[0.1em] data-[state=active]:bg-background rounded-xl gap-1 transition-all">
                        <div className="size-1.5 rounded-full bg-green-500 animate-pulse"></div>
                        Live ({onlinePartners.length})
                    </TabsTrigger>
                    <TabsTrigger value="missions" className="font-black text-[9px] uppercase tracking-[0.1em] data-[state=active]:bg-background rounded-xl gap-1 transition-all">
                        <Activity className="size-3 text-primary" />
                        Manifest ({missions.length})
                    </TabsTrigger>
                    <TabsTrigger value="offline" className="font-black text-[9px] uppercase tracking-[0.1em] data-[state=active]:bg-background rounded-xl gap-1 transition-all">
                        <div className="size-1.5 rounded-full bg-slate-400"></div>
                        Passive ({offlinePartners.length})
                    </TabsTrigger>
                </TabsList>
                
                <div className="flex-1 overflow-y-auto no-scrollbar bg-background/50">
                    <TabsContent value="online" className="m-0 animate-in fade-in duration-500">
                        {onlinePartners.length > 0 ? onlinePartners.map(p => <PartnerTrackItem key={p.id} partner={p} presenceState="online" />) : (
                            <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale"><WifiOff size={48} /><p className="text-[10px] font-black uppercase">Zero Presence</p></div>
                        )}
                    </TabsContent>

                    <TabsContent value="missions" className="m-0 animate-in fade-in duration-500">
                        {missions.length > 0 ? missions.map(m => <MissionManifestItem key={m.id} mission={m} />) : (
                            <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale"><Activity size={48} /><p className="text-[10px] font-black uppercase tracking-widest">No Active Missions</p></div>
                        )}
                    </TabsContent>

                    <TabsContent value="offline" className="m-0 animate-in fade-in duration-500">
                        {offlinePartners.length > 0 ? offlinePartners.map(p => <PartnerTrackItem key={p.id} partner={p} presenceState="offline" />) : (
                            <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale"><CheckCircle2 size={48} /><p className="text-[9px] font-black uppercase">Grid Clean</p></div>
                        )}
                    </TabsContent>
                </div>

                <div className="p-6 border-t border-border/50 bg-secondary/10 flex flex-col gap-4 shrink-0">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                            <Zap size={14} className="text-primary animate-pulse" />
                            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Fleet Utilization</span>
                        </div>
                        <span className="text-xs font-black tracking-tighter">{onlinePartners.length} Online Node(s)</span>
                    </div>
                    <div className="w-full h-1.5 bg-secondary rounded-full overflow-hidden shadow-inner">
                        <div 
                            className="h-full bg-primary transition-all duration-[2000ms] shadow-neon" 
                            style={{ width: `${(onlinePartners.length / (onlinePartners.length + offlinePartners.length || 1)) * 100}%` }}
                        ></div>
                    </div>
                </div>
             </Tabs>
        </div>
        <div className="lg:col-span-2 min-h-[600px] relative bg-secondary/5 overflow-hidden">
            <DriverMap />
            <div className="absolute top-6 left-6 z-10 flex gap-2">
                <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-primary/20 text-primary font-black uppercase tracking-[0.3em] text-[10px] px-4 py-2 shadow-2xl">
                    <NavigationIcon size={12} className="mr-2" /> Geospatial Authority
                </Badge>
                <Badge className="bg-green-500 text-white font-black text-[9px] uppercase px-3 py-2 border-none shadow-xl animate-pulse">
                    Live RTDB
                </Badge>
            </div>
        </div>
    </div>
  );
}
