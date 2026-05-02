
'use client';

/**
 * @fileOverview Universal Mission Manifest Terminal.
 * Enterprise-grade order tracking hub modeled after Shipday.
 * Features state-aware ranking: Unassigned -> Active -> Finalized.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Search, 
    Car, 
    Utensils, 
    Package, 
    Clock, 
    CheckCircle2, 
    ChevronRight,
    MapPin,
    Activity,
    Wrench,
    Baby,
    Receipt,
    Filter,
    ShieldCheck,
    ArrowUpDown,
    MoreHorizontal,
    Zap,
    ExternalLink,
    AlertCircle,
    Truck,
    List,
    X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    DropdownMenu, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuLabel, 
    DropdownMenuSeparator, 
    DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { useRouter } from 'next/navigation';

type MissionNode = {
    id: string;
    type: 'ride' | 'food' | 'parcel' | 'handyman' | 'nanny';
    userId: string;
    partnerId?: string;
    status: string;
    totalAmount: number;
    timestamp: Date;
    route: string;
    originalData: any;
};

const IdentityNode = ({ uid, collectionName = 'users', role = 'Client' }: { uid: string, collectionName?: string, role?: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !uid) return;
        getDoc(doc(firestore, collectionName, uid)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, uid, collectionName]);

    if (!profile) return <div className="h-4 w-20 bg-secondary animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2 group">
            <Avatar className="size-8 border border-border/50 group-hover:border-primary/20 transition-all rounded-xl">
                <AvatarImage src={profile.photoURL || profile.photoUrl || profile.profileImageUrl} />
                <AvatarFallback className="font-black text-[8px] bg-secondary text-primary uppercase">{profile.firstName?.[0] || 'U'}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-black text-foreground truncate max-w-[120px] uppercase tracking-tighter leading-none">
                    {profile.firstName} {profile.lastName}
                </span>
                <span className="text-[7px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                    {role}
                </span>
            </div>
        </div>
    );
};

export default function DispatchOrdersPage() {
    const firestore = useFirestore();
    const router = useRouter();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    // 1. Mission Manifest Streams
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'), limit(100)) : null, [firestore]);
    const foodQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), orderBy('orderDate', 'desc'), limit(100)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc'), limit(100)) : null, [firestore]);
    const handymanQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'handyman_jobs'), orderBy('scheduledAt', 'desc'), limit(50)) : null, [firestore]);
    const nannyQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'nanny_jobs'), orderBy('scheduledAt', 'desc'), limit(50)) : null, [firestore]);

    const { data: rides, isLoading: isRidesLoading } = useCollection<any>(ridesQuery);
    const { data: food, isLoading: isFoodLoading } = useCollection<any>(foodQuery);
    const { data: parcels, isLoading: isParcelsLoading } = useCollection<any>(parcelsQuery);
    const { data: handyman, isLoading: isHandymanLoading } = useCollection<any>(handymanQuery);
    const { data: nanny, isLoading: isNannyLoading } = useCollection<any>(nannyQuery);

    const isLoading = isRidesLoading || isFoodLoading || isParcelsLoading || isHandymanLoading || isNannyLoading;

    // 2. Mission Aggregation & Priority Ranking
    const manifestLedger: MissionNode[] = useMemo(() => {
        const pool: MissionNode[] = [
            ...(rides?.filter(r => r.id !== '_init').map(r => ({ 
                id: r.id, type: 'ride' as const, userId: r.userId, partnerId: r.driverId, status: r.status, totalAmount: r.fare || 0, 
                timestamp: r.createdAt?.toDate?.() || new Date(), route: `${r.pickupAddress?.split(',')[0]} ➞ ${r.dropoffAddress?.split(',')[0]}`, originalData: r
            })) || []),
            ...(food?.filter(f => f.id !== '_init').map(f => ({ 
                id: f.id, type: 'food' as const, userId: f.userId, partnerId: f.agentId, status: f.status, totalAmount: f.totalAmount || 0, 
                timestamp: f.orderDate?.toDate?.() || new Date(), route: 'Kitchen Hub ➞ Client', originalData: f
            })) || []),
            ...(parcels?.filter(p => p.id !== '_init').map(p => ({ 
                id: p.id, type: 'parcel' as const, userId: p.userId, partnerId: p.agentId, status: p.status, totalAmount: p.price || 0, 
                timestamp: p.createdAt?.toDate?.() || new Date(), route: `${p.pickupLocation?.split(',')[0]} ➞ ${p.dropoffLocation?.split(',')[0]}`, originalData: p
            })) || []),
            ...(handyman?.filter(h => h.id !== '_init').map(h => ({ 
                id: h.id, type: 'handyman' as const, userId: h.userId, partnerId: h.handymanId, status: h.status, totalAmount: h.estimatedCost || 0, 
                timestamp: h.scheduledAt?.toDate?.() || new Date(), route: `${h.address?.split(',')[0]} • ${h.category}`, originalData: h
            })) || []),
            ...(nanny?.filter(n => n.id !== '_init').map(n => ({ 
                id: n.id, type: 'nanny' as const, userId: n.userId, partnerId: n.nannyId, status: n.status, totalAmount: n.totalCost || 0, 
                timestamp: n.scheduledAt?.toDate?.() || new Date(), route: `${n.address?.split(',')[0]} • Care`, originalData: n
            })) || [])
        ];

        // Advanced Ranking Logic:
        // Tier 1: Unassigned (Searching, Requested, Pending, Ready)
        // Tier 2: Active (Matched, In Progress, Preparing, Out for Delivery, Accepted)
        // Tier 3: Finalized (Delivered, Completed, Cancelled, Used, Resolved)
        const getTier = (status: string) => {
            const s = status ? status.toLowerCase() : 'active';
            if (['searching', 'requested', 'pending', 'ready'].includes(s)) return 1;
            if (['matched', 'in_progress', 'preparing', 'out_for_delivery', 'accepted', 'pickup', 'in_transit'].includes(s)) return 2;
            return 3;
        };

        return pool.sort((a, b) => {
            const tierA = getTier(a.status);
            const tierB = getTier(b.status);
            if (tierA !== tierB) return tierA - tierB;
            return b.timestamp.getTime() - a.timestamp.getTime();
        });
    }, [rides, food, parcels, handyman, nanny]);

    const filteredManifest = useMemo(() => {
        let results = manifestLedger;
        if (activeFilter !== 'all') results = results.filter(m => m.type === activeFilter);
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            results = results.filter(m => m.id.toLowerCase().includes(q) || m.route.toLowerCase().includes(q) || m.status.toLowerCase().includes(q));
        }
        return results;
    }, [manifestLedger, activeFilter, searchQuery]);

    const getStatusConfig = (status: string) => {
        const s = status ? status.toLowerCase() : 'active';
        if (['completed', 'delivered', 'used', 'paid', 'resolved'].includes(s)) 
            return { color: "text-green-500 bg-green-500/10 border-green-500/20", icon: CheckCircle2 };
        if (['cancelled', 'failed', 'expired'].includes(s)) 
            return { color: "text-primary bg-primary/10 border-primary/20", icon: X };
        if (['searching', 'requested', 'pending', 'ready'].includes(s)) 
            return { color: "text-orange-500 bg-orange-500/10 border-orange-500/20", icon: Clock, pulse: true };
        return { color: "text-blue-500 bg-blue-500/10 border-blue-500/20", icon: Activity };
    };

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className={cn("flex flex-col h-full animate-in fade-in duration-700 overflow-hidden text-foreground", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-40 bg-card border-b border-border/50 px-8 h-24 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/5">
                        <List size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none text-foreground">Mission Manifest</h1>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-2 opacity-60">Global Hub Oversight</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20" 
                            placeholder="Filter Manifest Grid..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-primary/5 border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2 animate-pulse" /> Grid Auth Active
                    </Badge>
                </div>
            </header>

            <main className="flex-1 overflow-hidden flex flex-col p-8 gap-8">
                <div className="flex items-center justify-between">
                    <div className="flex bg-secondary/30 h-12 p-1 rounded-2xl border border-border/50 overflow-x-auto no-scrollbar">
                        {[
                            { id: 'all', label: 'Global', icon: Activity },
                            { id: 'ride', label: 'Mobility', icon: Car },
                            { id: 'food', label: 'Culinary', icon: Utensils },
                            { id: 'parcel', label: 'Logistics', icon: Package },
                            { id: 'handyman', label: 'FixHub', icon: Wrench },
                            { id: 'nanny', label: 'LyftCare', icon: Baby }
                        ].map(tab => (
                            <button 
                                key={tab.id} 
                                onClick={() => setActiveFilter(tab.id)} 
                                className={cn(
                                    "flex items-center gap-3 px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0", 
                                    activeFilter === tab.id ? "bg-card text-primary shadow-md border border-border/50" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <tab.icon size={14} /> {tab.label}
                            </button>
                        ))}
                    </div>
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-40">Grid Depth: {filteredManifest.length} Nodes</p>
                </div>

                <div className="bg-card rounded-[3rem] border border-border/50 shadow-sm flex-1 overflow-hidden flex flex-col">
                    <div className="grid grid-cols-12 px-8 py-5 border-b border-border/50 bg-secondary/20 text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
                        <div className="col-span-2">Mission Node</div>
                        <div className="col-span-2">Client ID</div>
                        <div className="col-span-3">Corridor Manifest</div>
                        <div className="col-span-2">Protocol Status</div>
                        <div className="col-span-2 text-right">Settlement</div>
                        <div className="col-span-1 text-right">Actions</div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {filteredManifest.map((m) => {
                            const config = getStatusConfig(m.status);
                            const StatusIcon = config.icon;
                            const partnerColl = m.type === 'ride' ? 'drivers' : (m.type === 'handyman' ? 'handymen' : (m.type === 'nanny' ? 'nannies' : 'agents'));
                            const partnerRole = m.type === 'ride' ? 'Pilot' : (m.type === 'handyman' ? 'Pro' : (m.type === 'nanny' ? 'Care' : 'Agent'));
                            
                            const isTerminal = ['completed', 'delivered', 'cancelled', 'used', 'resolved', 'closed', 'expired'].includes((m.status || '').toLowerCase());
                            const canDispatch = !m.partnerId && !isTerminal;

                            return (
                                <div key={m.id} className="grid grid-cols-12 px-8 py-6 items-center group hover:bg-secondary/30 transition-all duration-500 relative">
                                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    
                                    <div className="col-span-2 flex items-center gap-4">
                                        <div className={cn("size-10 rounded-2xl flex items-center justify-center border border-border/50 shadow-sm group-hover:scale-110 transition-transform duration-500", config.color.replace('text-', 'bg-').replace('/10', '/5'))}>
                                            {m.type === 'ride' ? <Car size={20}/> : (m.type === 'food' ? <Utensils size={20}/> : <Package size={20}/>)}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-[10px] font-mono font-black uppercase truncate text-foreground">#{m.id.substring(0,8)}</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-60 flex items-center gap-1">
                                                <Clock size={8}/> {formatDistanceToNow(m.timestamp, { addSuffix: true }).replace('about ', '')}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="col-span-2">
                                        <IdentityNode uid={m.userId} />
                                    </div>

                                    <div className="col-span-3 pr-6">
                                        <p className="text-[10px] font-black uppercase tracking-tighter text-foreground truncate">{m.route}</p>
                                        <div className="flex items-center gap-2 mt-1.5">
                                            <MapPin size={10} className="text-primary opacity-40" />
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest truncate">{m.type.toUpperCase()} VERTICAL</span>
                                        </div>
                                    </div>

                                    <div className="col-span-2">
                                        <div className={cn("inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest shadow-sm", config.color)}>
                                            {config.pulse && <span className="size-1 rounded-full bg-current animate-pulse"></span>}
                                            <StatusIcon size={10} />
                                            {m.status.replace('_', ' ')}
                                        </div>
                                        {m.partnerId && (
                                            <div className="mt-3">
                                                <IdentityNode uid={m.partnerId} collectionName={partnerColl} role={partnerRole} />
                                            </div>
                                        )}
                                    </div>

                                    <div className="col-span-2 text-right flex flex-col">
                                        <span className="text-base font-black tracking-tighter text-foreground leading-none">₣{m.totalAmount.toLocaleString()}</span>
                                        <span className="text-[8px] font-black text-primary uppercase tracking-widest mt-1.5 opacity-60">Verified Settlement</span>
                                    </div>

                                    <div className="col-span-1 flex justify-end">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="size-9 rounded-xl hover:bg-background shadow-sm border border-transparent hover:border-border/50">
                                                    <MoreHorizontal size={18} />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-64 rounded-[1.5rem] p-2 shadow-2xl border-border/50">
                                                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest px-3 py-2 text-muted-foreground opacity-60">Mission Control</DropdownMenuLabel>
                                                <DropdownMenuSeparator className="opacity-50" />
                                                {canDispatch && (
                                                    <DropdownMenuItem onSelect={() => router.push('/dispatch/radar')} className="gap-3 py-3.5 rounded-xl cursor-pointer hover:bg-primary/5 transition-all">
                                                        <Zap size={16} className="text-primary" />
                                                        <span className="font-bold text-xs uppercase tracking-widest">Manual Dispatch</span>
                                                    </DropdownMenuItem>
                                                )}
                                                <DropdownMenuItem onClick={() => router.push(`/history/${m.type}/${m.id}`)} className="gap-3 py-3.5 rounded-xl cursor-pointer hover:bg-primary/5 transition-all">
                                                    <ExternalLink size={16} className="text-blue-500" />
                                                    <span className="font-bold text-xs uppercase tracking-widest">Audit Full Manifest</span>
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator className="opacity-50" />
                                                {!isTerminal && (
                                                    <DropdownMenuItem className="gap-3 py-3.5 rounded-xl cursor-pointer text-destructive hover:bg-destructive/5 transition-all">
                                                        <X size={16} />
                                                        <span className="font-black text-xs uppercase tracking-widest">Abort Mission</span>
                                                    </DropdownMenuItem>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </div>
                            );
                        })}

                        {filteredManifest.length === 0 && (
                            <div className="py-40 flex flex-col items-center justify-center opacity-30 grayscale gap-6">
                                <Receipt size={64} className="text-muted-foreground" />
                                <h3 className="text-xl font-black uppercase tracking-tighter">No manifest nodes in current cycle</h3>
                                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => setSearchQuery('')}>Reset Grid Radar</Button>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
