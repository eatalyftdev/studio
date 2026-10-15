'use client';

import { useMemo } from 'react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';

export type UserNotificationItem = {
    id: string;
    type: 'ride' | 'parcel' | 'food' | 'transaction' | 'bus' | 'hotel' | 'handyman' | 'nanny' | 'ticket';
    title: string;
    subtitle: string;
    status: string;
    timestamp: Date;
    amount?: number;
    relatedId?: string;
};

export function useUserNotifications(userId: string | undefined, limitCount: number = 50) {
    const firestore = useFirestore();

    const ridesQuery = useMemoFirebase(() => 
        (firestore && userId) ? query(collection(firestore, 'rides'), where('userId', '==', userId), orderBy('createdAt', 'desc'), limit(limitCount)) : null, 
    [firestore, userId, limitCount]);

    const parcelsQuery = useMemoFirebase(() => 
        (firestore && userId) ? query(collection(firestore, 'parcels'), where('userId', '==', userId), orderBy('createdAt', 'desc'), limit(limitCount)) : null, 
    [firestore, userId, limitCount]);

    const ordersQuery = useMemoFirebase(() => 
        (firestore && userId) ? query(collection(firestore, 'food_orders'), where('userId', '==', userId), orderBy('orderDate', 'desc'), limit(limitCount)) : null, 
    [firestore, userId, limitCount]);

    const transactionsQuery = useMemoFirebase(() => 
        (firestore && userId) ? query(collection(firestore, 'users', userId, 'transactions'), orderBy('transactionDate', 'desc'), limit(limitCount)) : null, 
    [firestore, userId, limitCount]);

    const busQuery = useMemoFirebase(() => 
        (firestore && userId) ? query(collection(firestore, 'busBookings'), where('userId', '==', userId), orderBy('bookedAt', 'desc'), limit(limitCount)) : null, 
    [firestore, userId, limitCount]);

    const hotelQuery = useMemoFirebase(() =>
        (firestore && userId) ? query(collection(firestore, 'hotel_bookings'), where('userId', '==', userId), orderBy('createdAt', 'desc'), limit(limitCount)) : null,
    [firestore, userId, limitCount]);

    const handymanQuery = useMemoFirebase(() =>
        (firestore && userId) ? query(collection(firestore, 'handyman_jobs'), where('userId', '==', userId), orderBy('createdAt', 'desc'), limit(limitCount)) : null,
    [firestore, userId, limitCount]);

    const nannyQuery = useMemoFirebase(() =>
        (firestore && userId) ? query(collection(firestore, 'nanny_jobs'), where('userId', '==', userId), orderBy('createdAt', 'desc'), limit(limitCount)) : null,
    [firestore, userId, limitCount]);

    const ticketsQuery = useMemoFirebase(() =>
        (firestore && userId) ? query(collection(firestore, 'bus'), where('userId', '==', userId), orderBy('createdAt', 'desc'), limit(limitCount)) : null,
    [firestore, userId, limitCount]);

    const { data: rides, isLoading: ridesLoading } = useCollection(ridesQuery);
    const { data: parcels, isLoading: parcelsLoading } = useCollection(parcelsQuery);
    const { data: orders, isLoading: ordersLoading } = useCollection(ordersQuery);
    const { data: transactions, isLoading: transactionsLoading } = useCollection(transactionsQuery);
    const { data: busBookings, isLoading: busLoading } = useCollection(busQuery);
    const { data: hotelBookings, isLoading: hotelLoading } = useCollection(hotelQuery);
    const { data: handymanJobs, isLoading: handymanLoading } = useCollection(handymanQuery);
    const { data: nannyJobs, isLoading: nannyLoading } = useCollection(nannyQuery);
    const { data: busTickets, isLoading: ticketsLoading } = useCollection(ticketsQuery);

    const activities = useMemo(() => {
        const merged: UserNotificationItem[] = [];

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

        rides?.filter(r => r.id !== '_init').forEach(r => {
            const date = getSafeDate(r.createdAt);
            if (date) merged.push({ 
                id: r.id, 
                type: 'ride', 
                title: 'Ride Update', 
                subtitle: `Your trip to ${(r.dropoffAddress || 'Destination')} is ${(r.status || 'active')}`, 
                status: r.status || 'active', 
                timestamp: date, 
                amount: r.fare,
                relatedId: r.id
            });
        });

        parcels?.filter(p => p.id !== '_init').forEach(p => {
            const date = getSafeDate(p.createdAt);
            if (date) merged.push({ 
                id: p.id, 
                type: 'parcel', 
                title: 'Parcel Logistics', 
                subtitle: `Package to ${(p.dropoffLocation || 'Destination').split(',')[0]} is ${(p.status || 'active')}`, 
                status: p.status || 'active', 
                timestamp: date, 
                amount: p.price,
                relatedId: p.id
            });
        });

        orders?.filter(o => o.id !== '_init').forEach(o => {
            const date = getSafeDate(o.orderDate);
            if (date) merged.push({ 
                id: o.id, 
                type: 'food', 
                title: 'Culinary Order', 
                subtitle: `Your Eatz order is ${(o.status || 'processing')}`, 
                status: o.status || 'processing', 
                timestamp: date, 
                amount: o.totalAmount,
                relatedId: o.id
            });
        });

        transactions?.filter(t => t.id !== '_init').forEach(t => {
            const date = getSafeDate(t.transactionDate);
            if (date) merged.push({ 
                id: t.id, 
                type: 'transaction', 
                title: t.serviceType || 'Payment', 
                subtitle: t.details || 'Financial Transaction', 
                status: t.status || 'completed', 
                timestamp: date, 
                amount: t.amount,
                relatedId: t.id
            });
        });

        busBookings?.filter(b => b.id !== '_init').forEach(b => {
            const date = getSafeDate(b.bookedAt);
            if (date) merged.push({
                id: b.id,
                type: 'bus',
                title: 'Travel Confirmation',
                subtitle: `Booking for ${b.from || b.origin || 'Departure'} to ${b.to || b.destination || 'Arrival'} secured`,
                status: b.bookingStatus || 'confirmed',
                timestamp: date,
                amount: b.totalFare,
                relatedId: b.id
            });
        });

        hotelBookings?.filter(h => h.id !== '_init').forEach(h => {
            const date = getSafeDate(h.createdAt);
            if (date) merged.push({
                id: h.id,
                type: 'hotel',
                title: 'Stay Reservation',
                subtitle: `Booking at ${h.hotelName} verified`,
                status: h.status || 'booked',
                timestamp: date,
                amount: h.totalAmount,
                relatedId: h.id
            });
        });

        handymanJobs?.filter(j => j.id !== '_init').forEach(j => {
            const date = getSafeDate(j.scheduledAt) || getSafeDate(j.createdAt);
            if (date) merged.push({
                id: j.id,
                type: 'handyman',
                title: j.category || 'Handyman Service',
                subtitle: `${j.description || 'Service request'} · ${j.address || ''}`.trim(),
                status: j.status || 'requested',
                timestamp: date,
                amount: j.totalAmount ?? j.amount,
                relatedId: j.id
            });
        });

        nannyJobs?.filter(j => j.id !== '_init').forEach(j => {
            const date = getSafeDate(j.scheduledAt) || getSafeDate(j.createdAt);
            if (date) merged.push({
                id: j.id,
                type: 'nanny',
                title: 'Nanny Booking',
                subtitle: `${j.status || 'requested'} · ${j.address || ''}`.trim(),
                status: j.status || 'requested',
                timestamp: date,
                amount: j.totalAmount ?? j.amount,
                relatedId: j.id
            });
        });

        busTickets?.filter(t => t.id !== '_init').forEach(t => {
            const date = getSafeDate(t.createdAt) || getSafeDate(t.departureAt);
            if (date) merged.push({
                id: t.id,
                type: 'ticket',
                title: `${t.from || t.origin || 'Departure'} → ${t.to || t.destination || 'Arrival'}`,
                subtitle: `Seat ${t.seatNumber || '—'} · ${t.status || t.paymentStatus || ''}`.trim(),
                status: t.status || t.paymentStatus || 'booked',
                timestamp: date,
                amount: t.totalCharge ?? t.price ?? t.amount,
                relatedId: t.ticketCode || t.id
            });
        });

        return merged.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, limitCount);
    }, [rides, parcels, orders, transactions, busBookings, hotelBookings, handymanJobs, nannyJobs, busTickets, limitCount]);

    const isLoading = ridesLoading || parcelsLoading || ordersLoading || transactionsLoading || busLoading || hotelLoading || handymanLoading || nannyLoading || ticketsLoading;

    return { activities, isLoading };
}