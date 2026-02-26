'use client';

/**
 * @fileOverview EataLyft Dispatch Control Center (Shipday-Inspired).
 * High-performance responsive operational deck for logistics oversight.
 * Synchronized with the EataSync Matching Grid and Live RTDB Presence.
 * Features auditory mission alerts for new incoming manifests.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Activity, 
    Car, 
    Package, 
    Utensils, 
    Search, 
    Bell, 
    Navigation as NavigationIcon, 
    Users, 
    Zap, 
    ChevronRight, 
    ArrowRight, 
    Truck,
    MoreVertical,
    Clock,
    CheckCircle2,
    MessageCircle,
    Star,
    ShieldCheck,
    Map as MapIcon,
    Filter,
    X,
    LayoutGrid,
    Navigation2,
    CircleDot,
    ShieldAlert,
    List
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { GoogleMap, useLoadScript, MarkerF, InfoWindowF } from '@react-google-maps/api';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { adminAssignMissionAction } from '@/app/admin/admin-actions';
import { formatDistanceToNow } from 'date-fns';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription 
} from '@/components/ui/dialog';
import { playNotificationSound } from '@/lib/sound';

type Mission = {
    id: string;
    type: 'ride' | 'food' | 'parcel';
    status: string;
    userId: string;
    driverId?: string;
    agentId?: string;
    pickupLocation: string;
    dropoffLocation: string;
    pickupCoords?: { lat: number, lng: number } | { latitude: number, longitude: number };
    price?: number;
    fare?: number;
    totalAmount?: number;
    createdAt: any;
    orderDate?: any;
};

type Partner = {
    id: string;
    firstName: string;
    lastName: string;
    role: 'driver' | 'agent';
    isOnline: boolean;
    availability: string;
    photoUrl?: string;
    vehicleDetails?: { model: string; type: string };
    location?: { latitude: number; longitude: number };
};

const libraries: ('places')[] = ['places'];
const mapContainerStyle = { width: '100%', height: '100%' };
const darkMapStyle = [
  { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38414e" }] },
];

const defaultCenter = { lat: 4.04827, lng: 9.70428 };

export default function DispatchDashboard() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const presence = useRtdbPresence();
    
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
    const [isAssigning, setIsAssigning] = useState(false);
    const [activeTab, setActiveTab] = useState('all');
    const [viewMode, setViewMode] = useState<'list' | 'map' | 'partners'>('list');

    const prevMissionCountRef = useRef<number>(0);

    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });

    // --- MISSION MANIFESTS ---
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', 'in', ['searching', 'matched', 'driver_arriving', 'in_progress']), limit(20)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), where('status', 'in', ['requested', 'assigned', 'pickup', 'in_transit']), limit(20)) : null, [firestore]);
    const foodQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'ready', 'out_for_delivery']), limit(20)) : null, [firestore]);

    const { data: rides, isLoading: ridesLoading } = useCollection<any>(ridesQuery);
    const { data: parcels, isLoading: parcelsLoading } = useCollection<any>(parcelsQuery);
    const { data: food, isLoading: foodLoading } = useCollection<any>(foodQuery);

    // --- WORKFORCE REGISTRY ---
    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);

    const { data: drivers, isLoading: driversLoading } = useCollection<Partner>(driversQuery);
    const { data: agents, isLoading: agentsLoading } = useCollection<Partner>(agentsQuery);

    const missionPool: Mission[] = useMemo(() => {
        const pool: Mission[] = [
            ...(rides?.filter(r => r.id !== '_init').map(r => ({ ...r, type: 'ride', pickupLocation: r.pickupAddress, dropoffLocation: r.dropoffAddress })) || []),
            ...(parcels?.filter(p => p.id !== '_init').map(p => ({ ...p, type: 'parcel' })) || []),
            ...(food?.filter(f => f.id !== '_init').map(f => ({ ...f, type: 'food', pickupLocation: 'Verified Kitchen', dropoffLocation: f.deliveryAddress || 'Client Node', price: f.totalAmount, createdAt: f.orderDate })) || [])
        ];
        return pool.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    }, [rides, parcels, food]);

    // Auditory Alert Sync: Trigger on new mission nodes
    useEffect(() => {
        if (!isDataLoading && missionPool.length > 0) {
            // Count "incoming" nodes specifically
            const newNodesCount = missionPool.filter(m => ['searching', 'requested', 'pending'].includes(m.status)).length;
            
            if (newNodesCount > prevMissionCountRef.current) {
                playNotificationSound();
                toast({ title: "Grid Update ⚡", description: "New incoming mission manifest detected." });
            }
            prevMissionCountRef.current = newNodesCount;
        }
    }, [missionPool]);

    const filteredMissions = useMemo(() => {
        let pool = missionPool;
        if (activeTab === 'unassigned') pool = pool.filter(m => !m.driverId && !m.agentId);
        if (activeTab === 'assigned') pool = pool.filter(m => !!m.driverId || !!m.agentId);
        
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            pool = pool.filter(m => m.id.toLowerCase().includes(q) || m.pickupLocation?.toLowerCase().includes(q) || m.dropoffLocation?.toLowerCase().includes(q));
        }
        return pool;
    }, [missionPool, activeTab, searchQuery]);

    const partnersPool = useMemo(() => {
        return [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
        ];
    }, [drivers, agents]);

    const handleManualAssign = async (partnerId: string) => {
        if (!selectedMission || !firestore || !user) return;
        setIsAssigning(true);
        try {
            const result = await adminAssignMissionAction({
                missionId: selectedMission.id,
                missionType: selectedMission.type,
                partnerId: partnerId
            });

            if (result.success) {
                toast({ title: "Authority Dispatched", description: `Mission synchronized with partner.` });
                setSelectedMission(null);
            } else throw new Error(result.error);
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Dispatch Error", description: e.message });
        } finally {
            setIsAssigning(false);
        }
    };

    const isDataLoading = ridesLoading || parcelsLoading || foodLoading || driversLoading || agentsLoading;

    if (isDataLoading || !isLoaded) return <LoadingSpinner />;

    const livePartners = partnersPool.filter(p => presence[p.role]?.[p.id]?.state === 'online');

    return (
        <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground font-display selection:bg-primary selection:text-white">
            
            <header className="min-h-20 lg:h-20 bg-card border-b border-border/50 px-4 md:px-8 py-4 lg:py-0 flex flex-col lg:flex-row items-center justify-between shrink-0 z-50 gap-4">
                <div className="flex flex-wrap items-center justify-between w-full lg:w-auto gap-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                            <Zap className="text-white size-6" />
                        </div>
                        <h1 className="text-xl lg:text-2xl font-black uppercase tracking-tighter text-foreground leading-none">Command Hub</h1>
                    </div>
                    
                    <div className="flex items-center gap-4 md:gap-8 lg:border-l border-border/50 lg:pl-10">
                        <div className="flex flex-col">
                            <span className="text-[8px] lg:text-[9px] font-black text-primary uppercase tracking-[0.3em]">Manifests</span>
                            <span className="text-sm lg:text-xl font-black leading-none mt-1">{missionPool.length}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[8px] lg:text-[9px] font-black text-green-500 uppercase tracking-[0.3em]">Live Grid</span>
                            <span className="text-sm lg:text-xl font-black leading-none mt-1">{livePartners.length}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[8px] lg:text-[9px] font-black text-blue-500 uppercase tracking-[0.3em]">Utilization</span>
                            <span className="text-sm lg:text-xl font-black leading-none mt-1">94%</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-4 w-full lg:w-auto">
                    <div className="relative group flex-1 lg:w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-11 pl-11 rounded-xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20" 
                            placeholder="Search Grid Indices..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                        <Bell size={20} />
                        {filteredMissions.length > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background"></span>}
                    </Button>
                </div>
            </header>

            <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                
                <div className="lg:hidden flex border-b border-border/50 bg-card p-1 shrink-0">
                    {[
                        { id: 'list', label: 'Manifest', icon: List },
                        { id: 'map', label: 'Radar', icon: MapIcon },
                        { id: 'partners', label: 'Fleet', icon: Users }
                    ].map(mode => (
                        <button
                            key={mode.id}
                            onClick={() => setViewMode(mode.id as any)}
                            className={cn(
                                "flex-1 flex flex-col items-center justify-center gap-1 py-2 rounded-xl transition-all",
                                viewMode === mode.id ? "bg-primary text-white shadow-lg" : "text-muted-foreground"
                            )}
                        >
                            <mode.icon size={18} />
                            <span className="text-[8px] font-black uppercase tracking-widest">{mode.label}</span>
                        </button>
                    ))}
                </div>

                <aside className={cn(
                    "w-full lg:w-[400px] bg-card border-r border-border/50 flex flex-col shrink-0 transition-all duration-500",
                    viewMode === 'list' ? "flex h-full" : "hidden lg:flex"
                )}>
                    <div className="p-6 space-y-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-black uppercase tracking-[0.2em] text-foreground">Mission Queue</h3>
                            <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-[8px] font-black uppercase tracking-widest">{filteredMissions.length} Nodes</Badge>
                        </div>
                        <div className="flex p-1 bg-secondary/50 rounded-xl gap-1">
                            {['all', 'unassigned', 'assigned'].map(tab => (
                                <button 
                                    key={tab}
                                    onClick={() => setActiveTab(tab)}
                                    className={cn(
                                        "flex-1 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all",
                                        activeTab === tab ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:bg-background/50"
                                    )}
                                >
                                    {tab}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto no-scrollbar border-t border-border/10 divide-y divide-border/10">
                        {filteredMissions.map(mission => {
                            const isRide = mission.type === 'ride';
                            const isFood = mission.type === 'food';
                            const dateVal = mission.createdAt?.toDate ? mission.createdAt.toDate() : new Date();

                            return (
                                <div 
                                    key={mission.id}
                                    onClick={() => setSelectedMission(mission)}
                                    className={cn(
                                        "p-6 cursor-pointer transition-all relative group",
                                        selectedMission?.id === mission.id ? "bg-primary/5 border-l-4 border-primary" : "hover:bg-secondary/30 border-l-4 border-transparent"
                                    )}
                                >
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className={cn(
                                                "size-10 rounded-xl flex items-center justify-center shadow-sm",
                                                isRide ? "bg-primary/10 text-primary" : (isFood ? "bg-green-500/10 text-green-600" : "bg-orange-500/10 text-orange-600")
                                            )}>
                                                {isRide ? <Car size={20} /> : (isFood ? <Utensils size={20} /> : <Package size={20} />)}
                                            </div>
                                            <div>
                                                <p className="font-black text-sm uppercase tracking-tighter text-foreground truncate max-w-[150px]">{mission.type} MISSION</p>
                                                <p className="text-[8px] font-bold text-muted-foreground uppercase mt-1">Ref: #{mission.id.substring(0,8).toUpperCase()}</p>
                                            </div>
                                        </div>
                                        <Badge variant="outline" className="text-[8px] font-black uppercase h-5">{mission.status}</Badge>
                                    </div>

                                    <div className="space-y-3 mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className="size-1.5 rounded-full bg-border shrink-0"></div>
                                            <p className="text-[10px] font-bold text-muted-foreground truncate uppercase">{mission.pickupLocation || 'Verified Hub'}</p>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <div className="size-1.5 rounded-full bg-primary shrink-0 animate-pulse"></div>
                                            <p className="text-[10px] font-black text-foreground truncate uppercase">{mission.dropoffLocation}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-4 border-t border-border/10">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase opacity-60">Value</span>
                                            <span className="text-sm font-black text-foreground">₣{(mission.fare || mission.price || mission.totalAmount || 0).toLocaleString()}</span>
                                        </div>
                                        <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-40">
                                            {formatDistanceToNow(dateVal, { addSuffix: true }).replace('about ', '')}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </aside>

                <section className={cn(
                    "flex-1 relative bg-secondary/5 overflow-hidden transition-all duration-500 h-full",
                    viewMode === 'map' ? "block" : "hidden lg:block"
                )}>
                    <GoogleMap
                        mapContainerStyle={mapContainerStyle}
                        center={defaultCenter}
                        zoom={13}
                        options={{ disableDefaultUI: true, styles: darkMapStyle }}
                    >
                        {partnersPool.filter(p => presence[p.role]?.[p.id]?.state === 'online').map(p => {
                            const lat = p.location?.latitude;
                            const lng = p.location?.longitude;
                            if (!lat || !lng) return null;
                            return (
                                <MarkerF 
                                    key={p.id} 
                                    position={{ lat, lng }} 
                                    icon={{ url: p.role === 'driver' ? '/car-icon.svg' : '/bike-icon.svg', scaledSize: new window.google.maps.Size(36, 36) }}
                                />
                            );
                        })}
                    </GoogleMap>
                    
                    <div className="absolute top-6 left-6 z-10 flex gap-2">
                        <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-border/50 text-foreground font-black uppercase tracking-[0.3em] text-[10px] px-4 py-2 shadow-2xl">
                            <NavigationIcon size={12} className="mr-2 text-primary" /> Grid Authority Sync
                        </Badge>
                        <Badge className="bg-green-500 text-white border-none font-black text-[9px] uppercase px-3 py-2 animate-pulse shadow-xl w-fit">LIVE RTDB</Badge>
                    </div>
                </section>

                <aside className={cn(
                    "w-full lg:w-[360px] bg-card border-l border-border/50 flex flex-col shrink-0 transition-all duration-500 h-full",
                    viewMode === 'partners' ? "flex" : "hidden lg:flex"
                )}>
                    <div className="p-6 border-b border-border/50 flex items-center justify-between">
                        <h3 className="text-sm font-black uppercase tracking-[0.2em] text-foreground flex items-center gap-2">
                            <Users size={16} className="text-primary" /> Workforce Registry
                        </h3>
                        <Badge className="bg-primary/10 text-primary border-none text-[8px] font-black uppercase">{partnersPool.length} Nodes</Badge>
                    </div>
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {partnersPool.map(partner => {
                            const isOnline = presence[partner.role]?.[partner.id]?.state === 'online';
                            const isBusy = partner.availability !== 'available';
                            
                            return (
                                <div key={partner.id} className={cn(
                                    "p-6 flex items-center gap-4 transition-all group hover:bg-secondary/30",
                                    !isOnline && "opacity-40 grayscale"
                                )}>
                                    <div className="relative shrink-0">
                                        <Avatar className="size-12 rounded-2xl border-2 border-border/50 group-hover:border-primary/30 transition-all shadow-sm">
                                            <AvatarImage src={partner.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{partner.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {isOnline && (
                                            <div className="absolute -bottom-1 -right-1 size-4 bg-green-500 rounded-full border-2 border-background shadow-lg flex items-center justify-center">
                                                <div className="size-1.5 bg-white rounded-full animate-pulse"></div>
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-start">
                                            <h4 className="font-black text-sm uppercase tracking-tighter text-foreground truncate pr-2">{partner.firstName} {partner.lastName}</h4>
                                            <Badge variant="outline" className="text-[7px] h-4 font-black uppercase border-none bg-primary/10 text-primary px-1.5">{partner.role}</Badge>
                                        </div>
                                        <div className="flex items-center gap-2 mt-1.5">
                                            <div className={cn("size-1.5 rounded-full", !isBusy ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' : 'bg-orange-500')}></div>
                                            <span className="text-[9px] font-black uppercase tracking-widest opacity-60">{partner.availability}</span>
                                        </div>
                                    </div>
                                    {selectedMission && isOnline && !isBusy && (
                                        <button 
                                            className="h-9 px-4 rounded-xl bg-primary text-white font-black text-[9px] uppercase tracking-widest shadow-lg shadow-primary/20 active:scale-95 disabled:opacity-50 transition-all"
                                            onClick={() => handleManualAssign(partner.id)}
                                            disabled={isAssigning}
                                        >
                                            {isAssigning ? '...' : 'ASSIGN'}
                                        </button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </aside>
            </main>

            <Dialog open={!!selectedMission} onOpenChange={(open) => !open && setSelectedMission(null)}>
                <DialogContent className="max-w-xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <ShieldCheck className="text-primary size-6 animate-pulse" /> Mission Intel
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Audit and Manual Dispatch Protocol</DialogDescription>
                    </DialogHeader>
                    
                    {selectedMission && (
                        <div className="p-8 space-y-8">
                            <div className="grid grid-cols-2 gap-6">
                                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner">
                                    <span className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40">Value Node</span>
                                    <p className="text-2xl md:text-3xl font-black text-primary tracking-tighter mt-2 leading-none">₣{(selectedMission.fare || selectedMission.price || selectedMission.totalAmount || 0).toLocaleString()}</p>
                                </div>
                                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner">
                                    <span className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40">Mission Vertical</span>
                                    <p className="text-2xl md:text-3xl font-black text-foreground tracking-tighter mt-2 uppercase leading-none">{selectedMission.type}</p>
                                </div>
                            </div>

                            <div className="space-y-6 relative pl-2">
                                <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border"></div>
                                <div className="flex items-start gap-5 relative z-10">
                                    <div className="size-3 rounded-full bg-primary ring-4 ring-background shadow-lg"></div>
                                    <div className="min-w-0">
                                        <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Pick Up Hub</span>
                                        <p className="text-sm font-bold uppercase truncate text-foreground">{selectedMission.pickupLocation || 'Verified Kitchen'}</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-5 relative z-10">
                                    <div className="size-3 rounded-none rotate-45 bg-foreground ring-4 ring-background"></div>
                                    <div className="min-w-0">
                                        <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Destination Hub</span>
                                        <p className="text-sm font-bold uppercase truncate text-foreground">{selectedMission.dropoffLocation}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-col gap-4 text-center pt-4">
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60 leading-relaxed px-10">
                                    Select an available partner from the grid panel to force a manual mission pairing. Node AM-04 audit trail active.
                                </p>
                                <Button variant="ghost" onClick={() => setSelectedMission(null)} className="h-14 rounded-2xl font-black uppercase tracking-widest text-[10px]">Close Manifest</Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
