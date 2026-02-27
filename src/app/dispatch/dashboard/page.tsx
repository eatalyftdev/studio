'use client';

/**
 * @fileOverview EataLyft Dispatch Command Hub (Enterprise Grade).
 * High-fidelity real-time mission management terminal.
 * Powered by RTDB for zero-latency manifest sync and Firestore for persistence.
 * Aggregates all verticals: Rides, Food, Parcels, FixHub, and LyftCare.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { getDatabase, ref, onValue, off } from 'firebase/database';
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
    VolumeX,
    Maximize,
    Smartphone,
    Plus,
    Minus,
    LocateFixed,
    Loader2,
    Info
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
    const firebaseApp = useFirebaseApp();
    const rtdb = firebaseApp ? getDatabase(firebaseApp) : null;
    const { toast } = useToast();
    const presence = useRtdbPresence();
    
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
    const [isAssigning, setIsAssigning] = useState(false);
    const [activeTab, setActiveTab] = useState<'all' | 'unassigned' | 'assigned'>('all');
    const [viewMode, setViewMode] = useState<'list' | 'map' | 'partners'>('list');
    const [isMuted, setIsMuted] = useState(false);

    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });

    const mapRef = useRef<google.maps.Map | null>(null);

    // --- WORKFORCE REGISTRY (EXHAUSTIVE) ---
    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);
    const handymanQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'handymen')) : null, [firestore]);
    const nannyQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'nannies')) : null, [firestore]);

    const { data: drivers } = useCollection<Partner>(driversQuery);
    const { data: agents } = useCollection<Partner>(agentsQuery);
    const { data: handymen } = useCollection<Partner>(handymanQuery);
    const { data: nannies } = useCollection<Partner>(nannyQuery);

    // --- MISSION MANIFESTS (FIRESTORE) ---
    const ridesFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'), limit(50)) : null, [firestore]);
    const parcelsFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc'), limit(50)) : null, [firestore]);
    const foodFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), orderBy('orderDate', 'desc'), limit(50)) : null, [firestore]);
    const hJobFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'handyman_jobs'), orderBy('scheduledAt', 'desc'), limit(50)) : null, [firestore]);
    const nJobFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'nanny_jobs'), orderBy('scheduledAt', 'desc'), limit(50)) : null, [firestore]);

    const { data: ridesData } = useCollection<any>(ridesFS);
    const { data: parcelsData } = useCollection<any>(parcelsFS);
    const { data: foodData } = useCollection<any>(foodFS);
    const { data: hJobsData } = useCollection<any>(hJobFS);
    const { data: nJobsData } = useCollection<any>(nJobFS);

    // --- REAL-TIME MISSION SYNC (RTDB) ---
    const [rtdbMissions, setRtdbMissions] = useState<any[]>([]);

    useEffect(() => {
        if (!rtdb) return;
        const pendingRef = ref(rtdb, 'pending_missions');
        const callback = (snapshot: any) => {
            if (snapshot.exists()) {
                const data = snapshot.val();
                setRtdbMissions(Object.entries(data).map(([id, val]: any) => ({ id, ...val })));
            } else {
                setRtdbMissions([]);
            }
        };
        onValue(pendingRef, callback);
        return () => off(pendingRef, 'value', callback);
    }, [rtdb]);

    // --- MISSION POOL AGGREGATION ---
    const missionPool: Mission[] = useMemo(() => {
        const pool: Mission[] = [
            ...(ridesData?.filter(r => r.id !== '_init').map(r => ({ ...r, type: 'ride', pickupLocation: r.pickupAddress, dropoffLocation: r.dropoffAddress, value: r.fare })) || []),
            ...(parcelsData?.filter(p => p.id !== '_init').map(p => ({ ...p, type: 'parcel', value: p.price })) || []),
            ...(foodData?.filter(f => f.id !== '_init').map(f => ({ ...f, type: 'food', pickupLocation: 'Kitchen Hub', dropoffLocation: f.deliveryAddress || 'Client', value: f.totalAmount, createdAt: f.orderDate })) || []),
            ...(hJobsData?.filter(h => h.id !== '_init').map(h => ({ ...h, type: 'handyman', pickupLocation: h.address, dropoffLocation: 'Technical Site', value: h.estimatedCost })) || []),
            ...(nJobsData?.filter(n => n.id !== '_init').map(n => ({ ...n, type: 'nanny', pickupLocation: n.address, dropoffLocation: 'Family Hub', value: n.totalCost })) || [])
        ];

        return pool.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    }, [ridesData, parcelsData, foodData, hJobsData, nJobsData]);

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

    const unassignedCount = useMemo(() => {
        return missionPool.filter(m => !m.driverId && !m.agentId && !m.partnerId && !m.handymanId && !m.nannyId).length;
    }, [missionPool]);

    // --- AUDITORY RADAR ---
    useEffect(() => {
        if (!isMuted && unassignedCount > 0) {
            playNotificationSound();
            const interval = setInterval(() => playNotificationSound(), 5000);
            return () => clearInterval(interval);
        }
    }, [unassignedCount, isMuted]);

    const partnersPool = useMemo(() => {
        return [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || []),
            ...(handymen?.filter(h => h.id !== '_init').map(h => ({ ...h, role: 'handyman' as const })) || []),
            ...(nannies?.filter(n => n.id !== '_init').map(n => ({ ...n, role: 'nanny' as const })) || [])
        ];
    }, [drivers, agents, handymen, nannies]);

    const livePartners = partnersPool.filter(p => presence[p.role]?.[p.id]?.state === 'online');

    const handleExecuteDispatch = async (partner: Partner) => {
        if (!selectedMission || !firestore || !user) return;
        setIsAssigning(true);
        try {
            const result = await adminAssignMissionAction({
                missionId: selectedMission.id,
                missionType: selectedMission.type as any,
                partnerId: partner.id
            });

            if (result.success) {
                toast({ title: "Authority Dispatched", description: `Mission synced with ${partner.firstName}.` });
                setSelectedMission(null);
            } else throw new Error(result.error);
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Dispatch Error", description: e.message });
        } finally {
            setIsAssigning(false);
        }
    };

    const mapOptionsMemo = useMemo(() => ({
        disableDefaultUI: true,
        styles: darkMapStyle,
    }), []);

    return (
        <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground font-display selection:bg-primary selection:text-white">
            
            {/* Enterprise Header */}
            <header className="h-24 bg-white border-b border-border/50 px-8 flex items-center justify-between shrink-0 z-50">
                <div className="flex items-center gap-12">
                    <div className="flex items-center gap-4 group">
                        <div className="size-14 bg-primary rounded-2xl flex items-center justify-center shadow-xl shadow-primary/30 group-hover:rotate-6 transition-transform">
                            <Zap className="text-white size-8 fill-current" />
                        </div>
                        <div className="flex flex-col">
                            <h1 className="text-3xl font-black uppercase tracking-tighter leading-none">Command Hub</h1>
                            <div className="flex items-center gap-2 mt-2">
                                <div className="size-2 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>
                                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">System Operational</span>
                            </div>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-12 border-l border-border/50 pl-12 h-14">
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.4em]">Manifests</span>
                            <span className="text-4xl font-black leading-none mt-1 tracking-tighter">{missionPool.length}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black text-emerald-500 uppercase tracking-[0.4em]">Live Grid</span>
                            <span className="text-4xl font-black leading-none mt-1 tracking-tighter">{livePartners.length}</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-6">
                    <div className="relative group w-96">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-14 pl-14 rounded-2xl bg-secondary/50 border-none shadow-inner text-xs font-black uppercase tracking-widest focus-visible:ring-primary/20" 
                            placeholder="Filter Active Grid..." 
                            value={searchQuery} 
                            onChange={e => setSearchQuery(e.target.value)} 
                        />
                    </div>
                    
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" onClick={() => setIsMuted(!isMuted)} className={cn("size-12 rounded-2xl transition-all", isMuted ? "bg-secondary text-muted-foreground" : "bg-primary/10 text-primary border border-primary/20 animate-bounce")}>
                            {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
                        </Button>
                        <Button variant="ghost" size="icon" className="relative size-12 rounded-2xl bg-secondary/50 hover:bg-secondary">
                            <Bell size={24} />
                            {unassignedCount > 0 && <span className="absolute top-2.5 right-2.5 size-3 bg-primary rounded-full animate-pulse border-4 border-white shadow-lg"></span>}
                        </Button>
                    </div>
                </div>
            </header>

            <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                
                {/* Adaptive Viewport Logic: Tabbed UI for Mobile, Grid for Desktop */}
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
                                "flex-1 flex items-center justify-center gap-2 h-12 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                                viewMode === mode.id ? "bg-primary text-white shadow-lg" : "text-muted-foreground"
                            )}
                        >
                            <mode.icon size={16} />
                            {mode.label}
                        </button>
                    ))}
                </div>

                {/* Mission Manifest Side Node */}
                <aside className={cn(
                    "w-full lg:w-[450px] bg-white border-r border-border/50 flex flex-col shrink-0 transition-all",
                    viewMode !== 'list' && "hidden lg:flex"
                )}>
                    <div className="p-8 space-y-8">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xl font-black uppercase tracking-tighter text-foreground">Mission Queue</h3>
                            <Badge className="bg-primary/10 text-primary border-none text-[10px] font-black px-3 h-6 uppercase">{filteredMissions.length} Nodes</Badge>
                        </div>
                        
                        <div className="flex p-1.5 bg-secondary/30 rounded-[1.5rem] gap-1.5">
                            {[
                                { id: 'all', label: 'All' },
                                { id: 'unassigned', label: 'Unassigned' },
                                { id: 'assigned', label: 'Assigned' }
                            ].map(tab => (
                                <button 
                                    key={tab.id} 
                                    onClick={() => setActiveTab(tab.id as any)} 
                                    className={cn(
                                        "flex-1 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-500",
                                        activeTab === tab.id 
                                            ? "bg-white text-primary shadow-xl" 
                                            : "text-muted-foreground hover:bg-white/50"
                                    )}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto no-scrollbar border-t border-border/10 divide-y divide-border/10">
                        {filteredMissions.map(mission => {
                            const iconMap = { ride: Car, food: Utensils, parcel: Package, handyman: Wrench, nanny: Baby };
                            const Icon = iconMap[mission.type] || Activity;
                            const isUnassigned = !mission.driverId && !mission.agentId && !mission.partnerId && !mission.handymanId && !mission.nannyId;
                            
                            return (
                                <div key={mission.id} onClick={() => setSelectedMission(mission)} className={cn("p-8 cursor-pointer transition-all relative group", selectedMission?.id === mission.id ? "bg-primary/5 border-l-[6px] border-l-primary" : "hover:bg-secondary/30 border-l-[6px] border-l-transparent")}>
                                    <div className="flex justify-between items-start mb-6">
                                        <div className="flex items-center gap-4">
                                            <div className={cn("size-12 rounded-2xl flex items-center justify-center shadow-sm border transition-all duration-500 group-hover:scale-110", isUnassigned ? "bg-primary/10 text-primary border border-primary/20" : "bg-secondary text-muted-foreground")}>
                                                <Icon size={24} />
                                            </div>
                                            <div>
                                                <p className="font-black text-sm uppercase tracking-tight text-foreground">{mission.type} MISSION</p>
                                                <p className="text-[10px] font-black text-muted-foreground uppercase mt-1 opacity-40">REF: #{mission.id.substring(0,8).toUpperCase()}</p>
                                            </div>
                                        </div>
                                        <Badge variant="outline" className={cn("text-[9px] font-black uppercase h-6 px-3 border shadow-sm", isUnassigned ? "border-primary text-primary animate-pulse" : "border-border text-muted-foreground")}>
                                            {mission.status.replace('_', ' ')}
                                        </Badge>
                                    </div>
                                    
                                    <div className="space-y-4 mb-6 relative pl-3">
                                        <div className="absolute left-[13px] top-2 bottom-2 w-px border-l-2 border-dashed border-border/50"></div>
                                        <div className="flex items-center gap-4 relative z-10">
                                            <div className="size-2 rounded-full bg-border shrink-0 border-2 border-white"></div>
                                            <p className="text-[11px] font-bold text-muted-foreground truncate uppercase tracking-widest">{mission.pickupLocation || 'Verified Hub'}</p>
                                        </div>
                                        <div className="flex items-center gap-4 relative z-10">
                                            <div className={cn("size-2 rounded-full shrink-0 border-2 border-white shadow-lg", isUnassigned ? "bg-primary animate-pulse shadow-primary/40" : "bg-foreground")}></div>
                                            <p className="text-[11px] font-black text-foreground truncate uppercase tracking-tighter">{mission.dropoffLocation}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-6 border-t border-border/10">
                                        <div className="flex flex-col">
                                            <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40">Settle Value</span>
                                            <span className="text-lg font-black text-foreground tracking-tighter">₣{(mission.value || 0).toLocaleString()}</span>
                                        </div>
                                        <ChevronRight className="size-5 text-primary opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                                    </div>
                                </div>
                            );
                        })}
                        {filteredMissions.length === 0 && (
                            <div className="py-40 text-center opacity-20 grayscale flex flex-col items-center gap-6">
                                <ShieldAlert size={64} />
                                <p className="text-sm font-black uppercase tracking-[0.4em]">No manifests found</p>
                            </div>
                        )}
                    </div>
                </aside>

                {/* Tactical Radar Display */}
                <section className={cn(
                    "flex-1 relative bg-secondary/5 overflow-hidden transition-all",
                    viewMode !== 'map' && "hidden lg:block"
                )}>
                    {isLoaded ? (
                        <GoogleMap mapContainerStyle={mapContainerStyle} center={defaultCenter} zoom={13} options={mapOptionsMemo}>
                            {livePartners.map(p => {
                                const lat = p.location?.latitude;
                                const lng = p.location?.longitude;
                                if (!lat || !lng) return null;
                                const iconUrl = p.role === 'driver' ? '/car-icon.svg' : (p.role === 'agent' ? '/bike-icon.svg' : '/user-icon.svg');
                                return <MarkerF key={p.id} position={{ lat, lng }} icon={{ url: iconUrl, scaledSize: new window.google.maps.Size(36, 36) }} />;
                            })}
                        </GoogleMap>
                    ) : <div className="size-full bg-secondary/20 flex items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}
                    
                    <div className="absolute top-8 left-8 z-10 flex flex-wrap gap-3">
                        <Badge variant="outline" className="bg-white/90 backdrop-blur-xl border-border/50 text-foreground font-black uppercase tracking-[0.3em] text-[10px] px-5 h-12 shadow-2xl rounded-2xl">
                            <NavigationIcon size={14} className="mr-2 text-primary" /> Authority Sync Node Active
                        </Badge>
                        <Badge className="bg-green-500 text-white border-none font-black text-[9px] uppercase px-4 h-12 animate-pulse shadow-xl rounded-2xl">
                            GRID LIVE
                        </Badge>
                    </div>

                    <div className="absolute bottom-8 right-8 z-10 flex flex-col gap-3">
                        <button onClick={() => mapRef.current?.setZoom((mapRef.current?.getZoom() || 13) + 1)} className="size-14 rounded-2xl bg-white shadow-2xl flex items-center justify-center text-primary active:scale-90 transition-transform"><Plus size={24}/></button>
                        <button onClick={() => mapRef.current?.setZoom((mapRef.current?.getZoom() || 13) - 1)} className="size-14 rounded-2xl bg-white shadow-2xl flex items-center justify-center text-primary active:scale-90 transition-transform"><Minus size={24}/></button>
                        <button className="size-14 rounded-2xl bg-primary text-white shadow-2xl flex items-center justify-center active:scale-95 transition-all border-none"><LocateFixed size={24}/></button>
                    </div>
                </section>

                {/* Workforce Registry Panel */}
                <aside className={cn(
                    "w-full lg:w-[400px] bg-white border-l border-border/50 flex flex-col shrink-0 transition-all",
                    viewMode !== 'partners' && "hidden xl:flex"
                )}>
                    <div className="p-8 border-b border-border/50 space-y-6">
                        <div className="flex items-center justify-between">
                            <h3 className="text-xl font-black uppercase tracking-tighter text-foreground flex items-center gap-3">
                                <Users size={24} className="text-primary" /> Fleet Grid
                            </h3>
                            <Badge className="bg-emerald-500/10 text-emerald-600 border-none text-[10px] font-black uppercase px-3 h-6">{livePartners.length} Online</Badge>
                        </div>
                        <div className="relative group">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest" placeholder="Filter Workforce..." />
                        </div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {partnersPool.map(partner => {
                            const isOnline = presence[partner.role]?.[partner.id]?.state === 'online';
                            const isBusy = partner.availability !== 'available';
                            return (
                                <div key={partner.id} className={cn("p-8 flex items-center gap-5 transition-all group hover:bg-secondary/30 relative", !isOnline && "opacity-40 grayscale")}>
                                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <div className="relative shrink-0">
                                        <Avatar className="size-14 rounded-[1.5rem] border-2 border-border/50 group-hover:border-primary/30 transition-all shadow-xl">
                                            <AvatarImage src={partner.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-sm">{partner.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {isOnline && <div className="absolute -bottom-1 -right-1 size-5 bg-green-500 rounded-full border-4 border-white shadow-lg animate-pulse"></div>}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-black text-sm uppercase tracking-tighter text-foreground truncate group-hover:text-primary transition-colors">{partner.firstName} {partner.lastName}</h4>
                                        <div className="flex items-center gap-2 mt-2">
                                            <Badge variant="secondary" className="text-[8px] font-black uppercase h-4 px-1.5 border-none">{partner.role}</Badge>
                                            <div className="flex items-center gap-1.5">
                                                <div className={cn("size-1.5 rounded-full shadow-sm", !isBusy ? 'bg-green-500' : 'bg-orange-500')}></div>
                                                <span className="text-[9px] font-black uppercase tracking-widest opacity-60">{partner.availability}</span>
                                            </div>
                                        </div>
                                    </div>
                                    {selectedMission && isOnline && !isBusy && (
                                        <Button 
                                            size="sm" 
                                            className="h-10 px-5 rounded-xl font-black text-[9px] uppercase bg-primary hover:bg-red-600 shadow-xl shadow-primary/20 active:scale-95 transition-all group/btn" 
                                            onClick={() => handleExecuteDispatch(partner)} 
                                            disabled={isAssigning}
                                        >
                                            ASSIGN <ArrowRight size={12} className="ml-1.5 group-hover/btn:translate-x-1 transition-transform" />
                                        </Button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </aside>
            </main>

            {/* Mission Selection Intelligence Modal */}
            <Dialog open={!!selectedMission} onOpenChange={(open) => !open && setSelectedMission(null)}>
                <DialogContent className="max-w-xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-10 bg-secondary/30 border-b">
                        <DialogTitle className="text-3xl font-black uppercase tracking-tighter flex items-center gap-4 text-foreground">
                            <ShieldCheck size={32} className="text-primary animate-pulse" /> Mission manifest
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold uppercase tracking-widest mt-2">Administrative Audit and Manual Dispatch Overide</DialogDescription>
                    </DialogHeader>
                    {selectedMission && (
                        <div className="p-10 space-y-10">
                            <div className="grid grid-cols-2 gap-8">
                                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner group hover:bg-secondary/50 transition-all">
                                    <span className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40">Settlement Node</span>
                                    <p className="text-4xl font-black text-primary tracking-tighter mt-3 leading-none group-hover:scale-105 transition-transform">₣{(selectedMission.value || 0).toLocaleString()}</p>
                                </div>
                                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner group hover:bg-secondary/50 transition-all">
                                    <span className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40">Mission Type</span>
                                    <p className="text-4xl font-black text-foreground tracking-tighter mt-3 uppercase leading-none">{selectedMission.type}</p>
                                </div>
                            </div>
                            
                            <div className="space-y-8 relative pl-3">
                                <div className="absolute left-[13px] top-3 bottom-3 w-px border-l-2 border-dashed border-border"></div>
                                <div className="flex items-start gap-6 relative z-10">
                                    <div className="size-3.5 rounded-full bg-primary ring-4 ring-background shadow-xl shadow-primary/20 mt-1"></div>
                                    <div className="min-w-0 flex-1">
                                        <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-1.5 opacity-60">Pick Up Hub</span>
                                        <p className="text-base font-black uppercase tracking-tighter truncate text-foreground">{selectedMission.pickupLocation || 'Verified Kitchen Node'}</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-6 relative z-10">
                                    <div className="size-3.5 rounded-none rotate-45 bg-foreground ring-4 ring-background shadow-xl mt-1"></div>
                                    <div className="min-w-0 flex-1">
                                        <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-1.5 opacity-60">Target Destination</span>
                                        <p className="text-base font-black uppercase tracking-tighter truncate text-foreground">{selectedMission.dropoffLocation}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 rounded-[2.5rem] bg-primary/5 border border-primary/10 flex items-start gap-5">
                                <Info className="size-6 text-primary shrink-0 mt-0.5" />
                                <p className="text-[11px] font-bold text-muted-foreground uppercase leading-relaxed tracking-widest">
                                    Manual dispatch will atomically update the mission state across the global cluster. Selected partner must be online and available.
                                </p>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
