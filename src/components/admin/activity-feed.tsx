'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Receipt, UserPlus, AlertTriangle, Truck, Clock, Car, Utensils, Package, Wallet, ChevronRight } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '../ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, collectionGroup, query, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '../loading-spinner';

type ActivityItem = {
    id: string;
    type: 'ride' | 'parcel' | 'food' | 'signup' | 'transaction';
    title: string;
    subtitle: string;
    status: string;
    timestamp: Date;
    amount?: number;
};

export default function ActivityFeed() {
    const firestore = useFirestore();

    // 1. Define real-time queries for various ecosystem events
    const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users'), orderBy('createdAt', 'desc'), limit(5)) : null, [firestore]);
    const ridesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'rides'), orderBy('createdAt', 'desc'), limit(5)) : null, [firestore]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc'), limit(5)) : null, [firestore]);
    const ordersQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'food_orders'), orderBy('orderDate', 'desc'), limit(5)) : null, [firestore]);
    const transactionsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(5)) : null, [firestore]);

    const { data: users, isLoading: usersLoading } = useCollection(usersQuery);
    const { data: rides, isLoading: ridesLoading } = useCollection(ridesQuery);
    const { data: parcels, isLoading: parcelsLoading } = useCollection(parcelsQuery);
    const { data: orders, isLoading: ordersLoading } = useCollection(ordersQuery);
    const { data: transactions, isLoading: transactionsLoading } = useCollection(transactionsQuery);

    // 2. Merge and sort all activities by timestamp
    const activities = useMemo(() => {
        const merged: ActivityItem[] = [];

        const getSafeDate = (val: any) => {
            if (!val) return new Date(0);
            if (val.toDate) return val.toDate();
            if (val.seconds) return new Date(val.seconds * 1000);
            return new Date(val);
        };

        users?.filter(u => u.id !== '_init').forEach(u => {
            merged.push({
                id: u.id,
                type: 'signup',
                title: 'New Account',
                subtitle: `${u.firstName} ${u.lastName} joined`,
                status: 'Verified',
                timestamp: getSafeDate(u.createdAt)
            });
        });

        rides?.filter(r => r.id !== '_init').forEach(r => {
            merged.push({
                id: r.id,
                type: 'ride',
                title: 'Ride Request',
                subtitle: `To ${r.dropoffLocation || r.dropoffAddress || 'Destination'}`,
                status: r.status,
                amount: r.fare,
                timestamp: getSafeDate(r.createdAt)
            });
        });

        parcels?.filter(p => p.id !== '_init').forEach(p => {
            merged.push({
                id: p.id,
                type: 'parcel',
                title: 'Parcel Logic',
                subtitle: `From ${p.pickupLocation?.split(',')[0]}`,
                status: p.status,
                amount: p.price,
                timestamp: getSafeDate(p.createdAt)
            });
        });

        orders?.filter(o => o.id !== '_init').forEach(o => {
            merged.push({
                id: o.id,
                type: 'food',
                title: 'Eatz Order',
                subtitle: `Order #${o.id.substring(0,6)}`,
                status: o.status,
                amount: o.totalAmount,
                timestamp: getSafeDate(o.orderDate)
            });
        });

        transactions?.filter(t => t.id !== '_init' && (t.type === 'credit' || t.type === 'payment')).forEach(t => {
            merged.push({
                id: t.id,
                type: 'transaction',
                title: t.serviceType || 'Wallet TopUp',
                subtitle: t.details || 'Financial Settlement',
                status: t.status,
                amount: t.amount,
                timestamp: getSafeDate(t.transactionDate)
            });
        });

        return merged.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 8);
    }, [users, rides, parcels, orders, transactions]);

    const getIconConfig = (type: ActivityItem['type']) => {
        switch (type) {
            case 'signup': return { icon: UserPlus, color: 'text-blue-500', bg: 'bg-blue-500/10' };
            case 'ride': return { icon: Car, color: 'text-primary', bg: 'bg-primary/10' };
            case 'parcel': return { icon: Package, color: 'text-orange-500', bg: 'bg-orange-500/10' };
            case 'food': return { icon: Utensils, color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
            case 'transaction': return { icon: Wallet, color: 'text-green-500', bg: 'bg-green-500/10' };
            default: return { icon: Receipt, color: 'text-gray-500', bg: 'bg-gray-500/10' };
        }
    };

    const isLoading = usersLoading || ridesLoading || parcelsLoading || ordersLoading || transactionsLoading;

    return (
        <Card className="col-span-1 lg:col-span-3 border-none shadow-sm h-full overflow-hidden bg-card">
          <CardHeader className="pb-4 bg-secondary/30 border-b border-border/10">
            <div className="flex items-center justify-between">
                <div>
                    <CardTitle className="text-xl font-black">Ecosystem Pulse</CardTitle>
                    <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">
                        Real-time platform events
                    </CardDescription>
                </div>
                {isLoading && <Clock className="animate-spin size-4 text-primary" />}
            </div>
          </CardHeader>
          <CardContent className="px-0">
             <div className="flex flex-col">
                {activities.length > 0 ? (
                    activities.map((activity, index) => {
                        const { icon: Icon, color, bg } = getIconConfig(activity.type);
                        return (
                            <div 
                                key={`${activity.type}-${activity.id}`} 
                                className={cn(
                                    "flex items-center gap-4 px-6 py-4 transition-all hover:bg-secondary/50 cursor-pointer group",
                                    index !== activities.length - 1 && "border-b border-border/50"
                                )}
                            >
                                <div className={cn("size-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm transition-transform group-hover:scale-110", bg, color)}>
                                    <Icon className="size-5" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-baseline mb-0.5">
                                        <p className="text-sm font-bold truncate pr-2 uppercase tracking-tighter">{activity.title}</p>
                                        <span className="text-[9px] font-black text-muted-foreground whitespace-nowrap flex items-center gap-1 uppercase opacity-60">
                                            {formatDistanceToNow(activity.timestamp, { addSuffix: false }).replace('about ', '')}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground truncate font-medium">{activity.subtitle}</p>
                                    <div className="flex items-center justify-between mt-2">
                                        {activity.amount ? (
                                            <span className="text-[10px] font-black text-primary">₣{activity.amount.toLocaleString()}</span>
                                        ) : <div />}
                                        <Badge variant="outline" className={cn("text-[8px] h-4 font-black uppercase tracking-widest rounded-md border", color, color.replace('text-', 'border-'))}>
                                            {activity.status.replace('_', ' ')}
                                        </Badge>
                                    </div>
                                </div>
                            </div>
                        )
                    })
                ) : !isLoading ? (
                    <div className="p-20 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                        <Receipt size={48} />
                        <p className="text-[10px] font-black uppercase tracking-[0.3em]">No recent activity</p>
                    </div>
                ) : (
                    <div className="p-12"><LoadingSpinner /></div>
                )}
             </div>
             <div className="p-4 pt-6 text-center border-t border-border/50">
                <Button variant="ghost" className="w-full text-xs font-bold uppercase tracking-widest text-primary hover:text-primary hover:bg-primary/5" asChild>
                    <Link href="/admin/profile/logs">
                        Explore Full Audit Logs
                    </Link>
                </Button>
             </div>
          </CardContent>
        </Card>
    );
}
