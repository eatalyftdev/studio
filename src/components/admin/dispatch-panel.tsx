'use client';

import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collectionGroup, query, where, collection } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Package, Utensils, Wrench, User, Clock, AlertCircle } from 'lucide-react';
import DriverMap from './driver-map';
import { Badge } from '../ui/badge';
import LoadingSpinner from '../loading-spinner';

// Simplified types for dispatch items
type Ride = { id: string; userId: string; pickupLocation: string; dropoffLocation: string; status: string; };
type Parcel = { id: string; userId: string; pickupLocation: string; dropoffLocation: string; status: string; };
type HandymanJob = { id: string; userId: string; category: string; description: string; status: string; };

const activeStatuses = ['requested', 'pickup', 'in_transit', 'in_progress', 'accepted'];

function ActivityList({ queryRef, emptyMessage }: { queryRef: any, emptyMessage: string }) {
    const { data, isLoading, error } = useCollection(queryRef);

    if (isLoading) {
        return <div className="text-center p-8">Loading activities...</div>;
    }

    if (error) {
        return <div className="text-center p-8 text-destructive flex items-center justify-center gap-2"><AlertCircle /> Could not load activities. Check Firestore rules.</div>;
    }
    
    // Filter out _init documents if they exist
    const filteredData = data?.filter(item => item.id !== '_init' && item.id !== 'placeholder');

    if (!filteredData || filteredData.length === 0) {
        return <p className="text-center text-muted-foreground p-8">{emptyMessage}</p>;
    }

    return (
        <div className="space-y-3">
            {filteredData.map((item: any) => (
                <Card key={item.id} className="bg-secondary">
                    <CardContent className="p-3 flex justify-between items-center">
                        <div>
                            <p className="font-bold">{item.pickupLocation || item.category || 'Food Order'} to {item.dropoffLocation || item.description.substring(0, 20)}</p>
                            <p className="text-xs text-muted-foreground">User: {item.userId.substring(0, 8)}... &bull; ID: {item.id.substring(0, 8)}...</p>
                        </div>
                        <div className="text-right">
                             <Badge variant="default" className="capitalize">{item.status}</Badge>
                             <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Clock className="h-3 w-3" /> 2 min ago</p>
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}


export default function DispatchPanel() {
    const firestore = useFirestore();

    const ridesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collectionGroup(firestore, 'rides'), where('status', 'in', activeStatuses));
    }, [firestore]);
    
    // NOTE: collectionGroup queries require an index in Firestore. 
    // The emulator will often provide a link in the console to create it.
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


  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
             <Tabs defaultValue="rides">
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
        </div>
        <div className="lg:col-span-2 min-h-[500px]">
            <DriverMap />
        </div>
    </div>
  );
}
