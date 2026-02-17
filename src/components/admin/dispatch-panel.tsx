
'use client';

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
    Radio,
    CheckCircle2
} from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy, runTransaction, collectionGroup } from 'firebase/firestore';
import { format, formatDistanceToNow } from 'date-fns';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { useToast } from '@/hooks/use-toast';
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

const PartnerTrackItem = ({ partner, presenceState }: { partner: Partner, presenceState?: string }) => {
    // A partner is "Truly Online" only if their state is 'online' in RTDB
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

export default function DispatchPanel() {
    const firestore = useFirestore();
    const presence = useRtdbPresence();

    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);

    const { data: drivers, isLoading: driversLoading } = useCollection<Partner>(driversQuery);
    const { data: agents, isLoading: agentsLoading } = useCollection<Partner>(agentsQuery);

    const { onlinePartners, offlinePartners } = useMemo(() => {
        const all = [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
        ];

        return {
            onlinePartners: all.filter(p => presence[p.role]?.[p.id]?.state === 'online'),
            offlinePartners: all.filter(p => presence[p.role]?.[p.id]?.state !== 'online'),
        };
    }, [drivers, agents, presence]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 divide-x divide-border/50">
        <div className="lg:col-span-1 bg-secondary/5 h-full min-h-[600px] flex flex-col">
             <Tabs defaultValue="online" className="w-full flex-1 flex flex-col">
                <TabsList className="grid w-full grid-cols-2 rounded-none bg-secondary/20 h-14 border-b border-border/50 shrink-0 p-1.5">
                    <TabsTrigger value="online" className="font-black text-[10px] uppercase tracking-[0.2em] data-[state=active]:bg-background rounded-xl gap-2 transition-all">
                        <div className="size-2 rounded-full bg-green-500 animate-pulse"></div>
                        Live Fleet ({onlinePartners.length})
                    </TabsTrigger>
                    <TabsTrigger value="offline" className="font-black text-[10px] uppercase tracking-[0.2em] data-[state=active]:bg-background rounded-xl gap-2 transition-all">
                        <div className="size-2 rounded-full bg-slate-400"></div>
                        Passive ({offlinePartners.length})
                    </TabsTrigger>
                </TabsList>
                
                <div className="flex-1 overflow-y-auto no-scrollbar bg-background/50">
                    <TabsContent value="online" className="m-0">
                        {onlinePartners.length > 0 ? (
                            onlinePartners.map(partner => (
                                <PartnerTrackItem 
                                    key={`${partner.role}-${partner.id}`} 
                                    partner={partner} 
                                    presenceState={presence[partner.role]?.[partner.id]?.state} 
                                />
                            ))
                        ) : (
                            <div className="p-20 text-center flex flex-col items-center gap-6 opacity-30 grayscale animate-in fade-in duration-700">
                                <div className="relative">
                                    <Radio className="size-16 text-muted-foreground animate-ping absolute inset-0 opacity-20" />
                                    <WifiOff size={64} className="text-muted-foreground relative z-10" />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Zero Connection</h3>
                                    <p className="text-[10px] font-bold uppercase tracking-widest max-w-[200px] mx-auto leading-relaxed">No active pilot nodes broadcasting from the grid.</p>
                                </div>
                            </div>
                        )}
                    </TabsContent>

                    <TabsContent value="offline" className="m-0">
                        {offlinePartners.length > 0 ? (
                            offlinePartners.map(partner => (
                                <PartnerTrackItem 
                                    key={`${partner.role}-${partner.id}`} 
                                    partner={partner} 
                                    presenceState={presence[partner.role]?.[partner.id]?.state} 
                                />
                            ))
                        ) : (
                            <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                <CheckCircle2 size={48} />
                                <p className="text-[9px] font-black uppercase tracking-[0.3em]">Full Deployment Online</p>
                            </div>
                        )}
                    </TabsContent>
                </div>

                <div className="p-6 border-t border-border/50 bg-secondary/10 flex flex-col gap-4 shrink-0">
                    <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                            <Activity size={14} className="text-primary animate-pulse" />
                            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Grid Density</span>
                        </div>
                        <span className="text-xs font-black tracking-tighter">{onlinePartners.length}/{onlinePartners.length + offlinePartners.length} Units</span>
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
            <div className="absolute top-6 left-6 z-10">
                <Badge variant="outline" className="bg-background/80 backdrop-blur-md border-primary/20 text-primary font-black uppercase tracking-[0.3em] text-[10px] px-4 py-2 shadow-2xl">
                    Geospatial Oversight Enabled
                </Badge>
            </div>
        </div>
    </div>
  );
}
