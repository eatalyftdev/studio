'use client';

import React, { useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '../ui/button';
import { ArrowRight, Car, Utensils, Package, Bus, Wrench, KeyRound, BedDouble, Ticket, Truck, Sparkles, Building, User as UserIcon } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '../ui/badge';

type Activity = {
    id: string;
    type: string;
    description: string;
    timestamp: Date;
    amount?: number;
    icon: React.ElementType;
    status?: string;
};

const iconMap: { [key: string]: React.ElementType } = {
    'New User': UserIcon,
    'New Driver': Car,
    'New Vendor': Utensils,
    'Ride Request': Car,
    'Food Order': Utensils,
};

const statusColorMap: { [key: string]: string } = {
    completed: 'bg-green-500/10 text-green-400 border-green-500/20',
    delivered: 'bg-green-500/10 text-green-400 border-green-500/20',
    requested: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    pending: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    cancelled: 'bg-destructive/10 text-destructive border-destructive/20',
    in_progress: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
};


export default function ActivityFeed() {
    const { user } = useUser();
    const firestore = useFirestore();

    // --- Data Fetching ---
    const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users'), orderBy('createdAt', 'desc'), limit(5)) : null, [firestore]);
    const driversQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'drivers'), orderBy('createdAt', 'desc'), limit(5)) : null, [firestore]);
    const vendorsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'vendors'), orderBy('createdAt', 'desc'), limit(5)) : null, [firestore]);
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'), limit(5)) : null, [firestore]);
    const ordersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'food_orders'), orderBy('orderDate', 'desc'), limit(5)) : null, [firestore]);
    
    const { data: users, isLoading: usersLoading } = useCollection(usersQuery);
    const { data: drivers, isLoading: driversLoading } = useCollection(driversQuery);
    const { data: vendors, isLoading: vendorsLoading } = useCollection(vendorsQuery);
    const { data: rides, isLoading: ridesLoading } = useCollection(ridesQuery);
    const { data: orders, isLoading: ordersLoading } = useCollection(ordersQuery);

    const activities = useMemo(() => {
        const allActivities: Activity[] = [];

        users?.forEach(u => allActivities.push({
            id: `user-${u.id}`,
            type: 'New User',
            description: `${u.firstName} ${u.lastName} joined the platform.`,
            timestamp: u.createdAt?.toDate() || new Date(),
            icon: UserIcon,
        }));
        
        drivers?.forEach(d => allActivities.push({
            id: `driver-${d.id}`,
            type: 'New Driver',
            description: `${d.firstName} ${d.lastName} applied to be a driver.`,
            timestamp: d.createdAt?.toDate() || new Date(),
            icon: Car,
            status: d.status
        }));
        
        vendors?.forEach(v => allActivities.push({
            id: `vendor-${v.id}`,
            type: 'New Vendor',
            description: `${v.name} registered as a new vendor.`,
            timestamp: v.createdAt?.toDate() || new Date(),
            icon: Utensils,
            status: v.status,
        }));
        
        rides?.forEach(r => allActivities.push({
            id: `ride-${r.id}`,
            type: 'Ride Request',
            description: `From ${r.pickupLocation} to ${r.dropoffLocation}`,
            timestamp: r.createdAt?.toDate() || new Date(),
            amount: r.fare,
            icon: Car,
            status: r.status,
        }));
        
        orders?.forEach(o => allActivities.push({
            id: `order-${o.id}`,
            type: 'Food Order',
            description: `Order from vendor #${o.vendorId.substring(0,4)}`,
            timestamp: o.orderDate?.toDate() || new Date(),
            amount: o.totalAmount,
            icon: Utensils,
            status: o.status,
        }));

        return allActivities.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 10);

    }, [users, drivers, vendors, rides, orders]);

    const isLoading = usersLoading || driversLoading || vendorsLoading || ridesLoading || ordersLoading;

    return (
        <Card className="col-span-1 lg:col-span-3">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>
              A live feed of the most recent events across the platform.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
             {isLoading && <p>Loading activity...</p>}
             {!isLoading && activities.length === 0 && <p>No recent activity.</p>}
             {!isLoading && activities.map(activity => {
                 const Icon = activity.icon;
                 return (
                    <div key={activity.id} className="flex items-center">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                            <Icon className="h-5 w-5" />
                        </div>
                        <div className="ml-4 space-y-1">
                            <p className="text-sm font-medium leading-none">{activity.type}</p>
                            <p className="text-sm text-muted-foreground">{activity.description}</p>
                        </div>
                        <div className="ml-auto text-right">
                             {activity.amount && <p className="font-bold text-sm">₣{activity.amount.toFixed(2)}</p>}
                             <p className="text-xs text-muted-foreground">{formatDistanceToNow(activity.timestamp, { addSuffix: true })}</p>
                             {activity.status && <Badge className={`text-xs capitalize mt-1 ${statusColorMap[activity.status] || 'bg-secondary text-secondary-foreground'}`}>{activity.status}</Badge>}
                        </div>
                    </div>
                 )
             })}
          </CardContent>
        </Card>
    );
}