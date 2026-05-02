'use client';

import React, { useMemo, useEffect, useState } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DollarSign, Banknote, ArrowRight, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';

type Order = {
  id: string;
  totalAmount: number;
  status: 'delivered' | 'cancelled' | 'pending' | 'preparing' | 'ready' | 'out_for_delivery';
  orderDate: { toDate: () => Date };
};

type Payout = {
    id: string;
    amount: number;
    status: 'Completed' | 'Pending' | 'Failed';
    requestDate: { toDate: () => Date };
};


export default function PayoutsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    useEffect(() => {
        if (!isUserLoading && !user) {
            router.push('/vendor/login');
        }
    }, [user, isUserLoading, router]);

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(
            collection(firestore, 'food_orders'), 
            where('vendorId', '==', user.uid),
            where('status', '==', 'delivered')
        );
    }, [user, firestore]);

    const payoutsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'payout_requests'), where('userId', '==', user.uid), orderBy('requestedAt', 'desc'));
    }, [user, firestore]);

    const { data: orders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
    const { data: payouts, isLoading: arePayoutsLoading } = useCollection<Payout>(payoutsQuery);
    
    const { totalRevenue, totalPaidOut, availableForPayout } = useMemo(() => {
        const validOrders = orders?.filter(o => o.id !== '_init') || [];
        const revenue = validOrders.reduce((acc, order) => acc + order.totalAmount, 0);

        const validPayouts = payouts?.filter(p => p.id !== '_init' && p.status === 'Completed').reduce((acc, payout) => acc + payout.amount, 0) || 0;

        const available = revenue - validPayouts;

        return {
            totalRevenue: revenue,
            totalPaidOut: validPayouts,
            availableForPayout: available > 0 ? available : 0,
        };
    }, [orders, payouts]);

    if (isUserLoading || areOrdersLoading || arePayoutsLoading || !user) {
        return <LoadingSpinner />;
    }
    
    const filteredPayouts = payouts?.filter(p => p.id !== '_init') || [];

    return (
        <div className={cn("flex-1 space-y-6 p-4 pt-6 md:p-8 min-h-screen", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <div className="flex items-center justify-between mb-6">
                <h2 className="text-3xl font-bold tracking-tight">Payouts & Earnings</h2>
                <Button variant="outline" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Available for Payout</CardTitle>
                        <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold">₣{availableForPayout.toLocaleString()}</div>
                        <p className="text-xs text-muted-foreground">Based on completed orders</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Earnings (All Time)</CardTitle>
                        <Banknote className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                     <CardContent>
                        <div className="text-3xl font-bold">₣{totalRevenue.toLocaleString()}</div>
                        <p className="text-xs text-muted-foreground">From all delivered orders</p>
                    </CardContent>
                </Card>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Request Payout</CardTitle>
                    <CardDescription>Transfer your available balance to your linked bank account.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button disabled={availableForPayout <= 0} onClick={() => router.push('/payout/request')}>
                        Request Payout (₣{availableForPayout.toLocaleString()})
                        <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                     <p className="text-xs text-muted-foreground mt-3">Payouts are processed within 2-3 business days. A small transaction fee may apply.</p>
                </CardContent>
            </Card>
             <Card>
                <CardHeader>
                    <CardTitle>Payout History</CardTitle>
                    <CardDescription>A record of all your past and pending payouts.</CardDescription>
                </CardHeader>
                <CardContent>
                    {filteredPayouts.length > 0 ? (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                <TableHead>Payout ID</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Amount</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredPayouts.map(payout => (
                                    <TableRow key={payout.id}>
                                        <TableCell className="font-mono">#{payout.id.substring(0, 6)}...</TableCell>
                                        <TableCell>{payout.requestDate ? format(payout.requestDate.toDate(), 'PPP') : ''}</TableCell>
                                        <TableCell><Badge variant={payout.status === 'Completed' ? 'default' : 'secondary'}>{payout.status}</Badge></TableCell>
                                        <TableCell className="text-right font-bold">₣{payout.amount.toLocaleString()}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    ) : (
                        <div className="text-center py-12 text-muted-foreground">
                            <p>No payouts yet.</p>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
