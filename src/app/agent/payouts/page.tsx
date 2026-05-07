'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DollarSign, Banknote, ArrowRight, ArrowLeft } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Order } from '@/lib/types';


type Payout = {
    id: string;
    amount: number;
    status: 'pending' | 'approved' | 'rejected' | 'paid';
    requestedAt: { toDate: () => Date };
};


export default function AgentPayoutsPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const router = useRouter();
    const [isDark, setIsDark] = useState(true);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'dark';
        setIsDark(theme === 'dark');
    }, []);

    const ordersQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'food_orders'), where('agentId', '==', user.uid), where('status', '==', 'delivered'));
    }, [user, firestore]);
    
    const parcelsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'parcels'), where('agentId', '==', user.uid), where('status', '==', 'delivered'));
    }, [user, firestore]);

    const payoutsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return query(collection(firestore, 'payout_requests'), where('userId', '==', user.uid), orderBy('requestedAt', 'desc'));
    }, [user, firestore]);

    const { data: foodOrders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
    const { data: parcelOrders, isLoading: areParcelsLoading } = useCollection<Order>(parcelsQuery);
    const { data: payouts, isLoading: arePayoutsLoading } = useCollection<Payout>(payoutsQuery);
    
    const { totalRevenue, totalPaidOut, availableForPayout } = useMemo(() => {
        const foodRevenue = foodOrders?.filter(o => o.id !== '_init').reduce((acc, order) => acc + order.totalAmount, 0) || 0;
        const parcelRevenue = parcelOrders?.filter(p => p.id !== '_init').reduce((acc, parcel) => acc + (parcel as any).price, 0) || 0;
        const revenue = foodRevenue + parcelRevenue;

        const paidOut = payouts?.filter(p => p.id !== '_init' && p.status === 'paid').reduce((acc, payout) => acc + payout.amount, 0) || 0;

        const available = revenue - paidOut;

        return {
            totalRevenue: revenue,
            totalPaidOut: paidOut,
            availableForPayout: available > 0 ? available : 0,
        };
    }, [foodOrders, parcelOrders, payouts]);

    if (isUserLoading || areOrdersLoading || arePayoutsLoading || areParcelsLoading) {
        return <LoadingSpinner />;
    }
    
    const filteredPayouts = payouts?.filter(p => p.id !== '_init') || [];

    return (
        <div className={cn("flex-1 space-y-6 p-4 pt-6 md:p-8 min-h-screen", isDark ? "bg-[#070707] text-white" : "bg-[#f2f2f2] text-foreground")}>
            <div className="flex items-center justify-between">
                <h2 className="text-3xl font-bold tracking-tight">Payouts & Earnings</h2>
                <Button variant="outline" onClick={() => router.back()}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="bg-surface-dark border-white/10">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Available for Payout</CardTitle>
                        <DollarSign className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-3xl font-bold">₣{availableForPayout.toLocaleString()}</div>
                        <p className="text-xs text-muted-foreground">Based on completed jobs</p>
                    </CardContent>
                </Card>
                <Card className="bg-surface-dark border-white/10">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Earnings (All Time)</CardTitle>
                        <Banknote className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                     <CardContent>
                        <div className="text-3xl font-bold">₣{totalRevenue.toLocaleString()}</div>
                        <p className="text-xs text-muted-foreground">From all completed jobs</p>
                    </CardContent>
                </Card>
            </div>
            <Card className="bg-surface-dark border-white/10">
                <CardHeader>
                    <CardTitle>Request Payout</CardTitle>
                    <CardDescription className="text-white/60">Transfer your available balance to your linked bank account.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button disabled={availableForPayout <= 0} onClick={() => router.push('/payout/request')}>
                        Request Payout (₣{availableForPayout.toLocaleString()})
                        <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                     <p className="text-xs text-muted-foreground mt-3">Payouts are processed within 2-3 business days. A small transaction fee may apply.</p>
                </CardContent>
            </Card>
             <Card className="bg-surface-dark border-white/10">
                <CardHeader>
                    <CardTitle>Payout History</CardTitle>
                    <CardDescription className="text-white/60">A record of all your past and pending payouts.</CardDescription>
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
                                        <TableCell>{payout.requestedAt ? format(payout.requestedAt.toDate(), 'PPP') : ''}</TableCell>
                                        <TableCell><Badge variant={payout.status === 'paid' ? 'default' : 'secondary'}>{payout.status}</Badge></TableCell>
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
