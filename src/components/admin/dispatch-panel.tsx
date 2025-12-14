
'use client';

import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collectionGroup, query, where, collection } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Package, Utensils, Wrench, User, Clock, AlertCircle, Users, Wifi, WifiOff } from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';

type DispatchItem = {
    id: string;
    userId: string;
    status: string;
    pickupLocation?: string;
    category?: string;
    description?: string;
    dropoffLocation?: string;
    createdAt?: {
        toDate: () => Date;
    };
};

type Driver = {
    id: string;
    firstName: string;
    lastName: string;
    status: 'online' | 'offline' | 'pending_approval';
    lastSeen: {
        toDate: () => Date;
    }
};

function formatRelativeTime(date: Date) {
    const now = new Date();
    const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
    const minutes = Math.round(seconds / 60);

    if (seconds < 60) {
        return `${seconds}s ago`;
    }
    return `${minutes} min ago`;
}

function ActivityList({ queryRef, emptyMessage }: { queryRef: any, emptyMessage: string }) {
    const { data, isLoading, error } = useCollection<DispatchItem>(queryRef);

    if (isLoading) {
        return <div className="text-center p-8">Loading activities...</div>;
    }

    if (error) {
        return <div className="text-center p-8 text-destructive flex items-center justify-center gap-2"><AlertCircle /> Could not load activities. Check Firestore rules.</div>;
    }
    
    const filteredData = data?.filter(item => item.id !== '_init' && item.id !== 'placeholder');

    if (!filteredData || filteredData.length === 0) {
        return <p className="text-center text-muted-foreground p-8">{emptyMessage}</p>;
    }

    return (
        <div className="space-y-3">
            {filteredData.map((item) => (
                <Card key={item.id} className="bg-secondary">
                    <CardContent className="p-3 flex justify-between items-center">
                        <div>
                            <p className="font-bold">{item.pickupLocation || item.category || 'Food Order'} to {item.dropoffLocation || item.description?.substring(0, 20)}</p>
                            <p className="text-xs text-muted-foreground">User: {item.userId.substring(0, 8)}... &bull; ID: {item.id.substring(0, 8)}...</p>
                        </div>
                        <div className="text-right">
                             <Badge variant="default" className="capitalize">{item.status}</Badge>
                             {item.createdAt && (
                                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Clock className="h-3 w-3" /> {formatRelativeTime(item.createdAt.toDate())}</p>
                             )}
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}

function DriverList({ queryRef, emptyMessage }: { queryRef: any, emptyMessage: string }) {
    const { data, isLoading, error } = useCollection<Driver>(queryRef);

    if (isLoading) {
        return <div className="text-center p-8">Loading drivers...</div>;
    }

    if (error) {
        return <div className="text-center p-8 text-destructive flex items-center justify-center gap-2"><AlertCircle /> Could not load drivers.</div>;
    }

    if (!data || data.length === 0) {
        return <p className="text-center text-muted-foreground p-8">{emptyMessage}</p>;
    }

    return (
        <div className="space-y-3">
            {data.map((driver) => (
                <Card key={driver.id} className="bg-secondary">
                    <CardContent className="p-3 flex justify-between items-center">
                         <div>
                            <p className="font-bold">{driver.firstName} {driver.lastName}</p>
                            {driver.lastSeen && (
                                <p className="text-xs text-muted-foreground mt-1">Last seen: {formatRelativeTime(driver.lastSeen.toDate())}</p>
                            )}
                        </div>
                        <Badge variant={driver.status === 'online' ? 'default' : 'secondary'} className="capitalize">{driver.status}</Badge>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}

export default function DispatchPanel() {
    const firestore = useFirestore();

    const activeStatuses = ['requested', 'pickup', 'in_transit', 'in_progress', 'accepted'];

    const ridesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collectionGroup(firestore, 'rides'), where('status', 'in', activeStatuses));
    }, [firestore]);
    
    const foodOrdersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collectionGroup(firestore, 'food_orders'), where('status', 'in', ['pending', 'preparing', 'out for delivery']));
    }, [firestore]);

    const parcelsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'parcels'), where('status', 'in', activeStatuses));
    }, [firestore]);

    const handymanJobsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'handyman_jobs'), where('status', 'in', ['requested', 'confirmed', 'in_progress']));
    }, [firestore]);

    const onlineDriversQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'drivers'), where('status', '==', 'online'));
    }, [firestore]);

    const offlineDriversQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'drivers'), where('status', '==', 'offline'));
    }, [firestore]);


  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
             <Tabs defaultValue="activity">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="activity">Live Activity</TabsTrigger>
                    <TabsTrigger value="tracking">Driver Tracking</TabsTrigger>
                </TabsList>
                <TabsContent value="activity">
                     <Tabs defaultValue="rides" className="mt-4">
                        <TabsList className="grid w-full grid-cols-4">
                            <TabsTrigger value="rides"><Car /></TabsTrigger>
                            <TabsTrigger value="orders"><Utensils /></TabsTrigger>
                            <TabsTrigger value="parcels"><Package /></TabsTrigger>
                            <TabsTrigger value="jobs"><Wrench /></TabsTrigger>
                        </TabsList>
                        <TabsContent value="rides" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList queryRef={ridesQuery} emptyMessage="No active rides." />
                        </TabsContent>
                        <TabsContent value="orders" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList queryRef={foodOrdersQuery} emptyMessage="No active food orders." />
                        </TabsContent>
                        <TabsContent value="parcels" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList queryRef={parcelsQuery} emptyMessage="No active parcel deliveries." />
                        </TabsContent>
                        <TabsContent value="jobs" className="max-h-[450px] overflow-y-auto pr-2">
                            <ActivityList queryRef={handymanJobsQuery} emptyMessage="No active handyman jobs." />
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
                            <DriverList queryRef={onlineDriversQuery} emptyMessage="No drivers are currently online." />
                         </TabsContent>
                         <TabsContent value="offline" className="max-h-[450px] overflow-y-auto pr-2">
                            <DriverList queryRef={offlineDriversQuery} emptyMessage="All drivers are online." />
                         </TabsContent>
                    </Tabs>
                </TabsContent>
            </Tabs>
        </div>
        <div className="lg:col-span-2 min-h-[500px]">
            <DriverMap />
        </div>
    </div>
  );
}
