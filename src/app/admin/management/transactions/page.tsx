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
import { Car, Package, DollarSign, Banknote, AlertCircle, CheckCircle, Wallet, Receipt, CreditCard } from 'lucide-react';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Ride = {
    id: string;
    userId: string;
    driverId?: string;
    fare: number;
    paymentStatus: 'pending' | 'paid' | 'failed' | 'locked';
    createdAt: any;
};

type Payout = {
    id: string;
    driverId: string;
    rideId: string;
    amount: number;
    status: 'pending' | 'completed' | 'failed' | 'processing';
    createdAt: any;
};

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    type: string;
    status: string;
    transactionDate: any;
};

type MesombEvent = {
    id: string;
    serviceRef: string;
    amount: number;
    uid: string;
    status: 'unverified' | 'verified' | 'rejected';
    createdAt: any;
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
            const actionRef = doc(collection(firestore, 'system_actions'));
            batch.set(actionRef, {
                id: actionRef.id,
                type: 'WALLET_DEBIT',
                refId: ride.id,
                targetUid: ride.userId,
                amount: ride.fare,
                signerUid: 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2', 
                signedAt: serverTimestamp(),
                status: 'approved'
            });

            const payoutRef = doc(collection(firestore, 'payouts'));
            const commission = ride.fare * 0.2; 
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
            
            const commissionRef = doc(collection(firestore, 'commissions'));
             batch.set(commissionRef, {
                id: commissionRef.id,
                rideId: ride.id,
                platform: commission,
                driver: netAmount,
                currency: 'XAF',
                createdAt: serverTimestamp()
            });

            const rideRef = doc(firestore, 'rides', ride.id);
            batch.update(rideRef, { paymentStatus: 'locked' });

            await batch.commit();
            toast({ title: "Settlement Approved", description: `Ride funds locked and payout queued.` });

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
            const actionRef = doc(collection(firestore, 'system_actions'));
            batch.set(actionRef, {
                id: actionRef.id,
                type: 'WALLET_CREDIT',
                refId: event.serviceRef,
                targetUid: event.uid,
                amount: event.amount,
                signerUid: 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2',
                signedAt: serverTimestamp(),
                status: 'approved'
            });

            const walletRef = doc(firestore, 'wallets', event.uid);
            batch.update(walletRef, { updatedAt: serverTimestamp() });
            
            const eventRef = doc(firestore, 'mesomb_events', event.id);
            batch.update(eventRef, { status: 'verified' });

            await batch.commit();
            toast({ title: "Top-Up Verified", description: `User wallet will be credited.` });
        } catch (error: any) {
             toast({ title: "Verification Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsProcessing(null);
        }
    }
    
    const formatDate = (date: any) => {
        if (!date) return 'N/A';
        const d = date.toDate ? date.toDate() : (date.seconds ? new Date(date.seconds * 1000) : new Date(date));
        return format(d, 'MMM d, p');
    }

    if (areRidesLoading || arePayoutsLoading || areTransactionsLoading || areMesombLoading) {
        return <LoadingSpinner />;
    }

    return (
        <div className="w-full max-w-7xl mx-auto animate-in fade-in duration-700">
            <div className="mb-8">
                <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Financial Settlements</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Global transaction clearance and payout audit</p>
            </div>

            <Tabs defaultValue="settlements" className="w-full">
                <div className="overflow-x-auto no-scrollbar mb-6 bg-secondary/30 p-1 rounded-xl border border-border/10">
                    <TabsList className="bg-transparent h-12 w-full justify-start md:justify-center flex gap-1">
                        <TabsTrigger value="topups" className="rounded-lg font-black text-[10px] uppercase tracking-widest h-10 data-[state=active]:shadow-md">
                            <CreditCard className="size-3 mr-2" /> Top-Ups ({mesombEvents?.filter(e => e.id !== '_init').length || 0})
                        </TabsTrigger>
                        <TabsTrigger value="settlements" className="rounded-lg font-black text-[10px] uppercase tracking-widest h-10 data-[state=active]:shadow-md">
                            <Car className="size-3 mr-2" /> Ride Clearance ({pendingRides?.filter(r => r.id !== '_init').length || 0})
                        </TabsTrigger>
                        <TabsTrigger value="payouts" className="rounded-lg font-black text-[10px] uppercase tracking-widest h-10 data-[state=active]:shadow-md">
                            <Banknote className="size-3 mr-2" /> Payout Queue ({pendingPayouts?.filter(p => p.id !== '_init').length || 0})
                        </TabsTrigger>
                        <TabsTrigger value="history" className="rounded-lg font-black text-[10px] uppercase tracking-widest h-10 data-[state=active]:shadow-md">
                            <Receipt className="size-3 mr-2" /> Audit Log
                        </TabsTrigger>
                    </TabsList>
                </div>

                <TabsContent value="topups">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Pending Wallet Influx</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Manual verification required for mobile money top-ups</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {mesombEvents && mesombEvents.filter(e => e.id !== '_init').length > 0 ? (
                            <div className="flex flex-col">
                                {mesombEvents.filter(e => e.id !== '_init').map(event => (
                                    <div key={event.id} className="flex items-center justify-between p-5 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center border border-indigo-500/20">
                                                <Wallet size={18} />
                                            </div>
                                            <div className="flex flex-col">
                                                <p className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">User: #{event.uid.substring(0,8)}</p>
                                                <p className="text-sm font-bold text-foreground mt-0.5">Ref: {event.serviceRef}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="font-black text-primary text-lg leading-none">₣{event.amount.toLocaleString()}</p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{formatDate(event.createdAt)}</p>
                                            </div>
                                            <Button size="sm" onClick={() => handleVerifyMesomb(event)} disabled={isProcessing === event.id} className="h-9 px-4 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                                                    {isProcessing === event.id ? '...' : 'Clear'}
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : <div className="p-16 text-center text-muted-foreground text-xs font-bold uppercase tracking-widest opacity-50">No pending top-ups</div>}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="settlements">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Pending Mobility Settlements</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Approve wallet debits for completed LyftGo sessions</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {pendingRides && pendingRides.filter(r => r.id !== '_init').length > 0 ? (
                            <div className="flex flex-col">
                                {pendingRides.filter(r => r.id !== '_init').map(ride => (
                                    <div key={ride.id} className="flex items-center justify-between p-5 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                                                <Car size={18} />
                                            </div>
                                            <div className="flex flex-col">
                                                <p className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">Session: #{ride.id.substring(0,8)}</p>
                                                <p className="text-sm font-bold text-foreground mt-0.5">{formatDate(ride.createdAt)}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="font-black text-primary text-lg leading-none">₣{ride.fare.toLocaleString()}</p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Gross Fare</p>
                                            </div>
                                            <Button size="sm" onClick={() => handleApproveSettlement(ride)} disabled={isProcessing === ride.id} className="h-9 px-4 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                                                    {isProcessing === ride.id ? '...' : 'Approve'}
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : <div className="p-16 text-center text-muted-foreground text-xs font-bold uppercase tracking-widest opacity-50">All ride funds settled</div>}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="payouts">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Fleet Payout Disbursement</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Review and dispatch electronic payments to partners</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {pendingPayouts && pendingPayouts.filter(p => p.id !== '_init').length > 0 ? (
                            <div className="flex flex-col">
                                {pendingPayouts.filter(p => p.id !== '_init').map(payout => (
                                    <div key={payout.id} className="flex items-center justify-between p-5 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0">
                                        <div className="flex items-center gap-4">
                                            <div className="size-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center border border-emerald-500/20">
                                                <Banknote size={18} />
                                            </div>
                                            <div className="flex flex-col">
                                                <p className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">Partner: #{payout.driverId.substring(0,8)}</p>
                                                <p className="text-xs font-bold text-muted-foreground">Ref: Ride #{payout.rideId.substring(0,6)}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="font-black text-green-500 text-lg leading-none">₣{payout.amount.toLocaleString()}</p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">Net Earnings</p>
                                            </div>
                                            <Button size="sm" variant="outline" className="h-9 px-4 font-black uppercase tracking-widest text-[10px] border-primary/20 text-primary hover:bg-primary/5">
                                                Dispatch
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : <div className="p-16 text-center text-muted-foreground text-xs font-bold uppercase tracking-widest opacity-50">Payout queue is empty</div>}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="history">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Platform Audit Log</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Chronological history of all financial movements</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {transactions && transactions.filter(t => t.id !== '_init').length > 0 ? (
                            <div className="flex flex-col">
                                {transactions.filter(t => t.id !== '_init').map(tx => (
                                    <div key={tx.id} className="flex items-center justify-between p-5 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0">
                                        <div className="flex items-center gap-4">
                                            <div className={cn("size-10 rounded-lg flex items-center justify-center border", tx.type === 'debit' ? "bg-red-500/10 text-red-500 border-red-500/20" : "bg-green-500/10 text-green-500 border-green-500/20")}>
                                                <Receipt size={18} />
                                            </div>
                                            <div className="flex flex-col">
                                                <p className="font-black text-xs uppercase tracking-tight text-foreground">{tx.type} / User #{tx.userId.substring(0,8)}</p>
                                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{formatDate(tx.transactionDate)}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <p className={`font-black text-lg ${tx.type === 'debit' ? 'text-foreground' : 'text-green-500'}`}>
                                                {tx.type === 'debit' ? '-' : '+'}₣{tx.amount.toLocaleString()}
                                            </p>
                                            <Badge variant="outline" className="h-5 text-[8px] font-black uppercase tracking-tighter px-1.5 border-border/50">{tx.status}</Badge>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : <div className="p-16 text-center text-muted-foreground text-xs font-bold uppercase tracking-widest opacity-50">No historical transactions</div>}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}

export default function TransactionsPage() {
    return (
        <div className="w-full flex flex-col">
            <SettlementDashboard />
        </div>
    );
}
