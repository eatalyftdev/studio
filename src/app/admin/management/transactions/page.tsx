
'use client';
import React, { useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, writeBatch } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { Car, Package, DollarSign } from 'lucide-react';

type Ride = {
    id: string;
    userId: string;
    driverId?: string;
    fare: number;
    paymentStatus: 'pending' | 'paid' | 'failed';
    createdAt: { toDate: () => Date };
};

type Payout = {
    id: string;
    driverId: string;
    rideId: string;
    amount: number;
    status: 'pending' | 'completed';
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

type SystemAction = {
    id: string;
    type: 'WALLET_DEBIT' | 'PAYOUT';
    refId: string;
    status: 'approved' | 'completed';
    signedAt: { toDate: () => Date };
};

function SettlementDashboard() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isProcessing, setIsProcessing] = useState<string | null>(null);

    const pendingRidesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'rides'), where('paymentStatus', '==', 'pending'));
    }, [firestore]);

    const pendingPayoutsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'payouts'), where('status', '==', 'pending'));
    }, [firestore]);
    
    const transactionsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(50));
    }, [firestore]);

    const { data: pendingRides, isLoading: areRidesLoading } = useCollection<Ride>(pendingRidesQuery);
    const { data: pendingPayouts, isLoading: arePayoutsLoading } = useCollection<Payout>(pendingPayoutsQuery);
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
                type: 'WALLET_DEBIT',
                refId: ride.id,
                targetUid: ride.userId,
                amount: ride.fare,
                signerUid: 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2', // Super Admin UID
                signedAt: serverTimestamp(),
                status: 'approved'
            });

            // 2. Lock funds in user's wallet
            const userWalletRef = doc(firestore, 'wallets', ride.userId);
            // In a real scenario, you'd increment/decrement. For this client-side simulation, we just log the action.
            
            // 3. Mark ride as paid
            const rideRef = doc(firestore, 'rides', ride.id);
            batch.update(rideRef, { paymentStatus: 'paid' });

            // 4. Create payout record for driver
            const payoutRef = doc(collection(firestore, 'payouts'));
            batch.set(payoutRef, {
                id: payoutRef.id,
                driverId: ride.driverId,
                rideId: ride.id,
                amount: ride.fare * 0.8, // Assuming 20% commission
                commission: ride.fare * 0.2,
                status: 'pending',
                createdAt: serverTimestamp()
            });

            await batch.commit();
            toast({ title: "Settlement Approved", description: `Ride ${ride.id.substring(0,6)} payment processed.` });

        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsProcessing(null);
        }
    };
    
    if (areRidesLoading || arePayoutsLoading || areTransactionsLoading) {
        return <LoadingSpinner />;
    }

    return (
        <Tabs defaultValue="settlements">
            <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="settlements">Ride Settlements ({pendingRides?.length || 0})</TabsTrigger>
                <TabsTrigger value="payouts">Payout Queue ({pendingPayouts?.length || 0})</TabsTrigger>
                <TabsTrigger value="history">Transaction History</TabsTrigger>
            </TabsList>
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
                                       <p className="font-mono text-sm">#{ride.id.substring(0,6)}</p>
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
