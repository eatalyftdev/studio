
'use client';
import React, { useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, writeBatch, serverTimestamp, updateDoc, orderBy, limit } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { Car, Package, DollarSign, Banknote, AlertCircle, CheckCircle } from 'lucide-react';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Badge } from '@/components/ui/badge';

type Ride = {
    id: string;
    userId: string;
    driverId?: string;
    fare: number;
    paymentStatus: 'pending' | 'paid' | 'failed' | 'locked';
    createdAt: { toDate: () => Date };
};

type Payout = {
    id: string;
    driverId: string;
    rideId: string;
    amount: number;
    status: 'pending' | 'completed' | 'failed' | 'processing';
    createdAt: { toDate: () => Date };
};

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    type: string;
    status: string;
    transactionDate: { toDate: () => Date };
};

type MesombEvent = {
    id: string;
    serviceRef: string;
    amount: number;
    uid: string;
    status: 'unverified' | 'verified' | 'rejected';
    createdAt: { toDate: () => Date };
};

function SettlementDashboard() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isProcessing, setIsProcessing] = useState<string | null>(null);

    const pendingRidesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'rides'), where('paymentStatus', '==', 'pending'), where('status', '==', 'completed'));
    }, [firestore]);

    const pendingPayoutsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'payouts'), where('status', '==', 'pending'));
    }, [firestore]);

    const mesombEventsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'mesomb_events'), where('status', '==', 'unverified'));
    }, [firestore]);
    
    const transactionsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(50));
    }, [firestore]);

    const { data: pendingRides, isLoading: areRidesLoading } = useCollection<Ride>(pendingRidesQuery);
    const { data: pendingPayouts, isLoading: arePayoutsLoading } = useCollection<Payout>(pendingPayoutsQuery);
    const { data: mesombEvents, isLoading: areMesombLoading } = useCollection<MesombEvent>(mesombEventsQuery);
    const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

    const handleApproveSettlement = async (ride: Ride) => {
        if (!firestore || !ride.driverId) {
            toast({ title: "Error", description: "Driver not assigned to this ride.", variant: "destructive" });
            return;
        }
        setIsProcessing(ride.id);
        const batch = writeBatch(firestore);

        try {
            // 1. Create a system action to signify approval
            const actionRef = doc(collection(firestore, 'system_actions'));
            batch.set(actionRef, {
                id: actionRef.id,
                type: 'WALLET_DEBIT',
                refId: ride.id,
                targetUid: ride.userId,
                amount: ride.fare,
                signerUid: 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2', // Super Admin UID
                signedAt: serverTimestamp(),
                status: 'approved'
            });

            // 2. Create payout record for driver
            const payoutRef = doc(collection(firestore, 'payouts'));
            const commission = ride.fare * 0.2; // Example 20% commission
            const netAmount = ride.fare - commission;

            batch.set(payoutRef, {
                id: payoutRef.id,
                driverId: ride.driverId,
                rideId: ride.id,
                grossAmount: ride.fare,
                commission: commission,
                netAmount: netAmount,
                status: 'pending',
                createdAt: serverTimestamp()
            });
            
            // 3. Create commission record
            const commissionRef = doc(collection(firestore, 'commissions'));
             batch.set(commissionRef, {
                id: commissionRef.id,
                rideId: ride.id,
                platform: commission,
                driver: netAmount,
                currency: 'XAF',
                createdAt: serverTimestamp()
            });

            // 4. Update ride payment status
            const rideRef = doc(firestore, 'rides', ride.id);
            batch.update(rideRef, { paymentStatus: 'locked' });

            await batch.commit();
            toast({ title: "Settlement Approved", description: `Ride ${ride.id.substring(0,6)} funds locked and payout queued.` });

        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsProcessing(null);
        }
    };
    
     const handleVerifyMesomb = async (event: MesombEvent) => {
        if (!firestore) return;
        setIsProcessing(event.id);
        const batch = writeBatch(firestore);
        try {
            // 1. Create a system action to credit the wallet
            const actionRef = doc(collection(firestore, 'system_actions'));
            batch.set(actionRef, {
                id: actionRef.id,
                type: 'WALLET_CREDIT',
                refId: event.serviceRef,
                targetUid: event.uid,
                amount: event.amount,
                signerUid: 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2', // Super Admin UID
                signedAt: serverTimestamp(),
                status: 'approved'
            });

            // 2. Update the wallet balance
            const walletRef = doc(firestore, 'wallets', event.uid);
            batch.update(walletRef, { balance: serverTimestamp() }); // Placeholder, a function would do increment
            
            // 3. Update the MeSomb event status
            const eventRef = doc(firestore, 'mesomb_events', event.id);
            batch.update(eventRef, { status: 'verified' });

            await batch.commit();
            toast({ title: "Top-Up Verified", description: `User ${event.uid.substring(0,6)} wallet will be credited.` });
        } catch (error: any) {
             toast({ title: "Verification Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsProcessing(null);
        }
    }
    
    if (areRidesLoading || arePayoutsLoading || areTransactionsLoading || areMesombLoading) {
        return <LoadingSpinner />;
    }

    return (
        <Tabs defaultValue="settlements">
            <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="topups">Top-Ups ({mesombEvents?.length || 0})</TabsTrigger>
                <TabsTrigger value="settlements">Ride Settlements ({pendingRides?.length || 0})</TabsTrigger>
                <TabsTrigger value="payouts">Payout Queue ({pendingPayouts?.length || 0})</TabsTrigger>
                <TabsTrigger value="history">Transaction History</TabsTrigger>
            </TabsList>

            <TabsContent value="topups">
                <Card>
                    <CardHeader>
                        <CardTitle>Pending Top-Up Verifications</CardTitle>
                        <CardDescription>Manually verify MeSomb transactions before crediting user wallets.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {mesombEvents && mesombEvents.length > 0 ? (
                           mesombEvents.map(event => (
                               <div key={event.id} className="flex items-center justify-between p-3 border-b">
                                   <div>
                                       <p className="font-mono text-sm">User: {event.uid.substring(0,6)}</p>
                                       <p className="text-xs text-muted-foreground">Ref: {event.serviceRef}</p>
                                   </div>
                                   <p className="font-bold">₣{event.amount.toFixed(2)}</p>
                                   <Button size="sm" onClick={() => handleVerifyMesomb(event)} disabled={isProcessing === event.id}>
                                        {isProcessing === event.id ? 'Verifying...' : 'Verify'}
                                   </Button>
                               </div>
                           ))
                        ) : <p className="text-center text-muted-foreground p-8">No pending top-ups.</p>}
                    </CardContent>
                </Card>
            </TabsContent>

            <TabsContent value="settlements">
                <Card>
                    <CardHeader>
                        <CardTitle>Pending Ride Settlements</CardTitle>
                        <CardDescription>Approve wallet debits for completed rides.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {pendingRides && pendingRides.length > 0 ? (
                           pendingRides.map(ride => (
                               <div key={ride.id} className="flex items-center justify-between p-3 border-b">
                                   <div>
                                       <p className="font-mono text-sm">Ride #{ride.id.substring(0,6)}</p>
                                       <p className="text-xs text-muted-foreground">{format(ride.createdAt.toDate(), 'PPP p')}</p>
                                   </div>
                                   <p className="font-bold">₣{ride.fare.toFixed(2)}</p>
                                   <Button size="sm" onClick={() => handleApproveSettlement(ride)} disabled={isProcessing === ride.id}>
                                        {isProcessing === ride.id ? 'Processing...' : 'Approve'}
                                   </Button>
                               </div>
                           ))
                        ) : <p className="text-center text-muted-foreground p-8">No pending settlements.</p>}
                    </CardContent>
                </Card>
            </TabsContent>
            <TabsContent value="payouts">
                 <Card>
                    <CardHeader>
                        <CardTitle>Pending Driver Payouts</CardTitle>
                        <CardDescription>Review and dispatch payouts to drivers.</CardDescription>
                    </CardHeader>
                    <CardContent>
                         {pendingPayouts && pendingPayouts.length > 0 ? (
                           pendingPayouts.map(payout => (
                               <div key={payout.id} className="flex items-center justify-between p-3 border-b">
                                   <div>
                                       <p className="font-mono text-sm">Driver: {payout.driverId.substring(0,6)}</p>
                                       <p className="text-xs text-muted-foreground">From Ride #{payout.rideId.substring(0,6)}</p>
                                   </div>
                                   <p className="font-bold">₣{payout.amount.toFixed(2)}</p>
                                   <Button size="sm" disabled>Pay via MeSomb</Button>
                               </div>
                           ))
                        ) : <p className="text-center text-muted-foreground p-8">No pending payouts.</p>}
                    </CardContent>
                </Card>
            </TabsContent>
            <TabsContent value="history">
                 <Card>
                    <CardHeader>
                        <CardTitle>All Transactions</CardTitle>
                        <CardDescription>A log of all financial movements in the system.</CardDescription>
                    </CardHeader>
                    <CardContent>
                          {transactions && transactions.length > 0 ? (
                           transactions.map(tx => (
                               <div key={tx.id} className="flex items-center justify-between p-3 border-b">
                                   <div>
                                       <p className="font-mono text-sm capitalize">{tx.type} / User: {tx.userId.substring(0,6)}</p>
                                       <p className="text-xs text-muted-foreground">{format(tx.transactionDate.toDate(), 'PPP p')}</p>
                                   </div>
                                   <p className={`font-bold ${tx.type === 'debit' ? 'text-destructive' : 'text-green-500'}`}>
                                     {tx.type === 'debit' ? '-' : '+'}₣{tx.amount.toFixed(2)}
                                   </p>
                                   <Badge>{tx.status}</Badge>
                               </div>
                           ))
                        ) : <p className="text-center text-muted-foreground p-8">No transactions found.</p>}
                    </CardContent>
                </Card>
            </TabsContent>
        </Tabs>
    );
}

export default function TransactionsPage() {
    return (
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
            <SettlementDashboard />
        </div>
    );
}
