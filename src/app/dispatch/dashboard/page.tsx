'use client';

/**
 * @fileOverview EataLyft Dispatch Control Center.
 * Enterprise-grade 3-column operational dashboard for logistics oversight.
 * Synchronized with live Grid Presence and Mission Manifests.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { collection, query, where, orderBy, limit, doc, addDoc, serverTimestamp, getDoc } from 'firebase/firestore';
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
    Activity as ActivityIcon,
    Truck,
    MoreVertical,
    Clock,
    CheckCircle2,
    MessageCircle,
    Star,
    ShieldCheck,
    ShieldAlert
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { useRtdbPresence } from '@/hooks/use-rtdb-presence';
import { GoogleMap, useLoadScript, MarkerF } from '@react-google-maps/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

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

    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
        libraries,
    });

    // 1. Mission Manifest Nodes
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', 'in', ['searching', 'matched', 'in_progress']), limit(20)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), where('status', 'in', ['requested', 'assigned', 'pickup', 'in_transit']), limit(20)) : null, [firestore]);
    const foodQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'ready', 'out_for_delivery']), limit(20)) : null, [firestore]);

    const { data: rides, isLoading: ridesLoading } = useCollection<any>(ridesQuery);
    const { data: parcels, isLoading: parcelsLoading } = useCollection<any>(parcelsQuery);
    const { data: food, isLoading: foodLoading } = useCollection<any>(foodQuery);

    // 2. Workforce Nodes
    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);

    const { data: drivers, isLoading: driversLoading } = useCollection<Partner>(driversQuery);
    const { data: agents, isLoading: agentsLoading } = useCollection<Partner>(agentsQuery);

    const missionPool: Mission[] = useMemo(() => {
        const pool: Mission[] = [
            ...(rides?.filter(r => r.id !== '_init').map(r => ({ ...r, type: 'ride', pickupLocation: r.pickupAddress, dropoffLocation: r.dropoffAddress })) || []),
            ...(parcels?.filter(p => p.id !== '_init').map(p => ({ ...p, type: 'parcel' })) || []),
            ...(food?.filter(f => f.id !== '_init').map(f => ({ ...f, type: 'food', pickupLocation: 'Verified Kitchen', dropoffLocation: f.deliveryAddress || 'Client Node', price: f.totalAmount })) || [])
        ];
        return pool.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    }, [rides, parcels, food]);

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
            const endpoint = selectedMission.type === 'ride' ? '/api/rides/accept' : `/api/services/${selectedMission.type}/admin-assign`;
            const token = await user.getIdToken();
            
            const payload = selectedMission.type === 'ride' 
                ? { rideId: selectedMission.id, driverId: partnerId }
                : { [`${selectedMission.type}Id`]: selectedMission.id, agentId: partnerId };

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                await addDoc(collection(firestore, 'dispatch_logs'), {
                    missionId: selectedMission.id,
                    action: 'manual_assignment',
                    dispatchId: user.uid,
                    partnerId: partnerId,
                    timestamp: serverTimestamp()
                });
                toast({ title: "Mission Synchronized", description: "Manual assignment successful." });
                setSelectedMission(null);
            } else {
                const err = await res.json();
                throw new Error(err.error || "Assignment handshake rejected.");
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Dispatch Error", description: e.message });
        } finally {
            setIsAssigning(false);
        }
    };

    const isDataLoading = ridesLoading || parcelsLoading || foodLoading || driversLoading || agentsLoading;

    if (isDataLoading || !isLoaded) return <LoadingSpinner />;

    return (
        <div className="flex flex-col h-screen overflow-hidden bg-background">
            {/* Enterprise Header */}
            <header className="h-20 bg-card border-b border-border/50 px-8 flex items-center justify-between shrink-0 z-50 shadow-sm">
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                            <Zap className="text-white size-6" />
                        </div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter">Command Deck</h1>
                    </div>
                    <div className="h-8 w-px bg-border/50"></div>
                    <div className="flex items-center gap-6">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-primary uppercase tracking-[0.2em]">Active Manifests</span>
                            <span className="text-lg font-black leading-none">{missionPool.length}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[9px] font-black text-green-500 uppercase tracking-[0.2em]">Live Workforce</span>
                            <span className="text-lg font-black leading-none">{partnersPool.filter(p => presence[p.role]?.[p.id]?.state === 'online').length}</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input className="h-11 pl-11 rounded-xl bg-secondary/50 border-none shadow-inner text-xs font-bold uppercase" placeholder="Search grid indices..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                    </div>
                    <Button variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 hover:bg-secondary">
                        <Bell size={20} />
                        <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full animate-pulse border-2 border-background"></span>
                    </Button>
                </div>
            </header>

            {/* Main 3-Column Lifecycle */}
            <main className="flex-1 flex overflow-hidden">
                
                {/* Column 1: Mission Manifest */}
                <aside className="w-96 bg-secondary/10 border-r border-border/50 flex flex-col shrink-0">
                    <div className="p-6 border-b border-border/50 bg-background/50 backdrop-blur-sm">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground flex items-center gap-2">
                            <ActivityIcon size={14} className="text-primary" /> Active Registry
                        </h3>
                    </div>
                    <div className="flex-1 overflow-y-auto no-scrollbar">
                        {missionPool.map(mission => (
                            <div 
                                key={mission.id}
                                onClick={() => setSelectedMission(mission)}
                                className={cn(
                                    "p-6 border-b border-border/10 transition-all duration-500 cursor-pointer relative group",
                                    selectedMission?.id === mission.id ? "bg-primary/5 border-l-4 border-l-primary" : "hover:bg-secondary/30 border-l-4 border-l-transparent"
                                )}
                            >
                                <div className="flex justify-between items-start mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className={cn(
                                            "size-10 rounded-xl flex items-center justify-center transition-all",
                                            mission.type === 'ride' ? "bg-primary/10 text-primary" : (mission.type === 'food' ? "bg-green-500/10 text-green-600" : "bg-orange-500/10 text-orange-600")
                                        )}>
                                            {mission.type === 'ride' ? <Car size={20} /> : (mission.type === 'food' ? <Utensils size={20} /> : <Package size={20} />)}
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black uppercase tracking-tighter text-foreground leading-none">{mission.type} MISSION</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase mt-1">Ref: #{mission.id.substring(0,8)}</span>
                                        </div>
                                    </div>
                                    <Badge variant="outline" className="text-[8px] font-black uppercase h-5 px-2">{mission.status}</Badge>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <div className="size-1.5 rounded-full bg-border shrink-0"></div>
                                        <p className="text-[10px] font-bold text-muted-foreground truncate uppercase">{mission.pickupLocation || 'Grid Node'}</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="size-1.5 rounded-full bg-primary shrink-0"></div>
                                        <p className="text-[10px] font-black text-foreground truncate uppercase">{mission.dropoffLocation}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </aside>

                {/* Column 2: Geospatial Radar */}
                <section className="flex-1 relative bg-secondary/5">
                    <div className="absolute inset-0 z-0">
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
                    </div>
                    <div className="absolute top-6 left-6 z-10 flex gap-2">
                        <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-border/50 text-foreground font-black uppercase tracking-[0.3em] text-[10px] px-4 py-2 shadow-2xl">
                            <NavigationIcon size={12} className="mr-2 text-primary" /> Grid Authority Sync
                        </Badge>
                    </div>
                </section>

                {/* Column 3: Partner Control */}
                <aside className="w-96 bg-secondary/10 border-l border-border/50 flex flex-col shrink-0">
                    <div className="p-6 border-b border-border/50 bg-background/50 backdrop-blur-sm">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground flex items-center gap-2">
                            <Users size={14} className="text-primary" /> Live Workforce
                        </h3>
                    </div>
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {partnersPool.map(partner => {
                            const isOnline = presence[partner.role]?.[partner.id]?.state === 'online';
                            return (
                                <div key={partner.id} className={cn("p-6 flex items-center gap-4 transition-all group hover:bg-secondary/20", !isOnline && "opacity-40 grayscale")}>
                                    <div className="relative">
                                        <Avatar className="size-12 rounded-2xl border-2 border-border/50 shadow-sm">
                                            <AvatarImage src={partner.photoUrl} className="object-cover" />
                                            <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{partner.firstName[0]}</AvatarFallback>
                                        </Avatar>
                                        {isOnline && <div className="absolute -bottom-1 -right-1 size-4 bg-green-500 rounded-full border-2 border-background"></div>}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-start">
                                            <h4 className="font-black text-sm uppercase tracking-tighter text-foreground truncate">{partner.firstName} {partner.lastName}</h4>
                                            <Badge variant="outline" className="text-[7px] h-4 font-black uppercase border-none bg-primary/10 text-primary px-1.5">{partner.role}</Badge>
                                        </div>
                                        <div className="flex items-center gap-2 mt-1.5">
                                            <div className={cn("size-1.5 rounded-full", partner.availability === 'available' ? 'bg-green-500' : 'bg-orange-500')}></div>
                                            <span className="text-[9px] font-black uppercase tracking-widest opacity-60">{partner.availability}</span>
                                        </div>
                                    </div>
                                    {selectedMission && isOnline && partner.availability === 'available' && (
                                        <button 
                                            className="h-8 px-3 rounded-xl bg-primary text-white font-black text-[8px] uppercase tracking-widest shadow-lg active:scale-95 disabled:opacity-50"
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

            {/* Mission Audit Dialog */}
            <Dialog open={!!selectedMission} onOpenChange={(open) => !open && setSelectedMission(null)}>
                <DialogContent className="max-w-xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <ShieldCheck className="text-primary size-6 animate-pulse" /> Mission Intel
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Audit and manual dispatch terminal</DialogDescription>
                    </DialogHeader>
                    
                    {selectedMission && (
                        <div className="p-8 space-y-8">
                            <div className="grid grid-cols-2 gap-6">
                                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50">
                                    <span className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40">Value Node</span>
                                    <p className="text-3xl font-black text-primary tracking-tighter mt-2 leading-none">₣{(selectedMission.fare || selectedMission.price || selectedMission.totalAmount || 0).toLocaleString()}</p>
                                </div>
                                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50">
                                    <span className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40">Mission Vertical</span>
                                    <p className="text-3xl font-black text-foreground tracking-tighter mt-2 uppercase leading-none">{selectedMission.type}</p>
                                </div>
                            </div>

                            <div className="space-y-6 relative pl-2">
                                <div className="absolute left-[11px] top-3 bottom-3 w-px border-l-2 border-dashed border-border/50"></div>
                                <div className="flex items-start gap-5 relative z-10">
                                    <div className="size-3 rounded-full bg-primary ring-4 ring-background shadow-lg"></div>
                                    <div className="min-w-0">
                                        <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Pick Up Point</span>
                                        <p className="text-sm font-bold uppercase truncate text-foreground">{selectedMission.pickupLocation || 'Verified Hub'}</p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-5 relative z-10">
                                    <div className="size-3 rounded-none rotate-45 bg-foreground ring-4 ring-background"></div>
                                    <div className="min-w-0">
                                        <span className="text-[9px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Destination Node</span>
                                        <p className="text-sm font-bold uppercase truncate text-foreground">{selectedMission.dropoffLocation}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-4 flex flex-col gap-4 text-center">
                                <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">To manually dispatch, select an available partner from the grid panel.</p>
                                <Button variant="ghost" onClick={() => setSelectedMission(null)} className="h-14 rounded-2xl font-black uppercase tracking-widest text-xs">Close Manifest</Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
