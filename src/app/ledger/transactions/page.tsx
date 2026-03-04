
'use client';

/**
 * @fileOverview Global Ecosystem Financial Registry.
 * High-fidelity audit terminal for Accountants to monitor every transaction node.
 */

import React, { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Receipt, 
    Search, 
    ShieldCheck, 
    Activity,
    ArrowDownLeft, 
    ArrowUpRight, 
    Filter,
    Clock,
    CheckCircle2,
    XCircle,
    Download,
    Car,
    Utensils,
    Package,
    Bus,
    CreditCard
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { exportTransactionsCSVAction } from '@/app/admin/admin-actions';
import { useToast } from '@/hooks/use-toast';

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    fee: number;
    totalAmount: number;
    type: 'payment' | 'credit' | 'debit' | 'redemption' | 'payout';
    status: 'pending' | 'SUCCESS' | 'FAILED' | 'completed' | 'failed';
    transactionDate: any;
    details?: string;
    serviceType?: string;
    method?: string;
    reference?: string;
};

const IdentityNode = ({ uid }: { uid: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !uid) return;
        getDoc(doc(firestore, 'users', uid)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, uid]);

    if (!profile) return <div className="h-4 w-20 bg-secondary animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2 group">
            <Avatar className="size-7 border border-border/50 group-hover:border-primary/20 transition-all rounded-lg overflow-hidden">
                <AvatarImage src={profile.photoURL} className="object-cover" />
                <AvatarFallback className="font-black text-[8px] bg-secondary text-primary uppercase">{profile.firstName?.[0]}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-bold text-foreground truncate max-w-[120px] uppercase tracking-tighter leading-none">
                    {profile.firstName} {profile.lastName}
                </span>
                <span className="text-[7px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                    {profile.role?.replace('_', ' ') || 'User'} Node
                </span>
            </div>
        </div>
    );
};

export default function GlobalLedgerAudit() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');
    const [isExporting, setIsExporting] = useState(false);

    const txQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(100));
    }, [firestore]);

    const { data: transactions, isLoading } = useCollection<Transaction>(txQuery);

    const filteredTx = useMemo(() => {
        const valid = transactions?.filter(t => t.id !== '_init') || [];
        let result = valid;

        if (activeFilter !== 'all') result = result.filter(t => t.type === activeFilter || t.serviceType?.toLowerCase() === activeFilter);
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            result = result.filter(t => t.id.toLowerCase().includes(q) || t.details?.toLowerCase().includes(q) || t.reference?.toLowerCase().includes(q));
        }
        return result;
    }, [transactions, activeFilter, searchQuery]);

    const handleExport = async () => {
        setIsExporting(true);
        try {
            const result = await exportTransactionsCSVAction();
            if (result.success && result.csv) {
                const blob = new Blob([result.csv], { type: 'text/csv' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.setAttribute('hidden', '');
                a.setAttribute('href', url);
                a.setAttribute('download', `ledger_audit_${format(new Date(), 'yyyy-MM-dd')}.csv`);
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                toast({ title: "Audit Log Exported", description: "CSV manifest downloaded successfully." });
            }
        } catch (e: any) {
            toast({ variant: 'destructive', title: "Export Failed", description: e.message });
        } finally {
            setIsExporting(false);
        }
    };

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="flex flex-col h-full bg-background animate-in fade-in duration-700 overflow-hidden">
            <header className="sticky top-0 z-40 bg-card border-b border-border/50 px-8 h-24 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/5">
                        <Receipt size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Global Ledger</h1>
                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-2 opacity-60">High-Precision Financial Audit</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group w-80">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner text-[10px] font-black uppercase tracking-widest focus-visible:ring-primary/20" 
                            placeholder="Search Ledger Nodes..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <Button 
                        onClick={handleExport}
                        disabled={isExporting}
                        variant="outline" 
                        className="h-12 px-6 rounded-2xl font-black text-[9px] uppercase tracking-[0.2em] border-primary/20 text-primary bg-primary/5 hover:bg-primary hover:text-white transition-all shadow-sm gap-2"
                    >
                        {isExporting ? <Loader2 className="size-4 animate-spin" /> : <Download size={14} />}
                        Export CSV
                    </Button>
                </div>
            </header>

            <main className="flex-1 overflow-hidden flex flex-col p-8 gap-8">
                <div className="flex items-center justify-between">
                    <div className="flex bg-secondary/30 h-12 p-1 rounded-2xl border border-border/50 overflow-x-auto no-scrollbar">
                        {[
                            { id: 'all', label: 'All Transactions' },
                            { id: 'payment', label: 'Settlements' },
                            { id: 'credit', label: 'Top-Ups' },
                            { id: 'payout', label: 'Payouts' }
                        ].map(tab => (
                            <button key={tab.id} onClick={() => setActiveFilter(tab.id)} className={cn("px-8 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0", activeFilter === tab.id ? "bg-card text-primary shadow-md" : "text-muted-foreground hover:text-foreground")}>
                                {tab.label}
                            </button>
                        ))}
                    </div>
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] bg-primary/5 border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2" /> Protocol Guard Active
                    </Badge>
                </div>

                <div className="bg-card rounded-[3rem] border border-border/50 shadow-sm flex-1 overflow-hidden flex flex-col">
                    <div className="grid grid-cols-12 px-8 py-5 border-b border-border/10 bg-secondary/20 text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
                        <div className="col-span-2">Vertical Node</div>
                        <div className="col-span-3">User Identity</div>
                        <div className="col-span-2">Status</div>
                        <div className="col-span-2 text-right">Base Amount</div>
                        <div className="col-span-1 text-right">Fee (2%)</div>
                        <div className="col-span-2 text-right">Gross Total</div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
                        {filteredTx.map((tx) => {
                            const status = (tx.status || 'pending').toUpperCase();
                            const isSuccess = status === 'SUCCESS' || status === 'COMPLETED';
                            const isFailed = status === 'FAILED';
                            
                            const iconMap: any = { ride: Car, food: Utensils, parcel: Package, bus: Bus, payout: CreditCard };
                            const Icon = iconMap[tx.serviceType?.toLowerCase()] || (tx.type === 'credit' ? Wallet : Receipt);
                            
                            return (
                                <div key={tx.id} className="grid grid-cols-12 px-8 py-6 items-center group hover:bg-secondary/30 transition-all duration-500 relative">
                                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    <div className="col-span-2 flex items-center gap-4">
                                        <div className={cn("size-10 rounded-2xl flex items-center justify-center border border-border/50 shadow-sm transition-all", isSuccess ? "bg-green-500/5 text-green-500" : "bg-primary/5 text-primary")}>
                                            <Icon size={20} />
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-[10px] font-black uppercase tracking-tighter text-foreground truncate">{tx.serviceType || tx.type || 'Audit'}</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-60">{tx.transactionDate ? format(tx.transactionDate.toDate(), 'MMM d, p') : 'Pending'}</span>
                                        </div>
                                    </div>
                                    <div className="col-span-3"><IdentityNode uid={tx.userId} /></div>
                                    <div className="col-span-2 flex justify-center">
                                        <Badge variant="outline" className={cn(
                                            "capitalize h-5 text-[8px] font-black px-2 tracking-widest border-none",
                                            isSuccess ? "bg-green-500/10 text-green-500" : (isFailed ? "bg-destructive/10 text-destructive" : "bg-orange-500/10 text-orange-500")
                                        )}>
                                            {status}
                                        </Badge>
                                    </div>
                                    <div className="col-span-2 text-right font-bold text-sm">₣{(tx.amount || 0).toLocaleString()}</div>
                                    <div className="col-span-1 text-right text-[10px] font-black text-primary">₣{(tx.fee || 0).toLocaleString()}</div>
                                    <div className="col-span-2 text-right font-black text-base tracking-tighter">₣{(tx.totalAmount || tx.amount || 0).toLocaleString()}</div>
                                </div>
                            );
                        })}
                        {filteredTx.length === 0 && (
                            <div className="py-40 text-center opacity-20 grayscale flex flex-col items-center gap-6">
                                <Receipt size={64} />
                                <h3 className="text-xl font-black uppercase tracking-[0.4em]">No nodes found</h3>
                            </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
