'use client';

import { useMemo, useState, useEffect } from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, collectionGroup, query, orderBy, limit, doc, onSnapshot } from 'firebase/firestore';

export type ActivityItem = {
    id: string;
    type: 'ride' | 'parcel' | 'food' | 'signup' | 'transaction';
    title: string;
    subtitle: string;
    status: string;
    timestamp: Date;
    amount?: number;
};

export function useAdminActivities(limitCount: number = 20) {
    const firestore = useFirestore();

    const usersQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'users'), orderBy('createdAt', 'desc'), limit(limitCount)) : null, [firestore, limitCount]);
    const ridesQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'rides'), orderBy('createdAt', 'desc'), limit(limitCount)) : null, [firestore, limitCount]);
    const parcelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'parcels'), orderBy('createdAt', 'desc'), limit(limitCount)) : null, [firestore, limitCount]);
    const ordersQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'food_orders'), orderBy('orderDate', 'desc'), limit(limitCount)) : null, [firestore, limitCount]);
    const transactionsQuery = useMemoFirebase(() => firestore ? query(collectionGroup(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(limitCount)) : null, [firestore, limitCount]);

    const { data: users, isLoading: usersLoading } = useCollection(usersQuery);
    const { data: rides, isLoading: ridesLoading } = useCollection(ridesQuery);
    const { data: parcels, isLoading: parcelsLoading } = useCollection(parcelsQuery);
    const { data: orders, isLoading: ordersLoading } = useCollection(ordersQuery);
    const { data: transactions, isLoading: transactionsLoading } = useCollection(transactionsQuery);

    const activities = useMemo(() => {
        const merged: ActivityItem[] = [];

        const getSafeDate = (val: any): Date | null => {
            if (!val) return null;
            let d: Date;
            if (typeof val.toDate === 'function') {
                d = val.toDate();
            } else if (typeof val.seconds === 'number') {
                d = new Date(val.seconds * 1000);
            } else {
                d = new Date(val);
            }
            return isNaN(d.getTime()) || d.getTime() === 0 ? null : d;
        };

        users?.filter(u => u.id !== '_init').forEach(u => {
            const date = getSafeDate(u.createdAt);
            if (date) merged.push({ id: u.id, type: 'signup', title: 'New User', subtitle: `${(u.firstName || 'User')} joined`, status: 'Verified', timestamp: date });
        });

        rides?.filter(r => r.id !== '_init').forEach(r => {
            const date = getSafeDate(r.createdAt);
            if (date) merged.push({ id: r.id, type: 'ride', title: 'Ride Requested', subtitle: `To ${(r.dropoffLocation || r.dropoffAddress || 'Destination')}`, status: r.status || 'searching', timestamp: date, amount: r.fare });
        });

        parcels?.filter(p => p.id !== '_init').forEach(p => {
            const date = getSafeDate(p.createdAt);
            if (date) merged.push({ id: p.id, type: 'parcel', title: 'Parcel Hub', subtitle: `From ${(p.pickupLocation || 'Source').split(',')[0]}`, status: p.status || 'requested', timestamp: date, amount: p.price });
        });

        orders?.filter(o => o.id !== '_init').forEach(o => {
            const date = getSafeDate(o.orderDate);
            if (date) merged.push({ id: o.id, type: 'food', title: 'Eatz Order', subtitle: `Order #${o.id.substring(0,6)}`, status: o.status || 'pending', timestamp: date, amount: o.totalAmount });
        });

        transactions?.filter(t => t.id !== '_init' && (t.type === 'credit' || t.type === 'payment')).forEach(t => {
            const date = getSafeDate(t.transactionDate);
            if (date) merged.push({ id: t.id, type: 'transaction', title: t.serviceType || 'Wallet TopUp', subtitle: t.details || 'Financial Settlement', status: t.status || 'completed', timestamp: date, amount: t.amount });
        });

        return merged.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, limitCount);
    }, [users, rides, parcels, orders, transactions, limitCount]);

    const isLoading = usersLoading || ridesLoading || parcelsLoading || ordersLoading || transactionsLoading;

    return { activities, isLoading };
}
