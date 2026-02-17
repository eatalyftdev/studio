'use client';
import React, { useState } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, writeBatch, serverTimestamp, orderBy, limit, getDoc, increment } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { Car, Package, DollarSign, Banknote, Receipt, Wallet, CreditCard, ChevronRight, User, ArrowUpRight, ArrowDownLeft, CheckCircle2, AlertCircle, Clock, XCircle, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit' | 'redemption';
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
            if (snap.exists()) {
                const data = snap.data();
                setName(`${data.firstName} ${data.lastName?.[0] || ''}.`);
            } else {
                setName('Unknown');
            }
        }).catch(() => setName('Unknown'));
    }, [firestore, userId]);

    return <span className="font-bold text-foreground">{name}</span>;
};

const StatusBadge = ({ status }: { status: Transaction['status'] }) => {
    const config = {
        completed: { color: "text-green-500 border-green-500/20 bg-green-500/5", icon: CheckCircle2 },
        pending: { color: "text-orange-500 border-orange-500/20 bg-orange-500/5", icon: Clock },
        failed: { color: "text-destructive border-destructive/20 bg-destructive/5", icon: XCircle },
    };
    const { color, icon: Icon } = config[status] || config.pending;

    return (
        <Badge variant="outline" className={cn("h-5 text-[9px] font-black uppercase tracking-widest px-2 gap-1 border", color)}>
            <Icon size={10} />
            {status}
        </Badge>
    );
};

function SettlementDashboard() {
    const firestore = useFirestore();
    const router = useRouter();
    const { toast } = useToast();
    const [isProcessing, setIsProcessing] = useState<string | null>(null);

    const mesombEventsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'mesomb_events'), orderBy('createdAt', 'desc'), limit(50));
    }, [firestore]);
    
    // Hardened Query: Targeting root 'transactions' to avoid collectionGroup duplicates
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
            const walletRef = doc(firestore, 'wallets', event.uid);
            const userRef = doc(firestore, 'users', event.uid);
            
            batch.update(walletRef, { balance: increment(event.amount), updatedAt: serverTimestamp() });
            batch.update(userRef, { 'wallet.balance': increment(event.amount) });
            
            batch.update(doc(firestore, 'mesomb_events', event.id), { status: 'verified', autoProcessed: false });
            
            const txRef = doc(firestore, 'users', event.uid, 'transactions', event.id);
            const globalTxRef = doc(firestore, 'transactions', event.id);
            
            const txData = {
                id: event.id,
                userId: event.uid,
                amount: event.amount,
                type: 'credit',
                status: 'completed',
                details: 'Manual Gateway Clearance',
                serviceType: 'Wallet Top-Up',
                method: 'mesomb_manual',
                transactionDate: serverTimestamp()
            };

            batch.set(txRef, txData);
            batch.set(globalTxRef, txData);

            await batch.commit();
            toast({ title: "Manual Top-Up Cleared", description: `Wallet for user ${event.uid.substring(0,6)} credited successfully.` });
        } catch (error: any) {
             toast({ title: "Clearance Failed", description: error.message, variant: "destructive" });
        } finally {
            setIsProcessing(null);
        }
    };
    
    const formatDate = (date: any) => {
        if (!date) return 'N/A';
        const d = date.toDate ? date.toDate() : (date.seconds ? new Date(date.seconds * 1000) : new Date(date));
        return isNaN(d.getTime()) ? 'N/A' : format(d, 'MMM d, p');
    };

    const getIcon = (tx: Transaction) => {
        if (tx.method === 'admin') return <ShieldCheck className="size-5" />;
        if (tx.type === 'debit') return <ArrowUpRight className="size-5" />;
        return <ArrowDownLeft className="size-5" />;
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
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Complete record of wallet movements across all users</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            {transactions && transactions.filter(t => t.id !== '_init').length > 0 ? (
                            <div className="flex flex-col">
                                {transactions.filter(t => t.id !== '_init').map(tx => (
                                    <div 
                                        key={tx.id} 
                                        onClick={() => router.push(`/history/transaction/${tx.id}`)}
                                        className="flex items-center justify-between p-5 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0 group cursor-pointer"
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className={cn(
                                                "size-10 rounded-lg flex items-center justify-center border",
                                                tx.method === 'admin' ? "bg-amber-500/10 text-amber-500 border-amber-500/20" :
                                                tx.type === 'debit' ? "bg-red-500/10 text-red-500 border-red-500/20" : "bg-green-500/10 text-green-500 border-green-500/20"
                                            )}>
                                                {getIcon(tx)}
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <div className="flex items-center gap-3">
                                                    <div className="font-black text-xs uppercase tracking-tight text-foreground truncate max-w-[120px] md:max-w-none">
                                                        {tx.serviceType || tx.type} • <UserDisplay userId={tx.userId}/>
                                                    </div>
                                                    <StatusBadge status={tx.status} />
                                                </div>
                                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                                                    {tx.details || (tx.type === 'debit' ? 'Payment Settlement' : 'Wallet Credit')}
                                                </p>
                                                <p className="text-[9px] font-medium text-muted-foreground uppercase tracking-tighter mt-0.5">
                                                    {formatDate(tx.transactionDate)} • Ref: {tx.id.substring(0,8).toUpperCase()}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className={cn("font-black text-lg leading-none", (tx.type === 'credit' || tx.type === 'redemption') ? 'text-green-500' : 'text-foreground')}>
                                                    {(tx.type === 'credit' || tx.type === 'redemption') ? '+' : '-'}₣{tx.amount.toLocaleString()}
                                                </p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1.5 opacity-50">{tx.method || 'Platform'}</p>
                                            </div>
                                            <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : (
                                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-40 grayscale">
                                    <Receipt size={48} />
                                    <p className="text-xs font-black uppercase tracking-[0.3em]">Ledger is empty</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="clearance">
                    <Card className="border-none shadow-sm bg-card overflow-hidden">
                        <CardHeader className="border-b border-border/10 pb-6">
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Influx Gateway Monitor</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Real-time tracking of incoming mobile money confirmations</CardDescription>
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
                                                <div className="font-mono text-[9px] font-bold uppercase tracking-widest text-muted-foreground mt-0.5">
                                                    User: <UserDisplay userId={event.uid} />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-right">
                                                <p className="font-black text-primary text-xl leading-none">₣{event.amount.toLocaleString()}</p>
                                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1.5 opacity-50">{formatDate(event.createdAt)}</p>
                                            </div>
                                            {event.status === 'unverified' ? (
                                                <Button size="sm" onClick={() => handleManualClearance(event)} disabled={isProcessing === event.id} className="h-9 px-6 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                                                    {isProcessing === event.id ? 'Syncing...' : 'Manual Clear'}
                                                </Button>
                                            ) : (
                                                <div className="w-[100px] text-right flex items-center justify-end gap-1.5 text-green-500">
                                                    <span className="text-[10px] font-black uppercase tracking-widest">Verified</span>
                                                    <CheckCircle2 size={12} />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            ) : (
                                <div className="p-20 text-center flex flex-col items-center gap-4 opacity-40 grayscale">
                                    <CreditCard size={48} />
                                    <p className="text-xs font-black uppercase tracking-[0.3em]">No gateway events logged</p>
                                </div>
                            )}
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
