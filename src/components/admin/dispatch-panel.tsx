'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Package, Utensils, Wrench, Clock, Wifi, WifiOff, ShieldCheck, User, Truck, ChevronRight, Activity } from 'lucide-react';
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

type Parcel = {
  id: string;
  userId: string;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled';
  createdAt: any;
};

type Ride = {
    id: string;
    userId: string;
    status: 'searching' | 'matched' | 'driver_arriving' | 'in_progress' | 'completed' | 'cancelled';
    pickupAddress: string;
    createdAt: any;
};

type FoodOrder = {
    id: string;
    userId: string;
    vendorId: string;
    status: string;
    orderDate: any;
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

const AssignPartnerDialog = ({ item, type, onAssign, onOpenChange }: { item: any, type: 'ride' | 'parcel' | 'food', onAssign: () => void, onOpenChange: (open: boolean) => void }) => {
    const { toast } = useToast();
    const [selectedPartner, setSelectedPartner] = useState<string | null>(null);
    const firestore = useFirestore();
    const [isSubmitting, setIsSubmitting] = useState(false);

    const partnerRole = type === 'ride' ? 'drivers' : 'agents';
    const partnersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, partnerRole), where('availability', '==', 'available'));
    }, [firestore, partnerRole]);
    
    const { data: availablePartners } = useCollection<Partner>(partnersQuery);

    const handleAssign = async () => {
        if (!selectedPartner || !firestore) return;
        setIsSubmitting(true);

        try {
            await runTransaction(firestore, async (tx) => {
                let itemRef;
                if (type === 'ride') {
                    itemRef = doc(firestore, 'rides', item.id);
                } else if (type === 'parcel') {
                    itemRef = doc(firestore, 'parcels', item.id);
                } else {
                    itemRef = doc(firestore, 'vendors', item.vendorId, 'food_orders', item.id);
                }

                const partnerRef = doc(firestore, partnerRole, selectedPartner);
                
                const itemSnap = await tx.get(itemRef);
                const partnerSnap = await tx.get(partnerRef);

                if (!itemSnap.exists()) throw new Error("Request not found.");
                if (!partnerSnap.exists() || partnerSnap.data()?.availability !== 'available') {
                    throw new Error("Partner is no longer available.");
                }

                tx.update(itemRef, { 
                    [type === 'ride' ? 'driverId' : 'agentId']: selectedPartner, 
                    status: type === 'ride' ? 'matched' : (type === 'parcel' ? 'assigned' : 'out_for_delivery'),
                    assignedBy: 'dispatch'
                });
                
                tx.update(partnerRef, { 
                    availability: 'busy', 
                    currentJobId: item.id 
                });
            });

            toast({ title: "Assignment Successful", description: `Partner linked to ${type} request.` });
            onAssign();
        } catch (error: any) {
            toast({ title: "Dispatch Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsSubmitting(false);
            onOpenChange(false);
        }
    };

    return (
        <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Select an available {type === 'ride' ? 'pilot' : 'courier'} for this manual dispatch.</p>
            <Select onValueChange={setSelectedPartner}>
                <SelectTrigger className="h-12 rounded-xl">
                    <SelectValue placeholder={`Select a ${type === 'ride' ? 'pilot' : 'courier'}...`} />
                </SelectTrigger>
                <SelectContent>
                    {availablePartners?.filter(p => p.id !== '_init').map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.firstName} {p.lastName}</SelectItem>
                    ))}
                    {availablePartners?.filter(p => p.id !== '_init').length === 0 && <p className="p-4 text-center text-xs font-bold text-muted-foreground uppercase tracking-widest">No online partners</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedPartner || isSubmitting} className="w-full h-12 font-black uppercase tracking-widest text-xs">
                {isSubmitting ? 'Syncing...' : 'Deploy Partner'}
            </Button>
        </div>
    );
};

const ActivityItem = ({ item, type, onAssignClick }: { item: any, type: 'ride' | 'parcel' | 'food', onAssignClick: (item: any, type: 'ride' | 'parcel' | 'food') => void }) => {
    const firestore = useFirestore();
    const [customerName, setCustomerName] = useState('Loading...');

    useEffect(() => {
        if (!firestore || !item.userId) return;
        const userRef = doc(firestore, 'users', item.userId);
        getDoc(userRef).then(docSnap => {
            if (docSnap.exists()) {
                setCustomerName(docSnap.data().firstName || 'Customer');
            } else {
                setCustomerName('Unknown');
            }
        });
    }, [firestore, item.userId]);

    const getSafeDate = (val: any): Date | null => {
        if (!val) return null;
        if (typeof val.toDate === 'function') return val.toDate();
        if (typeof val.seconds === 'number') return new Date(val.seconds * 1000);
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : d;
    };

    const dateVal = item.createdAt || item.orderDate;
    const safeDate = getSafeDate(dateVal);
    const isPending = item.status === 'requested' || item.status === 'searching' || item.status === 'pending';

    return (
        <div className="flex items-center gap-3 py-3 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/20 transition-colors">
            <div className="flex-1 min-w-0">
                <p className="text-sm font-bold truncate capitalize">{type} for {customerName}</p>
                <div className="flex items-center gap-2 mt-1">
                    <Badge variant={isPending ? 'destructive' : 'secondary'} className="text-[10px] uppercase px-1.5 h-5">{item.status}</Badge>
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-bold">
                        <Clock size={10}/>
                        {safeDate ? `${format(safeDate, 'p')} (${formatDistanceToNow(safeDate, { addSuffix: true })})` : 'Recently'}
                    </span>
                </div>
            </div>
            {isPending && (
                <Button size="sm" variant="outline" className="h-8 text-[10px] font-black uppercase tracking-widest shadow-sm border-primary/20 text-primary hover:bg-primary hover:text-white" onClick={() => onAssignClick(item, type)}>
                    Assign
                </Button>
            )}
        </div>
    );
};

const PartnerTrackItem = ({ partner, presenceState }: { partner: Partner, presenceState?: string }) => {
    const isTrulyOnline = partner.isOnline && presenceState === 'online';
    const Icon = partner.role === 'driver' ? Car : Truck;
    
    return (
        <div className={cn(
            "flex items-center gap-4 py-4 border-b border-border/50 last:border-b-0 px-4 group hover:bg-secondary/30 transition-all",
            !isTrulyOnline && "opacity-60 grayscale-[0.5]"
        )}>
            <div className="relative shrink-0">
                <Avatar className="size-11 border-2 border-border/50 group-hover:border-primary/30 transition-all">
                    <AvatarImage src={partner.photoUrl} />
                    <AvatarFallback className="font-bold text-xs">{partner.firstName[0]}{partner.lastName[0]}</AvatarFallback>
                </Avatar>
                {isTrulyOnline && <span className="absolute bottom-0 right-0 size-3 bg-green-500 rounded-full border-2 border-background shadow-sm animate-pulse"></span>}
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
                        isTrulyOnline && partner.availability === 'available' ? "bg-green-500" : (isTrulyOnline ? "bg-orange-500" : "bg-slate-400")
                    )} />
                    <span className="text-[9px] font-black uppercase tracking-widest opacity-70">
                        {isTrulyOnline && partner.availability === 'available' ? 'Ready for order' : (isTrulyOnline ? 'On Mission' : 'Offline')}
                    </span>
                </div>
            </div>
            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all" />
        </div>
    );
};

export default function DispatchPanel() {
    const firestore = useFirestore();
    const presence = useRtdbPresence();
    const [assigningItem, setAssigningItem] = useState<{item: any, type: 'ride' | 'parcel' | 'food'} | null>(null);

    // Queries for all pending requests across the board
    const activeParcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), where('status', 'in', ['requested', 'pickup', 'in_transit']), orderBy('createdAt', 'desc')) : null, [firestore]);
    const activeRidesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), where('status', 'in', ['searching', 'matched', 'driver_arriving', 'in_progress']), orderBy('createdAt', 'desc')) : null, [firestore]);
    const activeOrdersQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'ready', 'out_for_delivery']), orderBy('orderDate', 'desc')) : null, [firestore]);

    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers')) : null, [firestore]);
    const agentsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'agents')) : null, [firestore]);

    const { data: activeParcels } = useCollection<Parcel>(activeParcelsQuery);
    const { data: activeRides } = useCollection<Ride>(activeRidesQuery);
    const { data: activeOrders } = useCollection<FoodOrder>(activeOrdersQuery);
    const { data: drivers } = useCollection<Partner>(driversQuery);
    const { data: agents } = useCollection<Partner>(agentsQuery);

    const { onlinePartners, offlinePartners } = useMemo(() => {
        const all = [
            ...(drivers?.filter(d => d.id !== '_init').map(d => ({ ...d, role: 'driver' as const })) || []),
            ...(agents?.filter(a => a.id !== '_init').map(a => ({ ...a, role: 'agent' as const })) || [])
        ];
        return {
            onlinePartners: all.filter(p => {
                const rtdbState = presence[p.role]?.[p.id]?.state;
                return p.isOnline === true && rtdbState === 'online';
            }),
            offlinePartners: all.filter(p => {
                const rtdbState = presence[p.role]?.[p.id]?.state;
                return p.isOnline !== true || rtdbState !== 'online';
            }),
        };
    }, [drivers, agents, presence]);
    
    const handleAssignTrigger = (item: any, type: 'ride' | 'parcel' | 'food') => {
        setAssigningItem({ item, type });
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
                            <TabsTrigger value="rides" className="relative hover:text-primary transition-colors">
                                <Car size={14}/>
                                {activeRides?.filter(r => r.status === 'searching').length ? <span className="absolute top-1.5 right-1.5 size-1.5 bg-primary rounded-full animate-pulse"></span> : null}
                            </TabsTrigger>
                            <TabsTrigger value="orders" className="relative hover:text-primary transition-colors">
                                <Utensils size={14}/>
                                {activeOrders?.filter(o => o.status === 'pending').length ? <span className="absolute top-1.5 right-1.5 size-1.5 bg-primary rounded-full animate-pulse"></span> : null}
                            </TabsTrigger>
                            <TabsTrigger value="parcels" className="relative hover:text-primary transition-colors">
                                <Package size={14}/>
                                {activeParcels?.filter(p => p.status === 'requested').length ? <span className="absolute top-1.5 right-1.5 size-1.5 bg-primary rounded-full animate-pulse"></span> : null}
                            </TabsTrigger>
                            <TabsTrigger value="jobs" className="hover:text-primary transition-colors"><Wrench size={14}/></TabsTrigger>
                        </TabsList>
                        <div className="flex-1 overflow-y-auto no-scrollbar">
                            <TabsContent value="rides" className="m-0">
                                {activeRides && activeRides.length > 0 ? (
                                    activeRides.map(ride => <ActivityItem key={ride.id} item={ride} type="ride" onAssignClick={handleAssignTrigger} />)
                                ) : <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">No active mobility</p>}
                            </TabsContent>
                            <TabsContent value="orders" className="m-0">
                                 {activeOrders && activeOrders.length > 0 ? (
                                    activeOrders.map(order => <ActivityItem key={order.id} item={order} type="food" onAssignClick={handleAssignTrigger} />)
                                ) : <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">No active culinary</p>}
                            </TabsContent>
                            <TabsContent value="parcels" className="m-0">
                                {activeParcels && activeParcels.length > 0 ? (
                                    activeParcels.map(parcel => (
                                        <ActivityItem key={parcel.id} item={parcel} type="parcel" onAssignClick={handleAssignTrigger} />
                                    ))
                                ) : <p className="text-center text-muted-foreground text-[9px] py-16 font-black uppercase tracking-[0.3em] opacity-30">No active logistics</p>}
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
                                    onlinePartners.map(partner => <PartnerTrackItem key={partner.id} partner={partner} presenceState={presence[partner.role]?.[partner.id]?.state} />)
                                ) : (
                                    <div className="p-12 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                        <WifiOff size={24} />
                                        <p className="text-[9px] font-black uppercase tracking-[0.3em]">No Pilots Online</p>
                                    </div>
                                )}
                            </TabsContent>
                            <TabsContent value="offline" className="m-0">
                                 {offlinePartners.length > 0 ? (
                                    offlinePartners.map(partner => <PartnerTrackItem key={partner.id} partner={partner} presenceState={presence[partner.role]?.[partner.id]?.state} />)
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
    
    <Dialog open={!!assigningItem} onOpenChange={(open) => !open && setAssigningItem(null)}>
        <DialogContent className="max-w-md rounded-2xl p-6 border-none shadow-2xl">
            <DialogHeader className="mb-4">
                <DialogTitle className="font-black text-xl uppercase tracking-tighter flex items-center gap-2">
                    <Activity className="text-primary size-5" /> Manual Dispatch
                </DialogTitle>
                <DialogDescription className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{assigningItem?.type.toUpperCase()} AUDIT #{assigningItem?.item.id.substring(0,8).toUpperCase()}</DialogDescription>
            </DialogHeader>
            {assigningItem && (
                <AssignPartnerDialog 
                    item={assigningItem.item} 
                    type={assigningItem.type}
                    onAssign={() => setAssigningItem(null)}
                    onOpenChange={(open) => !open && setAssigningItem(null)}
                />
            )}
        </DialogContent>
    </Dialog>
    </>
  );
}
