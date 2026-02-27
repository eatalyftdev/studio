
'use client';

/**
 * @fileOverview EataLyft Dispatch Command Hub (Enterprise Grade).
 * Aggregates all mission manifests with ranked priority.
 * Enforces assignment logic: Dispatch button only visible for unassigned active nodes.
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Activity, 
    Car, 
    Package, 
    Utensils, 
    Search, 
    Bell, 
    ChevronRight, 
    Clock, 
    CheckCircle2, 
    Wrench, 
    Baby, 
    ShieldCheck, 
    Volume2, 
    VolumeX,
    Receipt,
    X,
    ArrowRight,
    Zap,
    Info,
    Filter
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { adminAssignMissionAction } from '@/app/admin/admin-actions';
import { playNotificationSound } from '@/lib/sound';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription 
} from '@/components/ui/dialog';
import { useRouter } from 'next/navigation';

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
    value: number;
    createdAt: any;
};

const IdentityNode = ({ uid }: { uid: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = useState<any>(null);

    useEffect(() => {
        if (!firestore || !uid) return;
        getDoc(doc(firestore, 'users', uid)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, uid]);

    if (!profile) return <div className="h-4 w-20 bg-secondary animate-pulse rounded-lg"></div>;

    return (
        <div className="flex items-center gap-2">
            <Avatar className="size-7 border border-border/50 rounded-lg">
                <AvatarImage src={profile.photoURL} />
                <AvatarFallback className="font-black text-[8px] bg-secondary text-primary uppercase">{profile.firstName?.[0]}</AvatarFallback>
            </Avatar>
            <span className="text-[11px] font-bold text-foreground truncate max-w-[100px] uppercase tracking-tighter">
                {profile.firstName} {profile.lastName?.[0]}.
            </span>
        </div>
    );
};

export default function DispatchDashboard() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const router = useRouter();
    
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
    const [activeTab, setActiveTab] = useState<'all' | 'unassigned' | 'assigned'>('unassigned');
    const [isMuted, setIsMuted] = useState(false);

    // Track mission count to trigger sound on increment (New Incoming Request)
    const prevMissionCountRef = useRef<number>(0);

    // --- MISSION MANIFESTS ---
    const ridesFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'), limit(100)) : null, [firestore]);
    const parcelsFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc'), limit(100)) : null, [firestore]);
    const foodFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), orderBy('orderDate', 'desc'), limit(100)) : null, [firestore]);
    const hJobFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'handyman_jobs'), orderBy('scheduledAt', 'desc'), limit(100)) : null, [firestore]);
    const nJobFS = useMemoFirebase(() => firestore ? query(collection(firestore, 'nanny_jobs'), orderBy('scheduledAt', 'desc'), limit(100)) : null, [firestore]);

    const { data: ridesData } = useCollection<any>(ridesFS);
    const { data: parcelsData } = useCollection<any>(parcelsFS);
    const { data: foodData } = useCollection<any>(foodFS);
    const { data: hJobsData } = useCollection<any>(hJobFS);
    const { data: nJobsData } = useCollection<any>(nJobFS);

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

    // Sound Logic: Only trigger on NEW incoming requests
    useEffect(() => {
        const currentCount = missionPool.length;
        if (currentCount > prevMissionCountRef.current && prevMissionCountRef.current !== 0) {
            if (!isMuted) playNotificationSound();
            toast({ title: "New Mission Alert 🔔", description: "A new manifest has been synchronized with the grid." });
        }
        prevMissionCountRef.current = currentCount;
    }, [missionPool.length, isMuted, toast]);

    const filteredMissions = useMemo(() => {
        let pool = missionPool;

        const isTerminal = (status: string) => ['completed', 'delivered', 'cancelled', 'used', 'resolved', 'closed', 'expired'].includes(status.toLowerCase());
        const hasPartner = (m: Mission) => !!(m.driverId || m.agentId || m.partnerId || m.handymanId || m.nannyId);

        if (activeTab === 'unassigned') {
            pool = pool.filter(m => !hasPartner(m) && !isTerminal(m.status));
        } else if (activeTab === 'assigned') {
            pool = pool.filter(m => hasPartner(m) && !isTerminal(m.status));
        }
        
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            pool = pool.filter(m => m.id.toLowerCase().includes(q) || m.type.includes(q) || m.pickupLocation?.toLowerCase().includes(q) || m.status.toLowerCase().includes(q));
        }
        return pool;
    }, [missionPool, activeTab, searchQuery]);

    if (isUserLoading) return <LoadingSpinner />;

    return (
        <div className="flex flex-col h-screen overflow-hidden bg-background text-foreground font-display">
            <header className="h-24 bg-white border-b border-border/50 px-8 flex items-center justify-between shrink-0 z-50">
                <div className="flex items-center gap-12">
                    <div className="flex items-center gap-4 group">
                        <div className="size-14 bg-primary rounded-2xl flex items-center justify-center shadow-xl shadow-primary/30 group-hover:rotate-6 transition-all duration-500">
                            <Zap className="text-white size-8 fill-current" />
                        </div>
                        <div className="flex flex-col">
                            <h1 className="text-3xl font-black uppercase tracking-tighter leading-none">COMMAND HUB</h1>
                            <div className="flex items-center gap-2 mt-2">
                                <div className="size-2 rounded-full bg-green-500 animate-pulse"></div>
                                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">Sync Active</span>
                            </div>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-12 border-l border-border/50 pl-12 h-14 hidden md:flex">
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.4em]">Pool Depth</span>
                            <span className="text-4xl font-black leading-none mt-1 tracking-tighter">{missionPool.length}</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-6">
                    <div className="relative group w-48 md:w-96">
                        <Search className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-14 pl-14 rounded-2xl bg-secondary/50 border-none shadow-inner text-xs font-black uppercase tracking-widest focus-visible:ring-primary/20" 
                            placeholder="Search Manifests..." 
                            value={searchQuery} 
                            onChange={e => setSearchQuery(e.target.value)} 
                        />
                    </div>
                    
                    <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" onClick={() => setIsMuted(!isMuted)} className={cn("size-12 rounded-2xl transition-all", isMuted ? "bg-secondary text-muted-foreground" : "bg-primary/10 text-primary border border-primary/20")}>
                            {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
                        </Button>
                        <Button variant="ghost" size="icon" className="relative size-12 rounded-2xl bg-secondary/50 hover:bg-secondary">
                            <Bell size={24} />
                        </Button>
                    </div>
                </div>
            </header>

            <main className="flex-1 overflow-hidden flex flex-col p-8 gap-8 max-w-6xl mx-auto w-full">
                <div className="flex items-center justify-between">
                    <div className="flex bg-secondary/30 h-12 p-1 rounded-2xl border border-border/50 overflow-x-auto no-scrollbar">
                        {[
                            { id: 'all', label: 'Global Ledger' },
                            { id: 'unassigned', label: 'Unassigned Nodes' },
                            { id: 'assigned', label: 'Active Missions' }
                        ].map(tab => (
                            <button 
                                key={tab.id} 
                                onClick={() => setActiveTab(tab.id as any)} 
                                className={cn(
                                    "px-8 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all duration-500",
                                    activeTab === tab.id 
                                        ? "bg-white text-primary shadow-xl" 
                                        : "text-muted-foreground hover:bg-white/50"
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] bg-primary/5 border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2" /> Protocol Guard Active
                    </Badge>
                </div>

                <div className="bg-card rounded-[3rem] border border-border/50 shadow-sm flex-1 overflow-hidden flex flex-col">
                    <div className="grid grid-cols-12 px-8 py-5 border-b border-border/10 bg-secondary/20 text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
                        <div className="col-span-2">Mission Node</div>
                        <div className="col-span-2">User Identity</div>
                        <div className="col-span-2">Partner Node</div>
                        <div className="col-span-3">Corridor / Route</div>
                        <div className="col-span-1 text-center">Status</div>
                        <div className="col-span-2 text-right">Yield</div>
                    </div>
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {filteredMissions.map(mission => {
                            const iconMap = { ride: Car, food: Utensils, parcel: Package, handyman: Wrench, nanny: Baby };
                            const Icon = iconMap[mission.type] || Activity;
                            const partnerId = mission.driverId || mission.agentId || mission.partnerId || mission.handymanId || mission.nannyId;
                            const isTerminal = ['completed', 'delivered', 'cancelled', 'used', 'resolved', 'closed', 'expired'].includes(mission.status.toLowerCase());
                            const canDispatch = !partnerId && !isTerminal;
                            
                            return (
                                <div key={mission.id} className={cn("p-8 transition-all relative group flex items-center justify-between gap-8", selectedMission?.id === mission.id ? "bg-primary/5" : "hover:bg-secondary/30")}>
                                    <div className="flex items-center gap-6 flex-1 min-w-0">
                                        <div className={cn("size-16 rounded-3xl flex items-center justify-center shadow-sm border transition-all duration-500 shrink-0", !partnerId && !isTerminal ? "bg-primary/10 text-primary border-primary/20" : "bg-secondary text-muted-foreground")}>
                                            <Icon size={32} />
                                        </div>
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex items-center gap-3">
                                                <p className="font-black text-lg uppercase tracking-tighter text-foreground">{mission.type} MISSION</p>
                                                <Badge variant="outline" className={cn("text-[8px] font-black uppercase h-5 px-2", !partnerId && !isTerminal ? "border-primary text-primary animate-pulse" : "border-border text-muted-foreground opacity-40")}>
                                                    {mission.status.replace('_', ' ')}
                                                </Badge>
                                            </div>
                                            <div className="flex items-center gap-4 text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                                                <span className="truncate max-w-[150px]">{mission.pickupLocation || 'Verified Hub'}</span>
                                                <ArrowRight size={10} className="text-primary" />
                                                <span className="truncate max-w-[150px]">{mission.dropoffLocation}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-12 shrink-0">
                                        <div className="hidden md:block text-center">
                                            <span className="text-[8px] font-black uppercase tracking-widest opacity-40">Settlement</span>
                                            <p className="text-xl font-black text-foreground tracking-tighter">₣{(mission.value || 0).toLocaleString()}</p>
                                        </div>
                                        
                                        <div className="flex items-center gap-3">
                                            {canDispatch ? (
                                                <Button 
                                                    className="h-12 px-6 rounded-2xl bg-primary hover:bg-red-600 text-white font-black text-[10px] uppercase tracking-widest shadow-xl shadow-primary/30 gap-2"
                                                    onClick={() => router.push('/dispatch/radar')}
                                                >
                                                    <Zap size={14} /> Dispatch
                                                </Button>
                                            ) : partnerId ? (
                                                <IdentityNode uid={partnerId} />
                                            ) : (
                                                <Badge variant="secondary" className="text-[8px] font-black uppercase opacity-40 h-6">Archived</Badge>
                                            )}
                                            <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-secondary/50" onClick={() => router.push(`/history/${mission.type}/${mission.id}`)}>
                                                <ChevronRight size={18} />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {filteredMissions.length === 0 && (
                            <div className="py-40 text-center opacity-20 grayscale flex flex-col items-center gap-6">
                                <Receipt size={64} />
                                <p className="text-sm font-black uppercase tracking-[0.4em]">No manifests found</p>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
