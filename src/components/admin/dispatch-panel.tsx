'use client';

import React, { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Package, Utensils, Wrench, Clock, Wifi, WifiOff } from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy, runTransaction } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { useToast } from '@/hooks/use-toast';

type Parcel = {
  id: string;
  userId: string;
  status: 'requested' | 'pickup' | 'in_transit' | 'delivered' | 'cancelled';
  createdAt: { toDate: () => Date };
};

type Agent = {
    id: string;
    firstName: string;
    lastName: string;
};

const AssignAgentDialog = ({ parcel, onAssign, onOpenChange }: { parcel: Parcel, onAssign: () => void, onOpenChange: (open: boolean) => void }) => {
    const { toast } = useToast();
    const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
    const firestore = useFirestore();

    const agentsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'agents'), where('availability', '==', 'available'));
    }, [firestore]);
    const { data: availableAgents } = useCollection<Agent>(agentsQuery);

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
                    {availableAgents?.map(agent => (
                        <SelectItem key={agent.id} value={agent.id}>
                            {agent.firstName} {agent.lastName}
                        </SelectItem>
                    ))}
                    {availableAgents?.length === 0 && <p className="p-4 text-sm text-muted-foreground">No online agents.</p>}
                </SelectContent>
            </Select>
            <Button onClick={handleAssign} disabled={!selectedAgent} className="w-full">Confirm Assignment</Button>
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
        <div className="flex items-center gap-3 py-3 border-b border-border/50 last:border-b-0 px-4">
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
            {parcel.status === 'requested' && <Button size="sm" variant="outline" className="h-8 text-xs font-bold" onClick={() => onAssignClick(parcel)}>Assign</Button>}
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

    const { data: activeParcels } = useCollection<Parcel>(activeParcelsQuery);
    
    const handleAssignClick = (parcel: Parcel) => {
        setAssigningParcel(parcel);
    };

  return (
    <>
    <div className="grid grid-cols-1 lg:grid-cols-3">
        <div className="lg:col-span-1 border-r border-border/50">
             <Tabs defaultValue="activity" className="w-full">
                <TabsList className="grid w-full grid-cols-2 rounded-none bg-secondary/20 h-14 border-b border-border/50">
                    <TabsTrigger value="activity" className="font-bold text-xs uppercase tracking-widest">Live Activity</TabsTrigger>
                    <TabsTrigger value="tracking" className="font-bold text-xs uppercase tracking-widest">Tracking</TabsTrigger>
                </TabsList>
                <TabsContent value="activity" className="m-0">
                     <Tabs defaultValue="parcels" className="w-full">
                        <TabsList className="grid w-full grid-cols-4 rounded-none bg-background h-12 border-b border-border/50">
                            <TabsTrigger value="rides"><Car size={16}/></TabsTrigger>
                            <TabsTrigger value="orders"><Utensils size={16}/></TabsTrigger>
                            <TabsTrigger value="parcels" className="relative">
                                <Package size={16}/>
                                {activeParcels && activeParcels.filter(p => p.status === 'requested').length > 0 && <span className="absolute top-2 right-2 flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span></span>}
                            </TabsTrigger>
                            <TabsTrigger value="jobs"><Wrench size={16}/></TabsTrigger>
                        </TabsList>
                        <TabsContent value="rides" className="max-h-[400px] overflow-y-auto m-0">
                            <p className="text-center text-muted-foreground text-xs py-12 font-bold uppercase tracking-widest opacity-50">No active rides</p>
                        </TabsContent>
                        <TabsContent value="orders" className="max-h-[400px] overflow-y-auto m-0">
                            <p className="text-center text-muted-foreground text-xs py-12 font-bold uppercase tracking-widest opacity-50">No active orders</p>
                        </TabsContent>
                        <TabsContent value="parcels" className="max-h-[400px] overflow-y-auto m-0">
                            {activeParcels && activeParcels.length > 0 ? (
                                activeParcels.map(parcel => (
                                    <ParcelActivityItem key={parcel.id} parcel={parcel} onAssignClick={handleAssignClick} />
                                ))
                            ) : (
                                <p className="text-center text-muted-foreground text-xs py-12 font-bold uppercase tracking-widest opacity-50">No active deliveries</p>
                            )}
                        </TabsContent>
                        <TabsContent value="jobs" className="max-h-[400px] overflow-y-auto m-0">
                            <p className="text-center text-muted-foreground text-xs py-12 font-bold uppercase tracking-widest opacity-50">No active jobs</p>
                        </TabsContent>
                    </Tabs>
                </TabsContent>
                <TabsContent value="tracking" className="m-0">
                    <div className="p-6 text-center">
                        <Wifi className="mx-auto size-12 text-muted-foreground mb-4 opacity-20" />
                        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Initializing GPS Trackers...</p>
                    </div>
                </TabsContent>
            </Tabs>
        </div>
        <div className="lg:col-span-2 min-h-[500px]">
            <DriverMap />
        </div>
    </div>
    
    <Dialog open={!!assigningParcel} onOpenChange={(open) => !open && setAssigningParcel(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
            <DialogHeader>
                <DialogTitle className="font-black text-xl uppercase tracking-tighter">Assign Delivery</DialogTitle>
                <DialogDescription className="font-mono text-[10px]">PARCEL #{assigningParcel?.id.substring(0,8).toUpperCase()}</DialogDescription>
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
