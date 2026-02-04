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
import { Car, Package, DollarSign, Banknote, Receipt, Wallet, CreditCard, ChevronRight, User, ArrowUpRight, ArrowDownLeft, CheckCircle2, AlertCircle } from 'lucide-react';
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
    autoProcessed?: boolean;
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
        // Show unverified or auto-processed events for audit
        return query(collection(firestore, 'mesomb_events'), orderBy('createdAt', 'desc'), limit(50));
    }, [firestore]);
    
    const transactionsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(100));
    }, [firestore]);

    const { data: mesombEvents, isLoading: areMesombLoading } = useCollection<MesombEvent>(mesombEventsQuery);
    const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

    const handleManualClearance = async (event: MesombEvent) => {
        if (!firestore) return;
        setIsProcessing(event.id);
        const batch = writeBatch(firestore);
        try {
            // Manual fallback if webhook failed
            const walletRef = doc(firestore, 'wallets', event.uid);
            batch.update(walletRef, { balance: increment(event.amount), updatedAt: serverTimestamp() });
            batch.update(doc(firestore, 'mesomb_events', event.id), { status: 'verified', autoProcessed: false });
            batch.update(doc(firestore, 'transactions', event.id), { status: 'completed' });

            await batch.commit();
            toast({ title: "Manual Top-Up Cleared", description: `Wallet credited successfully.` });
        } catch (error: any) {
             toast({ title: "Clearance Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsProcessing(null);
        }
    };
    
    const formatDate = (date: any) => {
        if (!date) return 'N/A';
        const d = date.toDate ? date.toDate() : (date.seconds ? new Date(date.seconds * 1000) : new Date(date));
        return format(d, 'MMM d, p');
    };

    if (areTransactionsLoading || areMesombLoading) return <LoadingSpinner />;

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
                            <CreditCard className="size-3 mr-2" /> Influx Tracking
                        </TabsTrigger>
                    </TabsList>
                </div>

                <TabsContent value="audit">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Ecosystem Ledger</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Complete record of wallet movements (Auto-synced)</CardDescription>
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
                                                    <Badge variant="outline" className={cn("h-4 text-[8px] font-black uppercase tracking-tighter px-1.5 border-border/50", tx.status === 'completed' ? "text-green-500 border-green-500/20" : "")}>{tx.status}</Badge>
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
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Influx Gateway Monitor</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Real-time mobile money tracking and manual clearance fallback</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {mesombEvents && mesombEvents.filter(e => e.id !== '_init').length > 0 ? (
                            <div className="flex flex-col">
                                {mesombEvents.filter(e => e.id !== '_init').map(event => (
                                    <div key={event.id} className="flex items-center justify-between p-5 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0">
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                "size-10 rounded-lg flex items-center justify-center border",
                                                event.status === 'verified' ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-orange-500/10 text-orange-500 border-orange-500/20"
                                            )}>
                                                {event.status === 'verified' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                                            </div>
                                            <div className="flex flex-col">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-bold text-foreground">Ref: {event.serviceRef}</p>
                                                    {event.autoProcessed && <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20 text-[8px] uppercase font-black px-1.5 h-4">Auto-Cleared</Badge>}
                                                </div>
                                                <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground">User: {event.uid.substring(0,12)}...</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="font-black text-primary text-xl leading-none">₣{event.amount.toLocaleString()}</p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{formatDate(event.createdAt)}</p>
                                            </div>
                                            {event.status === 'unverified' ? (
                                                <Button size="sm" onClick={() => handleManualClearance(event)} disabled={isProcessing === event.id} className="h-9 px-6 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                                                    {isProcessing === event.id ? '...' : 'Manual Clear'}
                                                </Button>
                                            ) : (
                                                <div className="w-[100px] text-right">
                                                    <span className="text-[10px] font-black text-green-500 uppercase tracking-widest">Verified</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : <div className="p-16 text-center text-muted-foreground text-xs font-bold uppercase tracking-widest opacity-50">Gateway logs are empty</div>}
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
