'use client';

/**
 * @fileOverview Universal Dispatch Audit Ledger.
 * High-fidelity mission history tracking across all verticals (Ride, Food, Parcel).
 * Resolves UIDs to human-readable names for comprehensive operational oversight.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Search, 
    Car, 
    Utensils, 
    Package, 
    Clock, 
    CheckCircle2, 
    XCircle, 
    ChevronRight,
    MapPin,
    ArrowUpDown,
    Filter,
    Activity,
    ShieldCheck,
    Calendar,
    Receipt
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

type MissionLog = {
    id: string;
    type: 'ride' | 'food' | 'parcel';
    userId: string;
    partnerId?: string;
    status: string;
    totalAmount: number;
    timestamp: Date;
    route: string;
};

const IdentityNode = ({ uid, collectionName = 'users', role = 'Client' }: { uid: string, collectionName?: string, role?: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = useState<any>(null);

    useEffect(() => {
        if (!firestore || !uid) return;
        getDoc(doc(firestore, collectionName, uid)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, uid, collectionName]);

    if (!profile) return <div className="h-4 w-20 bg-secondary animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2 group">
            <Avatar className="size-7 border border-border/50 group-hover:border-primary/20 transition-all">
                <AvatarImage src={profile.photoURL || profile.photoUrl} />
                <AvatarFallback className="text-[8px] font-black bg-secondary text-primary uppercase">{profile.firstName?.[0] || 'U'}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-bold text-foreground truncate max-w-[100px] uppercase tracking-tighter leading-none">
                    {profile.firstName} {profile.lastName}
                </span>
                <span className="text-[7px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                    {role} Node
                </span>
            </div>
        </div>
    );
};

export default function DispatchHistoryPage() {
    const firestore = useFirestore();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTab, setActiveTab] = useState('all');

    // 1. Mission Streams
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'), limit(50)) : null, [firestore]);
    const foodQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), orderBy('orderDate', 'desc'), limit(50)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc'), limit(50)) : null, [firestore]);

    const { data: rides, isLoading: isRidesLoading } = useCollection<any>(ridesQuery);
    const { data: food, isLoading: isFoodLoading } = useCollection<any>(foodQuery);
    const { data: parcels, isLoading: isParcelsLoading } = useCollection<any>(parcelsQuery);

    const fullLedger: MissionLog[] = useMemo(() => {
        const pool: MissionLog[] = [
            ...(rides?.filter(r => r.id !== '_init').map(r => ({ 
                id: r.id, 
                type: 'ride' as const, 
                userId: r.userId, 
                partnerId: r.driverId, 
                status: r.status, 
                totalAmount: r.fare || 0, 
                timestamp: r.createdAt?.toDate?.() || new Date(),
                route: `${r.pickupAddress?.split(',')[0]} ➞ ${r.dropoffAddress?.split(',')[0]}`
            })) || []),
            ...(food?.filter(f => f.id !== '_init').map(f => ({ 
                id: f.id, 
                type: 'food' as const, 
                userId: f.userId, 
                partnerId: f.agentId, 
                status: f.status, 
                totalAmount: f.totalAmount || 0, 
                timestamp: f.orderDate?.toDate?.() || new Date(),
                route: 'Kitchen Hub ➞ Client'
            })) || []),
            ...(parcels?.filter(p => p.id !== '_init').map(p => ({ 
                id: p.id, 
                type: 'parcel' as const, 
                userId: p.userId, 
                partnerId: p.agentId, 
                status: p.status, 
                totalAmount: p.price || 0, 
                timestamp: p.createdAt?.toDate?.() || new Date(),
                route: `${p.pickupLocation?.split(',')[0]} ➞ ${p.dropoffLocation?.split(',')[0]}`
            })) || [])
        ];
        return pool.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    }, [rides, food, parcels]);

    const filteredLedger = useMemo(() => {
        let results = fullLedger;
        if (activeTab !== 'all') results = results.filter(m => m.type === activeTab);
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            results = results.filter(m => m.id.toLowerCase().includes(q) || m.route.toLowerCase().includes(q));
        }
        return results;
    }, [fullLedger, activeTab, searchQuery]);

    const isLoading = isRidesLoading || isFoodLoading || isParcelsLoading;

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="flex flex-col h-full bg-background animate-in fade-in duration-700 overflow-hidden">
            <header className="sticky top-0 z-40 bg-card border-b border-border/50 px-8 h-24 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/5">
                        <History size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Mission Ledger</h1>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-2 opacity-60">Verified Audit Terminal</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20" 
                            placeholder="Filter Manifest Nodes..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-primary/5 border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2" /> Protocol Verified
                    </Badge>
                </div>
            </header>

            <main className="flex-1 overflow-hidden flex flex-col p-8 gap-8">
                <section className="flex flex-col gap-6 h-full">
                    <div className="flex items-center justify-between">
                        <div className="flex bg-secondary/30 h-12 p-1 rounded-2xl border border-border/50">
                            {[
                                { id: 'all', label: 'All Verticals', icon: Activity },
                                { id: 'ride', label: 'Mobility', icon: Car },
                                { id: 'food', label: 'Culinary', icon: Utensils },
                                { id: 'parcel', label: 'Logistics', icon: Package }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        "flex items-center gap-3 px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                                        activeTab === tab.id ? "bg-card text-primary shadow-md" : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    <tab.icon size={14} />
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-40">Showing {filteredLedger.length} Records</p>
                    </div>

                    <div className="bg-card rounded-[3rem] border border-border/50 shadow-sm flex-1 overflow-hidden flex flex-col">
                        <div className="grid grid-cols-12 px-8 py-5 border-b border-border/50 bg-secondary/20 text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
                            <div className="col-span-2">Mission Node</div>
                            <div className="col-span-2">Client Identity</div>
                            <div className="col-span-2">Partner Node</div>
                            <div className="col-span-3">Operational Route</div>
                            <div className="col-span-1 text-center">Status</div>
                            <div className="col-span-2 text-right">Settlement</div>
                        </div>
                        <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                            {filteredLedger.map((log) => {
                                const statusColor = log.status === 'delivered' || log.status === 'completed' ? 'text-green-500 bg-green-500/10' : 'text-primary bg-primary/10';
                                return (
                                    <div key={log.id} className="grid grid-cols-12 px-8 py-6 items-center group hover:bg-secondary/30 transition-all duration-500">
                                        <div className="col-span-2 flex items-center gap-3">
                                            <div className={cn(
                                                "size-9 rounded-xl flex items-center justify-center border",
                                                log.type === 'ride' ? 'bg-primary/5 text-primary border-primary/10' : (log.type === 'food' ? 'bg-green-500/5 text-green-600 border-green-500/10' : 'bg-orange-500/5 text-orange-600 border-orange-500/10')
                                            )}>
                                                {log.type === 'ride' ? <Car size={18} /> : (log.type === 'food' ? <Utensils size={18} /> : <Package size={18} />)}
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-[10px] font-mono font-black uppercase truncate">#{log.id.substring(0,8)}</span>
                                                <span className="text-[8px] font-bold text-muted-foreground uppercase">{format(log.timestamp, 'MMM d, p')}</span>
                                            </div>
                                        </div>
                                        <div className="col-span-2"><IdentityNode uid={log.userId} /></div>
                                        <div className="col-span-2">
                                            {log.partnerId ? (
                                                <IdentityNode uid={log.partnerId} collectionName={log.type === 'ride' ? 'drivers' : 'agents'} role="Pilot" />
                                            ) : (
                                                <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-30">Unassigned</span>
                                            )}
                                        </div>
                                        <div className="col-span-3">
                                            <p className="text-[10px] font-black uppercase tracking-tighter text-foreground truncate pr-4">{log.route}</p>
                                        </div>
                                        <div className="col-span-1 flex justify-center">
                                            <Badge variant="outline" className={cn("text-[8px] font-black uppercase px-2 h-5 border-none", statusColor)}>
                                                {log.status.replace('_', ' ')}
                                            </Badge>
                                        </div>
                                        <div className="col-span-2 text-right flex flex-col">
                                            <span className="text-base font-black tracking-tighter text-foreground leading-none">₣{log.totalAmount.toLocaleString()}</span>
                                            <span className="text-[8px] font-black text-primary uppercase tracking-widest mt-1 opacity-60">Verified Net</span>
                                        </div>
                                    </div>
                                );
                            })}
                            
                            {filteredLedger.length === 0 && (
                                <div className="py-40 flex flex-col items-center justify-center opacity-30 grayscale gap-6">
                                    <Receipt size={64} className="text-muted-foreground" />
                                    <div className="text-center space-y-1">
                                        <h3 className="text-xl font-black uppercase tracking-tighter">Ledger Quiescent</h3>
                                        <p className="text-[10px] font-bold uppercase tracking-widest">No mission manifest nodes match the search query.</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </section>
            </main>

            <footer className="p-8 bg-secondary/30 border-t border-border/50 text-center relative overflow-hidden">
                <div className="flex items-center justify-center gap-8 opacity-40 grayscale group hover:opacity-100 hover:grayscale-0 transition-all duration-700">
                    <div className="flex items-center gap-3">
                        <ShieldCheck size={16} className="text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-[0.4em]">Audit Persistence Enabled</span>
                    </div>
                    <div className="size-1 rounded-full bg-border"></div>
                    <div className="flex items-center gap-3">
                        <Activity size={16} className="text-primary" />
                        <span className="text-[9px] font-black uppercase tracking-[0.4em]">Protocol Sync: v2.0.4</span>
                    </div>
                </div>
            </footer>
        </div>
    );
}
