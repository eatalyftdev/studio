'use client';

/**
 * @fileOverview High-Fidelity Tactical Radar Terminal.
 * God's Eye + Heat Map dispatcher view.
 *
 * Data sources (merged):
 *  • Firestore streams — profile registry (names, photos, vehicle details)
 *  • Supabase Realtime — live GPS positions pushed as drivers/agents move
 *  • RTDB presence     — online/offline heartbeat
 *
 * Supabase Realtime is the primary source for map coordinates.
 * Firestore profile data enriches each node with identity.
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Search, 
    Navigation as NavigationIcon, 
    Users, 
    Map as MapIcon,
    X,
    Plus,
    Minus,
    LocateFixed,
    Loader2,
    ChevronRight,
    Wifi,
    WifiOff,
    Activity,
    Radio,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { GoogleMap, InfoWindowF } from '@react-google-maps/api';
import { AdvancedMarker } from '@/components/advanced-marker';
import { useGoogleMaps } from '@/hooks/use-google-maps';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { formatDistanceToNow } from 'date-fns';
import { useGeolocation } from '@/hooks/use-geolocation';
import { useLiveFleet, type FleetMember } from '@/hooks/use-live-fleet';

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
    vehicleDetails?: { model?: string };
};

const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

const defaultCenter = { lat: 4.04827, lng: 9.70428 };

const ROLE_ICONS: Record<string, string> = {
    driver:         '/car-icon.svg',
    agent:          '/bike-icon.svg',
    delivery_agent: '/bike-icon.svg',
    handyman:       '/wrench-icon.svg',
    nanny:          '/user-icon.svg'
};

// Colour rings around moving markers
const ROLE_RING_COLOUR: Record<string, string> = {
    driver:         '#22c55e',
    agent:          '#3b82f6',
    delivery_agent: '#3b82f6',
    handyman:       '#f59e0b',
    nanny:          '#a855f7',
};

export default function RadarTerminal() {
    const router = useRouter();
    const { user } = useUser();
    const firestore = useFirestore();
    const presence = useRtdbPresence();
    const { location: dispatcherLocation } = useGeolocation();
    const [searchQuery, setSearchQuery]     = useState('');
    const [selectedPartner, setSelectedPartner] = useState<Partner | null>(null);
    const [zoom, setZoom] = useState(13);
    const mapRef = useRef<google.maps.Map | null>(null);

    const isDark = typeof window !== 'undefined' && document.documentElement.classList.contains('dark');

    const { isLoaded, loadError } = useGoogleMaps();

    // ── Supabase Realtime fleet positions ─────────────────────────────────────
    const { fleet: supaFleet, onlineCount: supaOnlineCount, isConnected: supaConnected, isReady: supaReady } = useLiveFleet();

    // ── Firestore profile registry (names, photos, vehicle details) ───────────
    const driversQ  = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers'))  : null, [firestore]);
    const agentsQ   = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents'))   : null, [firestore]);
    const handymenQ = useMemoFirebase(() => firestore ? query(collection(firestore, 'handymen')) : null, [firestore]);
    const nanniesQ  = useMemoFirebase(() => firestore ? query(collection(firestore, 'nannies'))  : null, [firestore]);

    const { data: drivers }  = useCollection<Partner>(driversQ);
    const { data: agents }   = useCollection<Partner>(agentsQ);
    const { data: handymen } = useCollection<Partner>(handymenQ);
    const { data: nannies }  = useCollection<Partner>(nanniesQ);

    // Merged workforce: Firestore profile + Supabase real-time position
    const workforce: Partner[] = useMemo(() => {
        const pool = [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const }))   || []),
            ...(agents?.filter(a  => a.id  !== '_init').map(a => ({ ...a, role: 'agent'    as const })) || []),
            ...(handymen?.filter(h => h.id !== '_init').map(h => ({ ...h, role: 'handyman' as const })) || []),
            ...(nannies?.filter(n  => n.id  !== '_init').map(n => ({ ...n, role: 'nanny'   as const })) || []),
        ];

        // Merge Supabase live position into each profile
        return pool
            .map(p => {
                const live = supaFleet.get(p.id);
                return live
                    ? { ...p, location: { latitude: live.lat, longitude: live.lng } }
                    : p;
            })
            .sort((a, b) => {
                const aLive = supaFleet.has(a.id) && supaFleet.get(a.id)!.isOnline;
                const bLive = supaFleet.has(b.id) && supaFleet.get(b.id)!.isOnline;
                const aPresence = presence[a.role]?.[a.id]?.state === 'online';
                const bPresence = presence[b.role]?.[b.id]?.state === 'online';
                const aOnline = aLive || aPresence;
                const bOnline = bLive || bPresence;
                if (aOnline && !bOnline) return -1;
                if (!aOnline && bOnline) return 1;
                return 0;
            });
    }, [drivers, agents, handymen, nannies, presence, supaFleet]);

    const filteredWorkforce = useMemo(() => {
        if (!searchQuery.trim()) return workforce;
        const q = searchQuery.toLowerCase();
        return workforce.filter(p => `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) || p.role.includes(q));
    }, [workforce, searchQuery]);

    // Map nodes: prefer Supabase lat/lng, fall back to Firestore location
    const mapNodes = useMemo(() => {
        return workforce.filter(p => p.location?.latitude && p.location?.longitude);
    }, [workforce]);

    // Live count: prefer Supabase realtime count if connected, fall back to RTDB presence
    const liveNodesCount = useMemo(() => {
        if (supaConnected && supaOnlineCount > 0) return supaOnlineCount;
        return workforce.filter(p => presence[p.role]?.[p.id]?.state === 'online').length;
    }, [supaConnected, supaOnlineCount, workforce, presence]);

    const handleFocusDispatcher = () => {
        if (dispatcherLocation && mapRef.current) {
            mapRef.current.panTo({ lat: dispatcherLocation.latitude, lng: dispatcherLocation.longitude });
            setZoom(15);
        }
    };

    if (loadError) return <div className="p-20 text-center uppercase font-black text-primary">Map Protocol Failure</div>;

    return (
        <div className={cn("flex h-screen overflow-hidden", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            {/* Workforce Registry Sidebar */}
            <aside className="w-full md:w-[400px] border-r border-border/50 bg-card flex flex-col shrink-0 z-20 shadow-2xl">
                <div className="p-8 border-b border-border/50 bg-secondary/10 space-y-6">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                                <Users size={20} />
                            </div>
                            <h2 className="text-xl font-black uppercase tracking-tighter">Workforce Grid</h2>
                        </div>
                        <div className="flex items-center gap-2">
                            <Badge className="bg-emerald-500/10 text-emerald-600 border-none text-[10px] font-black uppercase px-2 h-5">
                                {liveNodesCount} LIVE
                            </Badge>
                            {/* Supabase Realtime connection indicator */}
                            <div
                                title={supaConnected ? 'Supabase Realtime: connected' : 'Supabase Realtime: connecting…'}
                                className={cn(
                                    "size-5 rounded-full flex items-center justify-center",
                                    supaConnected ? "bg-emerald-500/10" : "bg-yellow-500/10"
                                )}
                            >
                                <Radio
                                    size={11}
                                    className={cn(supaConnected ? "text-emerald-500 animate-pulse" : "text-yellow-500")}
                                />
                            </div>
                        </div>
                    </div>
                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input
                            className={cn("h-12 pl-11 rounded-2xl border-border/50 shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20", isDark ? "bg-[#0f0f0f]" : "bg-white")}
                            placeholder="Filter Grid Node..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                    {filteredWorkforce.map((partner) => {
                        const liveMember  = supaFleet.get(partner.id);
                        const supaOnline  = liveMember?.isOnline ?? false;
                        const rtdbOnline  = presence[partner.role]?.[partner.id]?.state === 'online';
                        const isOnline    = supaOnline || rtdbOnline;
                        const isBusy      = partner.availability !== 'available';
                        const isMoving    = (liveMember?.speedKmh ?? 0) > 2;

                        return (
                            <div
                                key={partner.id}
                                onClick={() => {
                                    setSelectedPartner(partner);
                                    if (partner.location && mapRef.current) {
                                        mapRef.current.panTo({ lat: partner.location.latitude, lng: partner.location.longitude });
                                        setZoom(16);
                                    }
                                }}
                                className={cn(
                                    "p-6 flex items-center gap-5 transition-all group hover:bg-secondary/30 relative cursor-pointer active:scale-[0.98]",
                                    !isOnline && "opacity-40 grayscale"
                                )}
                            >
                                <div className="relative shrink-0">
                                    <Avatar className="size-14 border-2 border-border/50 group-hover:border-primary/30 transition-all rounded-[1.5rem] shadow-sm">
                                        <AvatarImage src={partner.photoUrl} className="object-cover" />
                                        <AvatarFallback className="font-black bg-secondary text-primary uppercase text-sm">{partner.firstName[0]}</AvatarFallback>
                                    </Avatar>
                                    {isOnline && (
                                        <div className={cn(
                                            "absolute -bottom-1 -right-1 size-5 rounded-full border-4 border-background shadow-lg",
                                            isMoving ? "bg-blue-500 animate-pulse" : "bg-green-500 animate-pulse"
                                        )} />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between mb-1">
                                        <h4 className="font-black text-sm uppercase tracking-tighter text-foreground truncate group-hover:text-primary transition-colors">{partner.firstName} {partner.lastName}</h4>
                                        {isOnline
                                            ? <Wifi size={12} className={isMoving ? "text-blue-500" : "text-emerald-500"} />
                                            : <WifiOff size={12} className="text-muted-foreground" />}
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <Badge variant="secondary" className="text-[8px] font-black uppercase h-4 px-1.5 border-none shadow-sm">{partner.role}</Badge>
                                        {isMoving && liveMember && (
                                            <Badge className="text-[8px] font-black uppercase h-4 px-1.5 bg-blue-500/10 text-blue-600 border-none">
                                                {Math.round(liveMember.speedKmh!)} km/h
                                            </Badge>
                                        )}
                                        <div className="flex items-center gap-1.5">
                                            <div className={cn("size-1.5 rounded-full shadow-sm", isOnline ? (!isBusy ? 'bg-green-500' : 'bg-orange-500') : 'bg-slate-400')} />
                                            <span className="text-[9px] font-black uppercase tracking-widest opacity-60">
                                                {isOnline ? partner.availability : 'OFFLINE'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1" />
                            </div>
                        );
                    })}
                </div>
            </aside>

            {/* Tactical Map Interface */}
            <section className="flex-1 relative bg-secondary/5 overflow-hidden">
                {isLoaded ? (
                    <GoogleMap
                        onLoad={m => { mapRef.current = m; }}
                        mapContainerStyle={mapContainerStyle}
                        center={dispatcherLocation ? { lat: dispatcherLocation.latitude, lng: dispatcherLocation.longitude } : defaultCenter}
                        zoom={zoom}
                        options={{ disableDefaultUI: true,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ?? 'DEMO_MAP_ID', styles: isDark ? darkMapStyle : [] }}
                    >
                        {/* DISPATCHER HQ NODE */}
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
                                title="Command Authority Node"
                            />
                        )}

                        {/* WORKFORCE NODES — positions driven by Supabase Realtime */}
                        {mapNodes.map(p => {
                            const lat = p.location!.latitude;
                            const lng = p.location!.longitude;
                            const liveMember = supaFleet.get(p.id);
                            const supaOnline = liveMember?.isOnline ?? false;
                            const rtdbOnline = presence[p.role]?.[p.id]?.state === 'online';
                            const isOnline   = supaOnline || rtdbOnline;
                            const isMoving   = (liveMember?.speedKmh ?? 0) > 2;
                            const iconUrl    = ROLE_ICONS[p.role] || '/user-icon.svg';

                            return (
                                <AdvancedMarker
                                    key={p.id}
                                    position={{ lat, lng }}
                                    opacity={isOnline ? 1 : 0.35}
                                    icon={{
                                        url: iconUrl,
                                        scaledSize: new window.google.maps.Size(
                                            isOnline ? (isMoving ? 48 : 40) : 28,
                                            isOnline ? (isMoving ? 48 : 40) : 28,
                                        ),
                                        anchor: new window.google.maps.Point(
                                            isOnline ? (isMoving ? 24 : 20) : 14,
                                            isOnline ? (isMoving ? 24 : 20) : 14,
                                        ),
                                    }}
                                    onClick={() => setSelectedPartner(p)}
                                />
                            );
                        })}

                        {selectedPartner && selectedPartner.location && (
                            <InfoWindowF
                                position={{ lat: selectedPartner.location.latitude, lng: selectedPartner.location.longitude }}
                                onCloseClick={() => setSelectedPartner(null)}
                            >
                                <div className={cn("p-3 min-w-[240px] text-foreground font-display animate-in fade-in zoom-in-95 duration-300", isDark ? "bg-[#0f0f0f]" : "bg-white")}>
                                    <div className="flex items-center gap-3 mb-3">
                                        <Avatar className="size-10 rounded-xl border border-border/50">
                                            <AvatarImage src={selectedPartner.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary">{selectedPartner.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        <div className="min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter truncate">{selectedPartner.firstName} {selectedPartner.lastName}</p>
                                            <p className="text-[8px] font-black uppercase text-primary tracking-widest">{selectedPartner.role} node</p>
                                        </div>
                                    </div>
                                    <div className="space-y-2 pt-2 border-t border-border/50">
                                        {(() => {
                                            const live = supaFleet.get(selectedPartner.id);
                                            return (
                                                <>
                                                    <div className="flex justify-between items-center text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        <span>Fleet Node</span>
                                                        <span className="text-foreground">{live?.vehicleModel || selectedPartner.vehicleDetails?.model || 'Standard'}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        <span>Speed</span>
                                                        <span className="text-foreground">{live ? `${Math.round(live.speedKmh ?? 0)} km/h` : '—'}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        <span>Heading</span>
                                                        <span className="text-foreground">{live?.heading != null ? `${Math.round(live.heading)}°` : '—'}</span>
                                                    </div>
                                                    <div className="flex justify-between items-center text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        <span>Sync</span>
                                                        <Badge variant="outline" className={cn(
                                                            "h-4 text-[7px] font-black px-1.5 uppercase",
                                                            live?.isOnline
                                                                ? "text-green-500 border-green-500/20"
                                                                : presence[selectedPartner.role]?.[selectedPartner.id]?.state === 'online'
                                                                    ? "text-blue-500 border-blue-500/20"
                                                                    : "text-slate-400 border-slate-400/20"
                                                        )}>
                                                            {live?.isOnline ? 'Realtime' : presence[selectedPartner.role]?.[selectedPartner.id]?.state === 'online' ? 'Presence' : 'Offline'}
                                                        </Badge>
                                                    </div>
                                                    <div className="flex justify-between items-center text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                                                        <span>Last Ping</span>
                                                        <span className="text-foreground">
                                                            {live
                                                                ? formatDistanceToNow(new Date(live.updatedAt), { addSuffix: true })
                                                                : selectedPartner.lastSeen
                                                                    ? formatDistanceToNow(selectedPartner.lastSeen.toDate(), { addSuffix: true })
                                                                    : 'Unknown'}
                                                        </span>
                                                    </div>
                                                </>
                                            );
                                        })()}
                                    </div>
                                    <Button className="w-full h-8 mt-3 rounded-lg font-black text-[8px] uppercase tracking-widest" onClick={() => router.push(`/dispatch/messages?chatWith=${selectedPartner.id}`)}>
                                        Open Comms Proxy
                                    </Button>
                                </div>
                            </InfoWindowF>
                        )}
                    </GoogleMap>
                ) : <div className="size-full flex items-center justify-center bg-secondary/20"><Loader2 className="animate-spin text-primary" /></div>}

                {/* HUD — top-left badge */}
                <div className="absolute top-8 left-8 z-10 flex gap-3 pointer-events-none">
                    <Badge variant="outline" className="bg-white/90 backdrop-blur-md border-border/50 text-foreground font-black uppercase tracking-[0.3em] text-[10px] px-5 h-12 shadow-2xl rounded-2xl pointer-events-auto">
                        <NavigationIcon size={14} className="mr-2 text-primary" /> Tactical Grid Radar
                    </Badge>
                    {/* Realtime sync status pill */}
                    <Badge
                        variant="outline"
                        className={cn(
                            "backdrop-blur-md font-black uppercase tracking-widest text-[9px] px-4 h-12 shadow-2xl rounded-2xl pointer-events-auto gap-1.5",
                            supaConnected
                                ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700"
                                : "bg-yellow-500/10 border-yellow-500/20 text-yellow-700"
                        )}
                    >
                        <Radio size={10} className={supaConnected ? "animate-pulse" : ""} />
                        {supaConnected ? 'Realtime' : 'Syncing…'}
                    </Badge>
                </div>

                {/* Zoom / locate controls */}
                <div className="absolute bottom-8 right-8 z-10 flex flex-col gap-3 pointer-events-auto">
                    <button onClick={() => setZoom(z => Math.min(z + 1, 20))} className="size-14 rounded-2xl bg-white shadow-2xl flex items-center justify-center text-primary active:scale-90 transition-transform"><Plus size={24}/></button>
                    <button onClick={() => setZoom(z => Math.max(z - 1, 5))} className="size-14 rounded-2xl bg-white shadow-2xl flex items-center justify-center text-primary active:scale-90 transition-transform"><Minus size={24}/></button>
                    <button onClick={handleFocusDispatcher} className="size-14 rounded-2xl bg-primary text-white shadow-2xl flex items-center justify-center active:scale-95 transition-all shadow-primary/40"><LocateFixed size={24}/></button>
                </div>

                {/* Heat map legend — bottom-left */}
                <div className="absolute bottom-8 left-8 z-10 bg-white/90 backdrop-blur-md rounded-2xl shadow-2xl px-5 py-4 space-y-2 pointer-events-none">
                    <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground mb-2">Fleet Legend</p>
                    {[
                        { role: 'driver',   label: 'Driver',  colour: ROLE_RING_COLOUR.driver   },
                        { role: 'agent',    label: 'Agent',   colour: ROLE_RING_COLOUR.agent    },
                        { role: 'handyman', label: 'Handyman',colour: ROLE_RING_COLOUR.handyman },
                        { role: 'nanny',    label: 'Nanny',   colour: ROLE_RING_COLOUR.nanny    },
                    ].map(({ role, label, colour }) => (
                        <div key={role} className="flex items-center gap-2">
                            <div className="size-3 rounded-full" style={{ backgroundColor: colour }} />
                            <span className="text-[9px] font-black uppercase tracking-widest">{label}</span>
                            <span className="text-[9px] text-muted-foreground ml-auto">
                                {workforce.filter(p => p.role === role && (supaFleet.get(p.id)?.isOnline || presence[p.role]?.[p.id]?.state === 'online')).length}
                            </span>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
}
