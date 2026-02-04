'use client';
import React, { useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, writeBatch, serverTimestamp, orderBy, limit, getDoc, increment } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { Car, Package, DollarSign, Banknote, Receipt, Wallet, CreditCard, ChevronRight, User, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit';
    status: 'pending' | 'completed' | 'failed';
    transactionDate: any;
    details?: string;
    serviceType?: string;
    method?: string;
    metadata?: any;
};

type MesombEvent = {
    id: string;
    serviceRef: string;
    amount: number;
    uid: string;
    status: 'unverified' | 'verified' | 'rejected';
    createdAt: any;
};

const UserDisplay = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = useState('...');

    React.useEffect(() => {
        if (!firestore || !userId) return;
        const userRef = doc(firestore, 'users', userId);
        getDoc(userRef).then(snap => {
            if (snap.exists()) setName(`${snap.data().firstName} ${snap.data().lastName?.[0] || ''}.`);
        });
    }, [firestore, userId]);

    return <span className="font-bold text-foreground">{name}</span>;
};

function SettlementDashboard() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isProcessing, setIsProcessing] = useState<string | null>(null);

    const mesombEventsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'mesomb_events'), where('status', '==', 'unverified'));
    }, [firestore]);
    
    const transactionsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(100));
    }, [firestore]);

    const { data: mesombEvents, isLoading: areMesombLoading } = useCollection<MesombEvent>(mesombEventsQuery);
    const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

    const handleClearTopUp = async (event: MesombEvent) => {
        if (!firestore) return;
        setIsProcessing(event.id);
        const batch = writeBatch(firestore);
        try {
            // 1. Credit global wallet
            const walletRef = doc(firestore, 'wallets', event.uid);
            batch.update(walletRef, { 
                balance: increment(event.amount),
                updatedAt: serverTimestamp() 
            });
            
            // 2. Mark event verified
            const eventRef = doc(firestore, 'mesomb_events', event.id);
            batch.update(eventRef, { status: 'verified' });

            // 3. Update associated transaction
            const transactionRef = doc(firestore, 'transactions', event.id);
            batch.update(transactionRef, { status: 'completed' });

            await batch.commit();
            toast({ title: "Top-Up Cleared", description: `₣${event.amount} credited to user wallet.` });
        } catch (error: any) {
             toast({ title: "Verification Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsProcessing(null);
        }
    };
    
    const formatDate = (date: any) => {
        if (!date) return 'N/A';
        const d = date.toDate ? date.toDate() : (date.seconds ? new Date(date.seconds * 1000) : new Date(date));
        return format(d, 'MMM d, p');
    };

    if (areTransactionsLoading || areMesombLoading) {
        return <LoadingSpinner />;
    }

    return (
        <div className="w-full animate-in fade-in duration-700">
            <div className="mb-8">
                <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Financial Hub</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Global transaction clearance and wallet audit</p>
            </div>

            <Tabs defaultValue="audit" className="w-full">
                <div className="overflow-x-auto no-scrollbar mb-6 bg-secondary/30 p-1 rounded-xl border border-border/10">
                    <TabsList className="bg-transparent h-12 w-full justify-start md:justify-center flex gap-1">
                        <TabsTrigger value="audit" className="rounded-lg font-black text-[10px] uppercase tracking-widest h-10 data-[state=active]:shadow-md">
                            <Receipt className="size-3 mr-2" /> Global Audit Log
                        </TabsTrigger>
                        <TabsTrigger value="clearance" className="rounded-lg font-black text-[10px] uppercase tracking-widest h-10 data-[state=active]:shadow-md">
                            <CreditCard className="size-3 mr-2" /> Top-Up Clearance ({mesombEvents?.filter(e => e.id !== '_init').length || 0})
                        </TabsTrigger>
                    </TabsList>
                </div>

                <TabsContent value="audit">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Ecosystem Ledger</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Complete chronological record of all wallet movements</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {transactions && transactions.filter(t => t.id !== '_init').length > 0 ? (
                            <div className="flex flex-col">
                                {transactions.filter(t => t.id !== '_init').map(tx => (
                                    <div key={tx.id} className="flex items-center justify-between p-5 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0 group">
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                "size-10 rounded-lg flex items-center justify-center border",
                                                tx.type === 'debit' ? "bg-red-500/10 text-red-500 border-red-500/20" : "bg-green-500/10 text-green-500 border-green-500/20"
                                            )}>
                                                {tx.type === 'debit' ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <p className="font-black text-xs uppercase tracking-tight text-foreground">{tx.serviceType || tx.type} / <UserDisplay userId={tx.userId}/></p>
                                                    <Badge variant="outline" className="h-4 text-[8px] font-black uppercase tracking-tighter px-1.5 border-border/50 opacity-60 group-hover:opacity-100">{tx.status}</Badge>
                                                </div>
                                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{formatDate(tx.transactionDate)} • Ref: {tx.id.substring(0,8)}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className={cn("font-black text-lg leading-none", tx.type === 'debit' ? 'text-foreground' : 'text-green-500')}>
                                                    {tx.type === 'debit' ? '-' : '+'}₣{tx.amount.toLocaleString()}
                                                </p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{tx.method || 'EataPay'}</p>
                                            </div>
                                            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : <div className="p-16 text-center text-muted-foreground text-xs font-bold uppercase tracking-widest opacity-50">No transactions recorded</div>}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="clearance">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Manual Verification Queue</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Verify mobile money influx before wallet crediting</CardDescription>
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
                                                <p className="font-mono text-[10px] font-black uppercase tracking-widest text-muted-foreground">User ID: {event.uid.substring(0,12)}...</p>
                                                <p className="text-sm font-bold text-foreground mt-0.5">MeSomb Ref: {event.serviceRef}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="font-black text-primary text-xl leading-none">₣{event.amount.toLocaleString()}</p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{formatDate(event.createdAt)}</p>
                                            </div>
                                            <Button size="sm" onClick={() => handleClearTopUp(event)} disabled={isProcessing === event.id} className="h-9 px-6 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                                                    {isProcessing === event.id ? 'Processing' : 'Approve Influx'}
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : <div className="p-16 text-center text-muted-foreground text-xs font-bold uppercase tracking-widest opacity-50">Clearance queue is empty</div>}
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
