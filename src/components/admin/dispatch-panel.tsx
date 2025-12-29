
'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Package, Utensils, Wrench, Clock, Wifi, WifiOff, User } from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, orderBy, runTransaction } from 'firebase/firestore';
import { formatDistanceToNow } from 'date-fns';
import { Button } from '../ui/button';
import { useRouter } from 'next/navigation';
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
        return query(collection(firestore, 'agents'), where('isAvailable', '==', true));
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

                if (!parcelSnap.exists() || parcelSnap.data().status !== 'requested') {
                    throw new Error("Parcel is no longer available for assignment.");
                }
                if (!agentSnap.exists() || !agentSnap.data().isAvailable) {
                    throw new Error("Selected agent is no longer available.");
                }

                tx.update(parcelRef, { agentId: selectedAgent, status: 'assigned' });
                tx.update(agentRef, { isAvailable: false, activeParcelId: parcel.id });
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
            <p>Select an available agent to assign this delivery to.</p>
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
            <Button onClick={handleAssign} disabled={!selectedAgent}>Confirm Assignment</Button>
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
        <div className="flex items-center gap-3 py-3 border-b border-border last:border-b-0">
            <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">New delivery for {customerName}</p>
                <div className="flex items-center gap-2 mt-1">
                    <Badge variant={parcel.status === 'requested' ? 'destructive' : 'secondary'} className="capitalize">{parcel.status}</Badge>
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3"/>
                        {formatDistanceToNow(parcel.createdAt.toDate(), { addSuffix: true })}
                    </span>
                </div>
            </div>
            {parcel.status === 'requested' && <Button size="sm" onClick={() => onAssignClick(parcel)}>Assign</Button>}
        </div>
    );
};

function ActivityList({ parcels, emptyMessage, onAssignClick }: { parcels: Parcel[], emptyMessage: string, onAssignClick: (parcel: Parcel) => void }) {
    if (!parcels || parcels.length === 0) {
        return <p className="text-center text-muted-foreground p-8">{emptyMessage}</p>;
    }
    return (
        <div className="space-y-1">
            {parcels.map(parcel => (
                <ParcelActivityItem key={parcel.id} parcel={parcel} onAssignClick={onAssignClick} />
            ))}
        </div>
    );
}

function FleetList({ status }: { status: 'online' | 'offline' }) {
    const emptyMessage = status === 'online' ? 'No one is currently online.' : 'Everyone is online.';
    return <p className="text-center text-muted-foreground p-8">{emptyMessage}</p>;
}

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

    const handleAssignSuccess = () => {
        // This will be called on successful assignment to refresh data if needed,
        // but real-time listeners should handle it automatically.
    };

  return (
    <>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
             <Tabs defaultValue="activity">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="activity">Live Activity</TabsTrigger>
                    <TabsTrigger value="tracking">Fleet Tracking</TabsTrigger>
                </TabsList>
                <TabsContent value="activity">
                     <Tabs defaultValue="parcels" className="mt-4">
                        <TabsList className="grid w-full grid-cols-4">
                            <TabsTrigger value="rides"><Car /></TabsTrigger>
                            <TabsTrigger value="orders"><Utensils /></TabsTrigger>
                            <TabsTrigger value="parcels">
                                <Package />
                                {activeParcels && activeParcels.filter(p => p.status === 'requested').length > 0 && <span className="absolute -top-1 -right-1 flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span></span>}
                            </TabsTrigger>
                            <TabsTrigger value="jobs"><Wrench /></TabsTrigger>
                        </TabsList>
                        <TabsContent value="rides" className="max-h-[450px] overflow-y-auto pr-2">
                            <p className="text-center text-muted-foreground p-8">No active rides.</p>
                        </TabsContent>
                        <TabsContent value="orders" className="max-h-[450px] overflow-y-auto pr-2">
                            <p className="text-center text-muted-foreground p-8">No active food orders.</p>
                        </TabsContent>
                        <TabsContent value="parcels" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList 
                                parcels={activeParcels || []} 
                                emptyMessage="No active parcel deliveries." 
                                onAssignClick={handleAssignClick}
                            />
                        </TabsContent>
                        <TabsContent value="jobs" className="max-h-[450px] overflow-y-auto pr-2">
                            <p className="text-center text-muted-foreground p-8">No active handyman jobs.</p>
                        </TabsContent>
                    </Tabs>
                </TabsContent>
                <TabsContent value="tracking">
                    <Tabs defaultValue="online" className="mt-4">
                         <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="online" className="gap-2"><Wifi /> Online</TabsTrigger>
                            <TabsTrigger value="offline" className="gap-2"><WifiOff /> Offline</TabsTrigger>
                         </TabsList>
                         <TabsContent value="online" className="max-h-[450px] overflow-y-auto pr-2">
                            <FleetList status="online" />
                         </TabsContent>
                         <TabsContent value="offline" className="max-h-[450px] overflow-y-auto pr-2">
                            <FleetList status="offline" />
                         </TabsContent>
                    </Tabs>
                </TabsContent>
            </Tabs>
        </div>
        <div className="lg:col-span-2 min-h-[500px]">
            <DriverMap />
        </div>
    </div>
    
    <Dialog open={!!assigningParcel} onOpenChange={(open) => !open && setAssigningParcel(null)}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Assign Parcel #{assigningParcel?.id.substring(0,6)}</DialogTitle>
                <DialogDescription>Select an available agent to assign this delivery.</DialogDescription>
            </DialogHeader>
            {assigningParcel && (
                <AssignAgentDialog 
                    parcel={assigningParcel} 
                    onAssign={handleAssignSuccess}
                    onOpenChange={(open) => !open && setAssigningParcel(null)}
                />
            )}
        </DialogContent>
    </Dialog>
    </>
  );
}
