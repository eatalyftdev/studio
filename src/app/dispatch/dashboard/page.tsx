'use client';

/**
 * @fileOverview Dispatch Command Hub — Full Authority Terminal.
 * Mirrors the Admin Dispatch Panel logic: live partner grid (available/busy/offline),
 * tactical map, mission manifests, and force-dispatch capability.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { useRequireRole } from '@/hooks/use-require-role';
import { collection, query, where, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import {
    Activity, Car, Package, Utensils, Search, Bell, ChevronRight,
    Clock, CheckCircle2, Wrench, Baby, ShieldCheck, Volume2, VolumeX,
    ArrowRight, Zap, ShieldAlert, Truck, MapPin, Navigation as NavigationIcon,
    Plus, Minus, LocateFixed, Loader2, Wifi, WifiOff, X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { useGeolocation } from '@/hooks/use-geolocation';
import { adminAssignMissionAction } from '@/app/admin/admin-actions';
import { playNotificationSound } from '@/lib/sound';
import { NewOrderAlertHost } from '@/components/dispatch/NewOrderAlertHost';
import { GoogleMap, InfoWindowF } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import LoadingSpinner from '@/components/loading-spinner';
import { formatDistanceToNow } from 'date-fns';

type Partner = {
    id: string;
    firstName: string;
    lastName: string;
    role: 'driver' | 'agent' | 'handyman' | 'nanny';
    isOnline: boolean;
    availability: string;
    photoUrl?: string;
    location?: { latitude: number; longitude: number };
    lastSeen?: any;
    vehicleDetails?: { model?: string; type?: string };
};

type Mission = {
    id: string;
    type: 'ride' | 'food' | 'parcel' | 'handyman' | 'nanny';
    status: string;
    userId: string;
    driverId?: string;
    agentId?: string;
    partnerId?: string;
    handymanId?: string;
    nannyId?: string;
    route: string;
    value: number;
    timestamp: any;
};

const mapContainerStyle = { width: '100%', height: '100%' };
const defaultCenter = { lat: 4.04827, lng: 9.70428 };

const ROLE_ICONS: Record<string, string> = {
    driver: '/car-icon.svg',
    agent: '/bike-icon.svg',
    handyman: '/wrench-icon.svg',
    nanny: '/user-icon.svg'
};

const STATUS_META: Record<string, { dot: string; badge: string; label: string }> = {
    searching:        { label: 'Searching',       dot: 'bg-yellow-400 animate-pulse', badge: 'text-yellow-600 bg-yellow-500/10' },
    matched:          { label: 'Matched',          dot: 'bg-blue-500 animate-pulse',  badge: 'text-blue-600 bg-blue-500/10' },
    accepted:         { label: 'Accepted',         dot: 'bg-blue-500',                badge: 'text-blue-600 bg-blue-500/10' },
    assigned:         { label: 'Assigned',         dot: 'bg-blue-400',                badge: 'text-blue-500 bg-blue-400/10' },
    in_progress:      { label: 'In Progress',      dot: 'bg-green-500 animate-pulse', badge: 'text-green-600 bg-green-500/10' },
    pending:          { label: 'Pending',          dot: 'bg-yellow-400 animate-pulse', badge: 'text-yellow-600 bg-yellow-500/10' },
    preparing:        { label: 'Preparing',        dot: 'bg-orange-400 animate-pulse', badge: 'text-orange-500 bg-orange-400/10' },
    out_for_delivery: { label: 'Out for Delivery', dot: 'bg-green-500 animate-pulse', badge: 'text-green-600 bg-green-500/10' },
    requested:        { label: 'Requested',        dot: 'bg-yellow-400 animate-pulse', badge: 'text-yellow-600 bg-yellow-500/10' },
    in_transit:       { label: 'In Transit',       dot: 'bg-green-500 animate-pulse', badge: 'text-green-600 bg-green-500/10' },
    completed:        { label: 'Completed',        dot: 'bg-emerald-500',             badge: 'text-emerald-600 bg-emerald-500/10' },
    cancelled:        { label: 'Cancelled',        dot: 'bg-red-500',                 badge: 'text-red-500 bg-red-500/10' },
};

const getStatusMeta = (s: string) =>
    STATUS_META[s] ?? { label: s.replace(/_/g, ' '), dot: 'bg-slate-400', badge: 'text-slate-500 bg-slate-400/10' };

const PartnerRow = ({
    partner,
    presenceState,
    onSelect,
    onFocusMap
}: {
    partner: Partner;
    presenceState: string;
    onSelect?: (p: Partner) => void;
    onFocusMap?: (p: Partner) => void;
}) => {
    const isOnline = presenceState === 'online';
    const isBusy = partner.availability !== 'available';
    return (
        <div
            onClick={() => { onSelect?.(partner); onFocusMap?.(partner); }}
            className={cn(
                "flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all cursor-pointer",
                !isOnline && "opacity-50 grayscale-[0.5]"
            )}
        >
            <div className="relative shrink-0">
                <Avatar className="size-11 border-2 border-border/50 group-hover:border-primary/30 transition-all shadow-sm rounded-2xl">
                    <AvatarFallback className="font-black text-xs bg-secondary text-primary uppercase">{partner.firstName[0]}{partner.lastName[0]}</AvatarFallback>
                </Avatar>
                {isOnline && (
                    <div className="absolute -bottom-1 -right-1 size-4 bg-green-500 rounded-full border-2 border-background shadow-lg flex items-center justify-center">
                        <div className="size-1.5 bg-white rounded-full animate-pulse" />
                    </div>
                )}
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                    <p className="font-black text-sm uppercase tracking-tighter truncate">{partner.firstName} {partner.lastName}</p>
                    <Badge variant="outline" className="text-[8px] h-4 font-black uppercase tracking-[0.2em] bg-secondary/50 border-primary/10 text-primary">{partner.role}</Badge>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                    <div className={cn("size-1.5 rounded-full", isOnline ? (!isBusy ? 'bg-green-500' : 'bg-orange-500') : 'bg-slate-400')} />
                    <span className="text-[9px] font-black uppercase tracking-widest opacity-70">
                        {isOnline ? (isBusy ? 'On Mission' : 'Available') : 'Offline'}
                    </span>
                    {isOnline ? <Wifi size={10} className="text-emerald-500 ml-auto" /> : <WifiOff size={10} className="text-muted-foreground ml-auto" />}
                </div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1 shrink-0" />
        </div>
    );
};

const MissionRow = ({ mission, onDispatch }: { mission: Mission; onDispatch: (m: Mission) => void }) => {
    const typeIcon = { ride: Car, food: Utensils, parcel: Package, handyman: Wrench, nanny: Baby };
    const Icon = typeIcon[mission.type] || Activity;
    const meta = getStatusMeta(mission.status);
    const hasPartner = !!(mission.driverId || mission.agentId || mission.partnerId || mission.handymanId || mission.nannyId);
    const isTerminal = ['completed', 'delivered', 'cancelled'].includes(mission.status);
    const canDispatch = !hasPartner && !isTerminal;

    return (
        <div className="flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all">
            <div className={cn("size-11 rounded-2xl flex items-center justify-center border bg-secondary/50 group-hover:bg-primary/10 transition-colors", canDispatch ? "text-primary border-primary/20" : "text-muted-foreground border-border/50")}>
                <Icon size={22} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                    <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate">
                        {mission.type} #{mission.id.substring(0, 6).toUpperCase()}
                    </p>
                    <div className={cn("flex items-center gap-1 px-2 py-0.5 rounded-lg shrink-0 text-[8px] font-black uppercase", meta.badge)}>
                        <div className={cn("size-1.5 rounded-full shrink-0", meta.dot)} />
                        {meta.label}
                    </div>
                </div>
                <div className="mt-1 flex items-center justify-between">
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1 truncate">
                        <MapPin size={9} className="shrink-0" /> {mission.route || 'Mission Corridor'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-black text-foreground">₣{(mission.value || 0).toLocaleString()}</span>
                        {canDispatch && (
                            <Button size="sm" className="h-6 px-2 rounded-lg font-black text-[8px] uppercase tracking-widest bg-primary hover:bg-red-600 shadow-lg" onClick={() => onDispatch(mission)}>
                                <Zap size={10} className="mr-1" /> Dispatch
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default function DispatchDashboard() {
    const { user, isUserLoading } = useUser();
    const { isChecking } = useRequireRole(['dispatch', 'dispatcher']);
    const firestore = useFirestore();
    const { toast } = useToast();
    const presence = useRtdbPresence();
    const { location: dispatcherLocation } = useGeolocation();

    const [isMuted, setIsMuted] = useState(false);
    const [searchPartner, setSearchPartner] = useState('');
    const [dispatchingMission, setDispatchingMission] = useState<Mission | null>(null);
    const [isSyncing, setIsSyncing] = useState(false);
    const [selectedPartner, setSelectedPartner] = useState<Partner | null>(null);
    const [zoom, setZoom] = useState(13);
    const mapRef = useRef<google.maps.Map | null>(null);
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);
    const prevMissionCountRef = useRef(0);

    const { isLoaded, loadError } = useGoogleMaps();

    // --- WORKFORCE STREAMS ---
    const driversQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);
    const handymenQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'handymen')) : null, [firestore]);
    const nanniesQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'nannies')) : null, [firestore]);

    const { data: drivers } = useCollection<Partner>(driversQ);
    const { data: agents } = useCollection<Partner>(agentsQ);
    const { data: handymen } = useCollection<Partner>(handymenQ);
    const { data: nannies } = useCollection<Partner>(nanniesQ);

    // --- ACTIVE MISSION STREAMS ---
    const ridesQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', 'in', ['searching', 'matched', 'driver_arriving', 'in_progress']), limit(30)) : null, [firestore]);
    const foodQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'ready', 'out_for_delivery']), limit(30)) : null, [firestore]);
    const parcelsQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), where('status', 'in', ['requested', 'assigned', 'pickup', 'in_transit']), limit(30)) : null, [firestore]);

    const { data: activeRides } = useCollection<any>(ridesQ);
    const { data: activeFood } = useCollection<any>(foodQ);
    const { data: activeParcels } = useCollection<any>(parcelsQ);

    const { allPartners, availablePartners, busyPartners, offlinePartners, mapNodes, missions } = useMemo(() => {
        const raw = [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || []),
            ...(handymen?.filter(h => h.id !== '_init').map(h => ({ ...h, role: 'handyman' as const })) || []),
            ...(nannies?.filter(n => n.id !== '_init').map(n => ({ ...n, role: 'nanny' as const })) || [])
        ];

        const isOnlineFn = (p: Partner) =>
            presence[p.role]?.[p.id]?.state === 'online' || (p as any).isOnline === true;

        const onlinePartners = raw.filter(isOnlineFn);

        const missionList: Mission[] = [
            ...(activeRides?.filter(r => r.id !== '_init').map(r => ({ id: r.id, userId: r.userId, driverId: r.driverId, type: 'ride' as const, status: r.status, route: r.dropoffAddress?.split(',')[0] || '', value: r.fare || 0, timestamp: r.createdAt })) || []),
            ...(activeFood?.filter(f => f.id !== '_init').map(f => ({ id: f.id, userId: f.userId, agentId: f.agentId, type: 'food' as const, status: f.status, route: f.deliveryAddress?.split(',')[0] || 'Client', value: f.totalAmount || 0, timestamp: f.orderDate })) || []),
            ...(activeParcels?.filter(p => p.id !== '_init').map(p => ({ id: p.id, userId: p.userId, agentId: p.agentId, type: 'parcel' as const, status: p.status, route: p.dropoffLocation?.split(',')[0] || '', value: p.price || 0, timestamp: p.createdAt })) || [])
        ].sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

        return {
            allPartners: raw,
            availablePartners: onlinePartners.filter(p => p.availability === 'available'),
            busyPartners: onlinePartners.filter(p => p.availability !== 'available'),
            offlinePartners: raw.filter(p => !isOnlineFn(p)),
            mapNodes: raw.filter(p => p.location?.latitude && p.location?.longitude),
            missions: missionList,
        };
    }, [drivers, agents, handymen, nannies, presence, activeRides, activeFood, activeParcels]);

    const filteredPartnerSearch = useMemo(() => {
        if (!searchPartner.trim() || !dispatchingMission) return availablePartners;
        const q = searchPartner.toLowerCase();
        return availablePartners.filter(p =>
            `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) &&
            (dispatchingMission.type === 'ride' ? p.role === 'driver' : p.role === 'agent')
        );
    }, [availablePartners, dispatchingMission, searchPartner]);

    // Sound on new mission
    useEffect(() => {
        const count = missions.length;
        if (count > prevMissionCountRef.current && prevMissionCountRef.current !== 0 && !isMuted) {
            playNotificationSound();
            toast({ title: "New Mission Alert", description: "A new manifest has been synced to the grid." });
        }
        prevMissionCountRef.current = count;
    }, [missions.length, isMuted, toast]);

    const handleFocusPartner = (p: Partner) => {
        if (p.location && mapRef.current) {
            mapRef.current.panTo({ lat: p.location.latitude, lng: p.location.longitude });
            setZoom(16);
        }
    };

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

    if (isChecking) return <LoadingSpinner />;

    return (
        <div className={cn("flex flex-col h-screen overflow-hidden text-foreground font-display", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            {/* Phase 3: instant new-order popups + urgent sound loop + escalation */}
            <NewOrderAlertHost />
            {/* Header */}
            <header className="h-20 bg-white border-b border-border/50 px-6 flex items-center justify-between shrink-0 z-50 shadow-sm">
                <div className="flex items-center gap-4">
                    <div className="size-12 bg-primary rounded-2xl flex items-center justify-center shadow-xl shadow-primary/30">
                        <Zap className="text-white size-6 fill-current" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Dispatch Command</h1>
                        <div className="flex items-center gap-2 mt-1">
                            <div className="size-1.5 rounded-full bg-green-500 animate-pulse" />
                            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">Grid Sync Active</span>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-8 px-3 text-[9px] font-black uppercase gap-1.5 border-green-500/30 text-green-600 bg-green-500/5">
                        <div className="size-1.5 rounded-full bg-green-500 animate-pulse" />
                        {availablePartners.length} Available
                    </Badge>
                    <Badge variant="outline" className="h-8 px-3 text-[9px] font-black uppercase gap-1.5 border-orange-500/30 text-orange-600 bg-orange-500/5">
                        <div className="size-1.5 rounded-full bg-orange-500" />
                        {busyPartners.length} On Mission
                    </Badge>
                    <Badge variant="outline" className="h-8 px-3 text-[9px] font-black uppercase gap-1.5">
                        <div className="size-1.5 rounded-full bg-slate-400" />
                        {offlinePartners.length} Offline
                    </Badge>
                    <Button variant="ghost" size="icon" onClick={() => setIsMuted(!isMuted)} className={cn("size-10 rounded-xl transition-all", isMuted ? "bg-secondary text-muted-foreground" : "bg-primary/10 text-primary border border-primary/20")}>
                        {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                    </Button>
                </div>
            </header>

            {/* Main 3-panel layout */}
            <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-[380px_1fr_320px]">

                {/* LEFT: Partner Workforce Panel */}
                <aside className="border-r border-border/50 flex flex-col overflow-hidden bg-card hidden lg:flex">
                    <Tabs defaultValue="available" className="flex-1 flex flex-col">
                        <TabsList className="grid grid-cols-3 rounded-none bg-secondary/20 h-14 border-b border-border/50 shrink-0 p-1.5">
                            <TabsTrigger value="available" className="font-black text-[8px] uppercase tracking-tight rounded-xl gap-1 px-1 data-[state=active]:text-green-600">
                                <div className="size-1.5 rounded-full bg-green-500 animate-pulse" />
                                Free ({availablePartners.length})
                            </TabsTrigger>
                            <TabsTrigger value="busy" className="font-black text-[8px] uppercase tracking-tight rounded-xl gap-1 px-1 data-[state=active]:text-orange-600">
                                <div className="size-1.5 rounded-full bg-orange-500" />
                                Busy ({busyPartners.length})
                            </TabsTrigger>
                            <TabsTrigger value="offline" className="font-black text-[8px] uppercase tracking-tight rounded-xl gap-1 px-1">
                                <div className="size-1.5 rounded-full bg-slate-400" />
                                Off ({offlinePartners.length})
                            </TabsTrigger>
                        </TabsList>
                        <div className="flex-1 overflow-y-auto no-scrollbar">
                            <TabsContent value="available" className="m-0 h-full">
                                {availablePartners.length > 0 ? (
                                    <>
                                        <div className="px-4 py-2 border-b border-border/30 bg-green-500/5">
                                            <p className="text-[8px] font-black uppercase tracking-widest text-green-600">{availablePartners.length} partner{availablePartners.length !== 1 ? 's' : ''} ready for dispatch</p>
                                        </div>
                                        {availablePartners.map(p => (
                                            <PartnerRow key={p.id} partner={p} presenceState="online" onFocusMap={handleFocusPartner} />
                                        ))}
                                    </>
                                ) : (
                                    <div className="p-16 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                        <ShieldAlert size={48} />
                                        <p className="text-[9px] font-black uppercase tracking-[0.3em]">No available partners online</p>
                                    </div>
                                )}
                            </TabsContent>
                            <TabsContent value="busy" className="m-0 h-full">
                                {busyPartners.length > 0 ? (
                                    <>
                                        <div className="px-4 py-2 border-b border-border/30 bg-orange-500/5">
                                            <p className="text-[8px] font-black uppercase tracking-widest text-orange-600">{busyPartners.length} partner{busyPartners.length !== 1 ? 's' : ''} on active missions</p>
                                        </div>
                                        {busyPartners.map(p => (
                                            <PartnerRow key={p.id} partner={p} presenceState="online" onFocusMap={handleFocusPartner} />
                                        ))}
                                    </>
                                ) : (
                                    <div className="p-16 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                        <CheckCircle2 size={48} />
                                        <p className="text-[9px] font-black uppercase tracking-[0.3em]">No partners on mission</p>
                                    </div>
                                )}
                            </TabsContent>
                            <TabsContent value="offline" className="m-0 h-full">
                                {offlinePartners.length > 0 ? (
                                    <>
                                        <div className="px-4 py-2 border-b border-border/30">
                                            <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">{offlinePartners.length} partner{offlinePartners.length !== 1 ? 's' : ''} currently offline</p>
                                        </div>
                                        {offlinePartners.map(p => (
                                            <PartnerRow key={p.id} partner={p} presenceState="offline" />
                                        ))}
                                    </>
                                ) : (
                                    <div className="p-16 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                        <ShieldCheck size={48} />
                                        <p className="text-[9px] font-black uppercase tracking-[0.3em]">All partners online</p>
                                    </div>
                                )}
                            </TabsContent>
                        </div>
                    </Tabs>
                </aside>

                {/* CENTER: Tactical Map */}
                <section className="relative bg-secondary/5 overflow-hidden">
                    {isLoaded ? (
                        <GoogleMap
                            onLoad={m => { mapRef.current = m; }}
                            mapContainerStyle={mapContainerStyle}
                            center={dispatcherLocation ? { lat: dispatcherLocation.latitude, lng: dispatcherLocation.longitude } : defaultCenter}
                            zoom={zoom}
                            options={{ disableDefaultUI: true }}
                        >
                            {/* Dispatcher HQ node */}
                            {dispatcherLocation && (
                                <AdvancedMarker
                                    position={{ lat: dispatcherLocation.latitude, lng: dispatcherLocation.longitude }}
                                    icon={{
                                        path: "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z",
                                        fillColor: "#f20d0d",
                                        fillOpacity: 1,
                                        strokeWeight: 3,
                                        strokeColor: "#ffffff",
                                        scale: 1.8,
                                        anchor: new window.google.maps.Point(12, 22),
                                    }}
                                    title="Dispatch HQ"
                                />
                            )}

                            {/* Workforce nodes */}
                            {mapNodes.map(p => {
                                const isOnline = presence[p.role]?.[p.id]?.state === 'online' || (p as any).isOnline;
                                return (
                                    <AdvancedMarker
                                        key={p.id}
                                        position={{ lat: p.location!.latitude, lng: p.location!.longitude }}
                                        opacity={isOnline ? 1 : 0.3}
                                        icon={{
                                            url: ROLE_ICONS[p.role] || '/user-icon.svg',
                                            scaledSize: new window.google.maps.Size(isOnline ? 40 : 32, isOnline ? 40 : 32),
                                            anchor: new window.google.maps.Point(isOnline ? 20 : 16, isOnline ? 20 : 16)
                                        }}
                                        onClick={() => setSelectedPartner(p)}
                                    />
                                );
                            })}

                            {selectedPartner?.location && (
                                <InfoWindowF
                                    position={{ lat: selectedPartner.location.latitude, lng: selectedPartner.location.longitude }}
                                    onCloseClick={() => setSelectedPartner(null)}
                                >
                                    <div className="p-3 min-w-[200px] font-display">
                                        <div className="flex items-center gap-3 mb-2">
                                            <Avatar className="size-9 rounded-xl border border-border/50">
                                                <AvatarFallback className="font-black bg-secondary text-primary text-xs">{selectedPartner.firstName[0]}</AvatarFallback>
                                            </Avatar>
                                            <div>
                                                <p className="font-black text-sm uppercase tracking-tighter">{selectedPartner.firstName} {selectedPartner.lastName}</p>
                                                <p className="text-[8px] font-black uppercase text-primary tracking-widest">{selectedPartner.role}</p>
                                            </div>
                                        </div>
                                        <div className="flex justify-between text-[9px] font-bold uppercase tracking-widest text-muted-foreground border-t border-border/50 pt-2">
                                            <span>Status</span>
                                            <span className={cn("font-black", selectedPartner.availability === 'available' ? 'text-green-500' : 'text-orange-500')}>
                                                {selectedPartner.availability}
                                            </span>
                                        </div>
                                    </div>
                                </InfoWindowF>
                            )}
                        </GoogleMap>
                    ) : (
                        <div className="size-full flex items-center justify-center bg-secondary/20">
                            <Loader2 className="animate-spin text-primary size-8" />
                        </div>
                    )}

                    {/* HUD */}
                    <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
                        <Badge variant="outline" className="bg-white/90 backdrop-blur-md border-border/50 font-black uppercase tracking-[0.2em] text-[9px] px-4 h-10 shadow-xl rounded-xl">
                            <NavigationIcon size={12} className="mr-2 text-primary" /> Tactical Radar
                        </Badge>
                        <div className="flex gap-1.5">
                            <Badge variant="outline" className="bg-white/90 backdrop-blur-md border-green-500/30 text-green-600 font-black text-[8px] uppercase px-2.5 py-1 gap-1">
                                <div className="size-1.5 rounded-full bg-green-500" /> Online
                            </Badge>
                            <Badge variant="outline" className="bg-white/90 backdrop-blur-md border-orange-500/30 text-orange-600 font-black text-[8px] uppercase px-2.5 py-1 gap-1">
                                <div className="size-1.5 rounded-full bg-orange-500" /> Busy
                            </Badge>
                            <Badge variant="outline" className="bg-white/90 backdrop-blur-md font-black text-[8px] uppercase px-2.5 py-1 gap-1 text-muted-foreground">
                                <div className="size-1.5 rounded-full bg-slate-400" /> Offline
                            </Badge>
                        </div>
                    </div>
                    <div className="absolute bottom-6 right-6 z-10 flex flex-col gap-2">
                        <button onClick={() => setZoom(z => Math.min(z + 1, 20))} className="size-12 rounded-2xl bg-white shadow-xl flex items-center justify-center text-primary active:scale-90 transition-transform"><Plus size={20} /></button>
                        <button onClick={() => setZoom(z => Math.max(z - 1, 5))} className="size-12 rounded-2xl bg-white shadow-xl flex items-center justify-center text-primary active:scale-90 transition-transform"><Minus size={20} /></button>
                        <button onClick={() => { if (dispatcherLocation && mapRef.current) { mapRef.current.panTo({ lat: dispatcherLocation.latitude, lng: dispatcherLocation.longitude }); setZoom(15); }}} className="size-12 rounded-2xl bg-primary text-white shadow-xl flex items-center justify-center active:scale-95 transition-all shadow-primary/40"><LocateFixed size={20} /></button>
                    </div>
                </section>

                {/* RIGHT: Mission Manifests */}
                <aside className="border-l border-border/50 flex flex-col overflow-hidden bg-card hidden lg:flex">
                    <div className="p-4 border-b border-border/50 bg-secondary/10 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Activity size={16} className="text-primary" />
                            <h3 className="font-black text-sm uppercase tracking-tighter">Active Missions</h3>
                        </div>
                        <Badge className={cn("text-[8px] font-black uppercase px-2 h-5 border-none", missions.some(m => !(m.driverId || m.agentId || m.partnerId || m.handymanId || m.nannyId)) ? "bg-primary/10 text-primary animate-pulse" : "bg-secondary text-muted-foreground")}>
                            {missions.filter(m => !(m.driverId || m.agentId || m.partnerId || m.handymanId || m.nannyId)).length} PENDING
                        </Badge>
                    </div>
                    <div className="flex-1 overflow-y-auto no-scrollbar">
                        {missions.length > 0 ? (
                            missions.map(m => (
                                <MissionRow key={m.id} mission={m} onDispatch={setDispatchingMission} />
                            ))
                        ) : (
                            <div className="p-16 text-center flex flex-col items-center gap-4 opacity-20 grayscale">
                                <Clock size={48} />
                                <p className="text-[9px] font-black uppercase tracking-[0.3em]">Manifest Quiescent</p>
                            </div>
                        )}
                    </div>
                </aside>
            </div>

            {/* Dispatch Assignment Dialog */}
            <Dialog open={!!dispatchingMission} onOpenChange={(o) => !o && setDispatchingMission(null)}>
                <DialogContent className="max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
                    <DialogHeader className="p-8 bg-secondary/30 border-b">
                        <DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Zap className="text-primary size-5" /> Dispatch Authority
                        </DialogTitle>
                        <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">
                            Assign mission #{dispatchingMission?.id.substring(0, 8).toUpperCase()} to an available partner.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-5">
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            <Input
                                className="h-11 pl-11 rounded-xl bg-secondary/50 border-none font-bold text-xs shadow-inner"
                                placeholder="Search available partners..."
                                value={searchPartner}
                                onChange={e => setSearchPartner(e.target.value)}
                            />
                        </div>
                        <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1 no-scrollbar">
                            {filteredPartnerSearch.filter(p =>
                                dispatchingMission?.type === 'ride' ? p.role === 'driver' : p.role === 'agent'
                            ).map(partner => (
                                <div
                                    key={partner.id}
                                    onClick={() => !isSyncing && handleExecuteDispatch(partner)}
                                    className="flex items-center justify-between p-4 rounded-2xl bg-card border border-border/50 hover:border-primary/30 transition-all cursor-pointer group active:scale-[0.98]"
                                >
                                    <div className="flex items-center gap-4">
                                        <Avatar className="size-10 border border-border/50">
                                            <AvatarFallback className="font-black text-[10px] bg-secondary text-primary">{partner.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-black text-xs uppercase tracking-tighter">{partner.firstName} {partner.lastName}</p>
                                            <p className="text-[8px] font-bold text-muted-foreground uppercase">{partner.role} · {partner.vehicleDetails?.model || 'Standard Node'}</p>
                                        </div>
                                    </div>
                                    {isSyncing ? (
                                        <Loader2 size={16} className="animate-spin text-primary" />
                                    ) : (
                                        <ArrowRight size={16} className="text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                                    )}
                                </div>
                            ))}
                            {filteredPartnerSearch.filter(p =>
                                dispatchingMission?.type === 'ride' ? p.role === 'driver' : p.role === 'agent'
                            ).length === 0 && (
                                <div className="py-12 text-center opacity-30 flex flex-col items-center gap-3">
                                    <ShieldAlert size={36} />
                                    <p className="text-[9px] font-black uppercase tracking-[0.3em]">No available partners for this mission type</p>
                                </div>
                            )}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
