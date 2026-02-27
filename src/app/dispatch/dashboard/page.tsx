'use client';

/**
 * @fileOverview EataLyft Dispatch Command Hub (Enterprise Grade).
 * Aggregates all mission verticals: Rides, Food, Parcels, FixHub, and LyftCare.
 * Implements a tri-tier priority ranking and a persistent auditory radar.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import { getDatabase } from 'firebase/database';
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
    Star,
    ShieldCheck,
    Map as MapIcon,
    X,
    List,
    Wrench,
    Baby,
    CircleDot,
    ShieldAlert,
    Volume2,
    VolumeX
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { GoogleMap, useLoadScript, MarkerF } from '@react-google-maps/api';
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
    type: 'ride' | 'food' | 'parcel' | 'handyman' | 'nanny';
    status: string;
    userId: string;
    driverId?: string;
    agentId?: string;
    partnerId?: string;
    handymanId?: string;
    nannyId?: string;
    pickupLocation: string;
    dropoffLocation: string;
    pickupCoords?: { latitude?: number; longitude?: number; lat?: number; lng?: number };
    dropoffCoords?: { latitude?: number; longitude?: number; lat?: number; lng?: number };
    value: number;
    createdAt: any;
};

type Partner = {
    id: string;
    firstName: string;
    lastName: string;
    role: 'driver' | 'agent' | 'handyman' | 'nanny';
    isOnline: boolean;
    availability: string;
    photoUrl?: string;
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
    const [isMuted, setIsMuted] = useState(false);

    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });

    // --- MISSION MANIFESTS (ALL VERTICALS) ---
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', 'in', ['searching', 'matched', 'driver_arriving', 'in_progress']), limit(50)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), where('status', 'in', ['requested', 'assigned', 'pickup', 'in_transit']), limit(50)) : null, [firestore]);
    const foodQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'ready', 'out_for_delivery']), limit(50)) : null, [firestore]);
    const handymanQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'handyman_jobs'), where('status', 'in', ['requested', 'accepted', 'in_progress']), limit(50)) : null, [firestore]);
    const nannyQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'nanny_jobs'), where('status', 'in', ['requested', 'accepted', 'in_progress']), limit(50)) : null, [firestore]);

    const { data: rides, isLoading: ridesLoading } = useCollection<any>(ridesQuery);
    const { data: parcels, isLoading: parcelsLoading } = useCollection<any>(parcelsQuery);
    const { data: food, isLoading: foodLoading } = useCollection<any>(foodQuery);
    const { data: handyman, isLoading: handymanLoading } = useCollection<any>(handymanQuery);
    const { data: nanny, isLoading: nannyLoading } = useCollection<any>(nannyQuery);

    // --- WORKFORCE REGISTRY ---
    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);

    const { data: drivers, isLoading: driversLoading } = useCollection<Partner>(driversQuery);
    const { data: agents, isLoading: agentsLoading } = useCollection<Partner>(agentsQuery);

    // --- MISSION POOL AGGREGATION & RANKING ---
    const missionPool: Mission[] = useMemo(() => {
        const pool: Mission[] = [
            ...(rides?.filter(r => r.id !== '_init').map(r => ({ ...r, type: 'ride', pickupLocation: r.pickupAddress, dropoffLocation: r.dropoffAddress, value: r.fare })) || []),
            ...(parcels?.filter(p => p.id !== '_init').map(p => ({ ...p, type: 'parcel', value: p.price })) || []),
            ...(food?.filter(f => f.id !== '_init').map(f => ({ ...f, type: 'food', pickupLocation: 'Kitchen Hub', dropoffLocation: f.deliveryAddress || 'Client', value: f.totalAmount, createdAt: f.orderDate })) || []),
            ...(handyman?.filter(h => h.id !== '_init').map(h => ({ ...h, type: 'handyman', pickupLocation: h.address, dropoffLocation: 'Technical Site', value: h.estimatedCost })) || []),
            ...(nanny?.filter(n => n.id !== '_init').map(n => ({ ...n, type: 'nanny', pickupLocation: n.address, dropoffLocation: 'Family Hub', value: n.totalCost })) || [])
        ];

        // Tiered Status Ranking: Unassigned -> Active -> Finalized
        const getTier = (status: string) => {
            const s = status.toLowerCase();
            if (['searching', 'requested', 'pending', 'ready'].includes(s)) return 1;
            if (['matched', 'preparing', 'out_for_delivery', 'accepted', 'in_progress'].includes(s)) return 2;
            return 3;
        };

        return pool.sort((a, b) => {
            const tierA = getTier(a.status);
            const tierB = getTier(b.status);
            if (tierA !== tierB) return tierA - tierB;
            return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
        });
    }, [rides, parcels, food, handyman, nanny]);

    const isDataLoading = ridesLoading || parcelsLoading || foodLoading || handymanLoading || nannyLoading || driversLoading || agentsLoading;

    // --- ENHANCED AUDITORY RADAR (REPEATING ALERT) ---
    const unassignedCount = useMemo(() => {
        return missionPool.filter(m => !m.driverId && !m.agentId && !m.partnerId && !m.handymanId && !m.nannyId).length;
    }, [missionPool]);

    useEffect(() => {
        if (!isMuted && unassignedCount > 0) {
            playNotificationSound();
            const interval = setInterval(() => {
                playNotificationSound();
            }, 5000); // Repeat every 5 seconds until assigned
            return () => clearInterval(interval);
        }
    }, [unassignedCount, isMuted]);

    const filteredMissions = useMemo(() => {
        let pool = missionPool;
        if (activeTab === 'unassigned') pool = pool.filter(m => !m.driverId && !m.agentId && !m.partnerId && !m.handymanId && !m.nannyId);
        if (activeTab === 'assigned') pool = pool.filter(m => !!m.driverId || !!m.agentId || !!m.partnerId || !!m.handymanId || !!m.nannyId);
        
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            pool = pool.filter(m => m.id.toLowerCase().includes(q) || m.type.includes(q) || m.pickupLocation?.toLowerCase().includes(q));
        }
        return pool;
    }, [missionPool, activeTab, searchQuery]);

    const partnersPool = useMemo(() => {
        return [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
        ];
    }, [drivers, agents]);

    const livePartners = partnersPool.filter(p => presence[p.role]?.[p.id]?.state === 'online');

    const handleExecuteDispatch = async (partnerId: string) => {
        if (!selectedMission || !firestore || !user) return;
        setIsAssigning(true);
        try {
            const result = await adminAssignMissionAction({
                missionId: selectedMission.id,
                missionType: selectedMission.type as any,
                partnerId: partnerId
            });

            if (result.success) {
                toast({ title: "Authority Dispatched", description: `Mission synced with partner node.` });
                setSelectedMission(null);
            } else throw new Error(result.error);
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Dispatch Error", description: e.message });
        } finally {
            setIsAssigning(false);
        }
    };

    if (isDataLoading || !isLoaded) return <LoadingSpinner />;

    return (
        <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground font-display selection:bg-primary selection:text-white">
            <header className="h-20 bg-card border-b border-border/50 px-8 flex items-center justify-between shrink-0 z-50">
                <div className="flex items-center gap-10">
                    <div className="flex items-center gap-3">
                        <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                            <Zap className="text-white size-6" />
                        </div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">Command Hub</h1>
                    </div>
                    
                    <div className="hidden lg:flex items-center gap-10 border-l border-border/50 pl-10">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em]">Manifests</span>
                            <span className="text-xl font-black leading-none mt-1">{missionPool.length}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-green-500 uppercase tracking-[0.3em]">Live Grid</span>
                            <span className="text-xl font-black leading-none mt-1">{livePartners.length}</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input className="h-11 pl-11 rounded-xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20" placeholder="Search Global Indices..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                    </div>
                    
                    <Button variant="ghost" size="icon" onClick={() => setIsMuted(!isMuted)} className={cn("size-11 rounded-2xl transition-all", isMuted ? "bg-secondary text-muted-foreground" : "bg-primary/10 text-primary border border-primary/20 animate-bounce")}>
                        {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
                    </Button>

                    <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                        <Bell size={20} />
                        {unassignedCount > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background"></span>}
                    </Button>
                </div>
            </header>

            <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                {/* Mobile Navigation Hub */}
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
                                "flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                                viewMode === mode.id ? "bg-primary text-white shadow-lg" : "text-muted-foreground"
                            )}
                        >
                            <mode.icon size={14} />
                            {mode.label}
                        </button>
                    ))}
                </div>

                <aside className={cn(
                    "w-full lg:w-[400px] bg-card border-r border-border/50 flex flex-col shrink-0 transition-all",
                    viewMode !== 'list' && "hidden lg:flex"
                )}>
                    <div className="p-6 space-y-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-black uppercase tracking-[0.2em] text-foreground">Mission Queue</h3>
                            {unassignedCount > 0 && <Badge className="bg-primary text-white border-none text-[8px] font-black uppercase animate-pulse">{unassignedCount} PRIORITY</Badge>}
                        </div>
                        <div className="flex p-1 bg-secondary/50 rounded-xl gap-1">
                            {['all', 'unassigned', 'assigned'].map(tab => (
                                <button key={tab} onClick={() => setActiveTab(tab)} className={cn("flex-1 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all", activeTab === tab ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:bg-background/50")}>{tab}</button>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto no-scrollbar border-t border-border/10 divide-y divide-border/10">
                        {filteredMissions.map(mission => {
                            const dateVal = mission.createdAt?.toDate ? mission.createdAt.toDate() : new Date();
                            const iconMap = { ride: Car, food: Utensils, parcel: Package, handyman: Wrench, nanny: Baby };
                            const Icon = iconMap[mission.type] || Activity;
                            const isUnassigned = !mission.driverId && !mission.agentId && !mission.partnerId && !mission.handymanId && !mission.nannyId;
                            
                            return (
                                <div key={mission.id} onClick={() => setSelectedMission(mission)} className={cn("p-6 cursor-pointer transition-all relative group", selectedMission?.id === mission.id ? "bg-primary/5 border-l-4 border-primary" : "hover:bg-secondary/30 border-l-4 border-transparent")}>
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex items-center gap-3">
                                            <div className={cn("size-10 rounded-xl flex items-center justify-center shadow-sm", isUnassigned ? "bg-primary/10 text-primary border border-primary/20" : "bg-secondary text-muted-foreground")}><Icon size={20} /></div>
                                            <div>
                                                <p className="font-black text-sm uppercase tracking-tighter text-foreground">{mission.type} MISSION</p>
                                                <p className="text-[8px] font-bold text-muted-foreground uppercase mt-1">Ref: #{mission.id.substring(0,8).toUpperCase()}</p>
                                            </div>
                                        </div>
                                        <Badge variant="outline" className={cn("text-[8px] font-black uppercase h-5 px-2", isUnassigned && "border-primary text-primary animate-pulse")}>{mission.status.replace('_', ' ')}</Badge>
                                    </div>
                                    <div className="space-y-3 mb-4 relative pl-2">
                                        <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border/50"></div>
                                        <div className="flex items-center gap-3 relative z-10"><div className="size-1.5 rounded-full bg-border shrink-0"></div><p className="text-[10px] font-bold text-muted-foreground truncate uppercase">{mission.pickupLocation || 'Verified Hub'}</p></div>
                                        <div className="flex items-center gap-3 relative z-10"><div className={cn("size-1.5 rounded-full shrink-0", isUnassigned ? "bg-primary animate-pulse" : "bg-foreground")}></div><p className="text-[10px] font-black text-foreground truncate uppercase">{mission.dropoffLocation}</p></div>
                                    </div>
                                    <div className="flex items-center justify-between pt-4 border-t border-border/10">
                                        <span className="text-sm font-black text-foreground">₣{(mission.value || 0).toLocaleString()}</span>
                                        <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-40">{formatDistanceToNow(dateVal, { addSuffix: true })}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </aside>

                <section className={cn(
                    "flex-1 relative bg-secondary/5 overflow-hidden transition-all",
                    viewMode !== 'map' && "hidden lg:block"
                )}>
                    <GoogleMap mapContainerStyle={mapContainerStyle} center={defaultCenter} zoom={13} options={{ disableDefaultUI: true, styles: darkMapStyle }}>
                        {livePartners.map(p => {
                            const lat = p.location?.latitude;
                            const lng = p.location?.longitude;
                            if (!lat || !lng) return null;
                            return <MarkerF key={p.id} position={{ lat, lng }} icon={{ url: p.role === 'driver' ? '/car-icon.svg' : '/bike-icon.svg', scaledSize: new window.google.maps.Size(36, 36) }} />;
                        })}
                        {filteredMissions.map(m => {
                            const pLat = m.pickupCoords?.latitude || m.pickupCoords?.lat;
                            const pLng = m.pickupCoords?.longitude || m.pickupCoords?.lng;
                            const dLat = m.dropoffCoords?.latitude || m.dropoffCoords?.lat;
                            const dLng = m.dropoffCoords?.longitude || m.dropoffCoords?.lng;
                            return (
                                <React.Fragment key={m.id}>
                                    {pLat && pLng && <MarkerF position={{ lat: pLat, lng: pLng }} icon={{ url: '/home-pin.svg', scaledSize: new window.google.maps.Size(32, 32) }} />}
                                    {dLat && dLng && <MarkerF position={{ lat: dLat, lng: dLng }} icon={{ url: '/location-pin.svg', scaledSize: new window.google.maps.Size(32, 32) }} />}
                                </React.Fragment>
                            )
                        })}
                    </GoogleMap>
                    <div className="absolute top-6 left-6 z-10 flex gap-2">
                        <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-border/50 text-foreground font-black uppercase tracking-[0.3em] text-[10px] px-4 py-2 shadow-2xl">
                            <NavigationIcon size={12} className="mr-2 text-primary" /> Authority Sync Node
                        </Badge>
                        <Badge className="bg-green-500 text-white border-none font-black text-[9px] uppercase px-3 py-2 animate-pulse shadow-xl">LIVE HUB</Badge>
                    </div>
                </section>

                <aside className={cn(
                    "w-full lg:w-[360px] bg-card border-l border-border/50 flex flex-col shrink-0 transition-all",
                    viewMode !== 'partners' && "hidden lg:flex"
                )}>
                    <div className="p-6 border-b border-border/50 flex items-center justify-between">
                        <h3 className="text-sm font-black uppercase tracking-[0.2em] text-foreground flex items-center gap-2"><Users size={16} className="text-primary" /> Fleet Registry</h3>
                        <Badge className="bg-primary/10 text-primary border-none text-[8px] font-black uppercase">{livePartners.length} Online</Badge>
                    </div>
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {partnersPool.map(partner => {
                            const isOnline = presence[partner.role]?.[partner.id]?.state === 'online';
                            const isBusy = partner.availability !== 'available';
                            return (
                                <div key={partner.id} className={cn("p-6 flex items-center gap-4 transition-all group hover:bg-secondary/30", !isOnline && "opacity-40 grayscale")}>
                                    <div className="relative shrink-0">
                                        <Avatar className="size-12 rounded-2xl border-2 border-border/50 group-hover:border-primary/30 transition-all shadow-sm"><AvatarImage src={partner.photoUrl} className="object-cover" /><AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{partner.firstName[0]}</AvatarFallback></Avatar>
                                        {isOnline && <div className="absolute -bottom-1 -right-1 size-4 bg-green-500 rounded-full border-2 border-background shadow-lg"></div>}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-black text-sm uppercase tracking-tighter text-foreground truncate">{partner.firstName} {partner.lastName}</h4>
                                        <div className="flex items-center gap-2 mt-1.5"><div className={cn("size-1.5 rounded-full", !isBusy ? 'bg-green-500' : 'bg-orange-500')}></div><span className="text-[9px] font-black uppercase tracking-widest opacity-60">{partner.role} • {partner.availability}</span></div>
                                    </div>
                                    {selectedMission && isOnline && !isBusy && (
                                        <Button size="sm" className="h-8 px-3 rounded-lg font-black text-[8px] uppercase bg-primary hover:bg-red-600 shadow-lg" onClick={() => handleExecuteDispatch(partner.id)} disabled={isAssigning}>ASSIGN</Button>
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
                            <ShieldCheck className="text-primary size-6 animate-pulse" /> Mission manifest
                        </DialogTitle>
                        <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Administrative Audit and Manual Dispatch Overide</DialogDescription>
                    </DialogHeader>
                    {selectedMission && (
                        <div className="p-8 space-y-8">
                            <div className="grid grid-cols-2 gap-6">
                                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner"><span className="text-[10px] font-black uppercase opacity-40">Value Node</span><p className="text-3xl font-black text-primary tracking-tighter mt-2 leading-none">₣{(selectedMission.value || 0).toLocaleString()}</p></div>
                                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 shadow-inner"><span className="text-[10px] font-black uppercase opacity-40">Vertical</span><p className="text-3xl font-black text-foreground tracking-tighter mt-2 uppercase leading-none">{selectedMission.type}</p></div>
                            </div>
                            <div className="space-y-6 relative pl-2">
                                <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border"></div>
                                <div className="flex items-start gap-5 relative z-10"><div className="size-3 rounded-full bg-primary ring-4 ring-background shadow-lg"></div><div className="min-w-0"><span className="text-[9px] font-black uppercase text-muted-foreground block mb-1">Pick Up Point</span><p className="text-sm font-bold uppercase truncate text-foreground">{selectedMission.pickupLocation || 'Verified Hub'}</p></div></div>
                                <div className="flex items-start gap-5 relative z-10"><div className="size-3 rounded-none rotate-45 bg-foreground ring-4 ring-background"></div><div className="min-w-0"><span className="text-[9px] font-black uppercase text-muted-foreground block mb-1">Target Destination</span><p className="text-sm font-bold uppercase truncate text-foreground">{selectedMission.dropoffLocation}</p></div></div>
                            </div>
                            <p className="text-[10px] font-bold text-center text-muted-foreground uppercase px-10">Select an available partner from the grid registry to execute a manual assignment protocol. This will atomically update the mission state.</p>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
