'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Package, Utensils, Wrench, Clock, Wifi, WifiOff, ShieldCheck, User, Truck, ChevronRight, Activity } from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy, runTransaction } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { cn } from '@/lib/utils';

type Parcel = {
  id: string;
  userId: string;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled';
  createdAt: { toDate: () => Date };
};

type Partner = {
    id: string;
    firstName: string;
    lastName: string;
    role: 'driver' | 'agent';
    isOnline: boolean;
    availability: string;
    photoUrl?: string;
    lastSeen?: any;
    vehicleDetails?: {
        type?: string;
        model?: string;
    };
};

const AssignAgentDialog = ({ parcel, onAssign, onOpenChange }: { parcel: Parcel, onAssign: () => void, onOpenChange: (open: boolean) => void }) => {
    const { toast } = useToast();
    const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
    const firestore = useFirestore();

    const agentsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'agents'), where('availability', '==', 'available'));
    }, [firestore]);
    const { data: availableAgents } = useCollection<Partner>(agentsQuery);

    const handleAssign = async () => {
        if (!selectedAgent || !firestore) {
            toast({ title: "Please select an agent.", variant: "destructive" });
            return;
        }

        const parcelRef = doc(firestore, 'parcels', parcel.id);
        const agentRef = doc(firestore, 'agents', selectedAgent);

        try {
            await runTransaction(firestore, async (tx) => {
                const parcelSnap = await tx.get(parcelRef);
                const agentSnap = await tx.get(agentRef);

                if (!parcelSnap.exists() || parcelSnap.data()?.status !== 'requested') {
                    throw new Error("Parcel is no longer available for assignment.");
                }
                if (!agentSnap.exists() || agentSnap.data()?.availability !== 'available') {
                    throw new Error("Selected agent is no longer available.");
                }

                tx.update(parcelRef, { agentId: selectedAgent, status: 'assigned' });
                tx.update(agentRef, { availability: 'busy', currentJobId: parcel.id });
            });

            toast({ title: "Success", description: `Parcel assigned to agent.` });
            onAssign();

        } catch (error: any) {
            toast({ title: "Assignment Failed", description: error.message, variant: "destructive" });
        } finally {
            onOpenChange(false);
        }
    };

    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Select an available agent to assign this delivery.</p>
            <Select onValueChange={setSelectedAgent}>
                <SelectTrigger>
                    <SelectValue placeholder="Choose an agent..." />
                </SelectTrigger>
                <SelectContent>
                    {availableAgents?.filter(a => a.id !== '_init').map(agent => (
                        <SelectItem key={agent.id} value={agent.id}>
                            {agent.firstName} {agent.lastName}
                        </SelectItem>
                    ))}
                    {availableAgents?.filter(a => a.id !== '_init').length === 0 && <p className="p-4 text-sm text-muted-foreground">No online agents.</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedAgent} className="w-full h-12 font-black uppercase tracking-widest text-xs">Confirm Assignment</Button>
        </div>
    );
};


const ParcelActivityItem = ({ parcel, onAssignClick }: { parcel: Parcel, onAssignClick: (parcel: Parcel) => void }) => {
    const firestore = useFirestore();
    const [customerName, setCustomerName] = useState('Loading...');

    useEffect(() => {
        if (!firestore || !parcel.userId) return;
        const userRef = doc(firestore, 'users', parcel.userId);
        getDoc(userRef).then(docSnap => {
            if (docSnap.exists()) {
                setCustomerName(docSnap.data().firstName || 'Customer');
            } else {
                setCustomerName('Unknown User');
            }
        });
    }, [firestore, parcel.userId]);

    return (
        <div className="flex items-center gap-3 py-3 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/20 transition-colors">
            <div className="flex-1 min-w-0">
                <p className="text-sm font-bold truncate">Delivery for {customerName}</p>
                <div className="flex items-center gap-2 mt-1">
                    <Badge variant={parcel.status === 'requested' ? 'destructive' : 'secondary'} className="text-[10px] uppercase px-1.5 h-5">{parcel.status}</Badge>
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-bold">
                        <Clock size={10}/>
                        {parcel.createdAt ? formatDistanceToNow(parcel.createdAt.toDate(), { addSuffix: true }) : 'Just now'}
                    </span>
                </div>
            </div>
            {parcel.status === 'requested' && <Button size="sm" variant="outline" className="h-8 text-[10px] font-black uppercase tracking-widest shadow-sm border-primary/20 text-primary hover:bg-primary hover:text-white" onClick={() => onAssignClick(parcel)}>Assign</Button>}
        </div>
    );
};

const PartnerTrackItem = ({ partner }: { partner: Partner }) => {
    const isOnline = partner.isOnline;
    const Icon = partner.role === 'driver' ? Car : Truck;
    
    return (
        <div className={cn(
            "flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all",
            !isOnline && "opacity-60 grayscale-[0.5]"
        )}>
            <div className="relative shrink-0">
                <Avatar className="size-11 border-2 border-border/50 group-hover:border-primary/30 transition-all">
                    <AvatarImage src={partner.photoUrl} />
                    <AvatarFallback className="font-bold text-xs">{partner.firstName[0]}{partner.lastName[0]}</AvatarFallback>
                </Avatar>
                {isOnline && <span className="absolute bottom-0 right-0 size-3 bg-green-500 rounded-full border-2 border-background shadow-sm animate-pulse"></span>}
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                    <p className="font-bold text-sm truncate">{partner.firstName} {partner.lastName}</p>
                    <Badge variant="outline" className="text-[8px] h-4 font-black uppercase tracking-widest bg-secondary/50">
                        {partner.role}
                    </Badge>
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                    <Icon size={12} className="text-muted-foreground" />
                    <p className="text-[10px] text-muted-foreground font-bold truncate uppercase tracking-tighter">
                        {partner.vehicleDetails?.model || partner.vehicleDetails?.type || 'Standard Fleet'}
                    </p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                    <div className={cn(
                        "size-1.5 rounded-full",
                        partner.availability === 'available' ? "bg-green-500" : (partner.availability === 'busy' ? "bg-orange-500" : "bg-slate-400")
                    )} />
                    <span className="text-[9px] font-black uppercase tracking-widest opacity-70">
                        {partner.availability === 'available' ? 'Ready for order' : (partner.availability === 'busy' ? 'On Mission' : 'Offline')}
                    </span>
                </div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all" />
        </div>
    );
};

export default function DispatchPanel() {
    const firestore = useFirestore();
    const [assigningParcel, setAssigningParcel] = useState<Parcel | null>(null);

    const activeParcelsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(
            collection(firestore, 'parcels'),
            where('status', 'in', ['requested', 'pickup', 'in_transit']),
            orderBy('createdAt', 'desc')
        );
    }, [firestore]);

    const driversQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'drivers'));
    }, [firestore]);

    const agentsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'agents'));
    }, [firestore]);

    const { data: activeParcels } = useCollection<Parcel>(activeParcelsQuery);
    const { data: drivers } = useCollection<Partner>(driversQuery);
    const { data: agents } = useCollection<Partner>(agentsQuery);

    const { onlinePartners, offlinePartners } = useMemo(() => {
        const all = [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
        ];
        return {
            onlinePartners: all.filter(p => p.isOnline),
            offlinePartners: all.filter(p => !p.isOnline),
        };
    }, [drivers, agents]);
    
    const handleAssignClick = (parcel: Parcel) => {
        setAssigningParcel(parcel);
    };

  return (
    <>
    <div className="grid grid-cols-1 lg:grid-cols-3">
        <div className="lg:col-span-1 border-r border-border/50 bg-secondary/5 h-full min-h-[500px] flex flex-col">
             <Tabs defaultValue="activity" className="w-full flex-1 flex flex-col">
                <TabsList className="grid w-full grid-cols-2 rounded-none bg-secondary/20 h-12 border-b border-border/50 shrink-0">
                    <TabsTrigger value="activity" className="font-bold text-[10px] uppercase tracking-[0.2em] data-[state=active]:bg-background">Live Activity</TabsTrigger>
                    <TabsTrigger value="tracking" className="font-bold text-[10px] uppercase tracking-[0.2em] data-[state=active]:bg-background">Fleet Tracking</TabsTrigger>
                </TabsList>
                
                <TabsContent value="activity" className="m-0 flex-1 flex flex-col overflow-hidden">
                     <Tabs defaultValue="parcels" className="w-full flex-1 flex flex-col">
                        <TabsList className="grid w-full grid-cols-4 rounded-none bg-background h-10 border-b border-border/50 shrink-0">
                            <TabsTrigger value="rides" className="hover:text-primary transition-colors"><Car size={14}/></TabsTrigger>
                            <TabsTrigger value="orders" className="hover:text-primary transition-colors"><Utensils size={14}/></TabsTrigger>
                            <TabsTrigger value="parcels" className="relative hover:text-primary transition-colors">
                                <Package size={14}/>
                                {activeParcels && activeParcels.filter(p => p.status === 'requested').length > 0 && <span className="absolute top-1.5 right-1.5 flex h-1.5 w-1.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span><span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary"></span></span>}
                            </TabsTrigger>
                            <TabsTrigger value="jobs" className="hover:text-primary transition-colors"><Wrench size={14}/></TabsTrigger>
                        </TabsList>
                        <div className="flex-1 overflow-y-auto no-scrollbar">
                            <TabsContent value="rides" className="m-0">
                                <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">No active mobility</p>
                            </TabsContent>
                            <TabsContent value="orders" className="m-0">
                                <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">No active culinary</p>
                            </TabsContent>
                            <TabsContent value="parcels" className="m-0">
                                {activeParcels && activeParcels.length > 0 ? (
                                    activeParcels.map(parcel => (
                                        <ParcelActivityItem key={parcel.id} parcel={parcel} onAssignClick={handleAssignClick} />
                                    ))
                                ) : (
                                    <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">No active logistics</p>
                                )}
                            </TabsContent>
                            <TabsContent value="jobs" className="m-0">
                                <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">No active services</p>
                            </TabsContent>
                        </div>
                    </Tabs>
                </TabsContent>

                <TabsContent value="tracking" className="m-0 flex-1 flex flex-col overflow-hidden">
                    <Tabs defaultValue="online" className="w-full flex-1 flex flex-col">
                        <TabsList className="grid w-full grid-cols-2 rounded-none bg-background h-10 border-b border-border/50 shrink-0">
                            <TabsTrigger value="online" className="font-bold text-[8px] uppercase tracking-widest gap-2">
                                <span className="size-1 rounded-full bg-green-500 animate-pulse"></span>
                                Online ({onlinePartners.length})
                            </TabsTrigger>
                            <TabsTrigger value="offline" className="font-bold text-[8px] uppercase tracking-widest gap-2">
                                <span className="size-1 rounded-full bg-slate-400"></span>
                                Offline ({offlinePartners.length})
                            </TabsTrigger>
                        </TabsList>
                        <div className="flex-1 overflow-y-auto no-scrollbar">
                            <TabsContent value="online" className="m-0">
                                {onlinePartners.length > 0 ? (
                                    onlinePartners.map(partner => <PartnerTrackItem key={partner.id} partner={partner} />)
                                ) : (
                                    <div className="p-12 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                        <WifiOff size={24} />
                                        <p className="text-[9px] font-black uppercase tracking-[0.3em]">No Pilots Online</p>
                                    </div>
                                )}
                            </TabsContent>
                            <TabsContent value="offline" className="m-0">
                                 {offlinePartners.length > 0 ? (
                                    offlinePartners.map(partner => <PartnerTrackItem key={partner.id} partner={partner} />)
                                ) : (
                                    <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">All roster online</p>
                                )}
                            </TabsContent>
                        </div>
                    </Tabs>
                </TabsContent>
            </Tabs>
        </div>
        <div className="lg:col-span-2 min-h-[500px]">
            <DriverMap />
        </div>
    </div>
    
    <Dialog open={!!assigningParcel} onOpenChange={(open) => !open && setAssigningParcel(null)}>
        <DialogContent className="max-w-md rounded-2xl p-6 border-none shadow-2xl">
            <DialogHeader className="mb-4">
                <DialogTitle className="font-black text-xl uppercase tracking-tighter flex items-center gap-2">
                    <Activity className="text-primary size-5" /> Manual Dispatch
                </DialogTitle>
                <DialogDescription className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">PARCEL AUDIT #{assigningParcel?.id.substring(0,8).toUpperCase()}</DialogDescription>
            </DialogHeader>
            {assigningParcel && (
                <AssignAgentDialog 
                    parcel={assigningParcel} 
                    onAssign={() => setAssigningParcel(null)}
                    onOpenChange={(open) => !open && setAssigningParcel(null)}
                />
            )}
        </DialogContent>
    </Dialog>
    </>
  );
}
