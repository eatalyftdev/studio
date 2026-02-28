
'use client';

/**
 * @fileOverview Global Ecosystem Ledger Terminal.
 * Centralized audit hub for all financial movements across EataLyft.
 * Synchronized with the MeSomb Gateway and EataPay Wallet core.
 * Features state-aware visualization for Successful and Failed nodes.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { 
    Receipt, 
    ArrowUpRight, 
    ArrowDownLeft, 
    Search, 
    Filter, 
    ShieldCheck, 
    Activity,
    CreditCard,
    Wallet,
    Car,
    Utensils,
    Package,
    Bus,
    ChevronRight,
    Smartphone,
    CheckCircle2,
    XCircle,
    Clock,
    User,
    TrendingUp,
    Zap
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    netAmount?: number;
    gatewayFee?: number;
    type: 'payment' | 'credit' | 'debit' | 'redemption';
    status: 'pending' | 'completed' | 'failed';
    transactionDate: any;
    details?: string;
    serviceType?: string;
    method?: string;
    reference?: string;
    error?: string;
};

const IdentityNode = ({ uid }: { uid: string }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = useState<any>(null);

    useEffect(() => {
        if (!firestore || !uid) return;
        getDoc(doc(firestore, 'users', uid)).then(snap => {
            if (snap.exists()) setProfile(snap.data());
        });
    }, [firestore, uid]);

    if (!profile) return <div className="h-4 w-24 bg-secondary animate-pulse rounded-lg"></div>;

    return (
        <div className="flex items-center gap-3">
            <Avatar className="size-8 border border-border/50 rounded-lg">
                <AvatarImage src={profile.photoURL} />
                <AvatarFallback className="font-black text-[10px] bg-secondary text-primary uppercase">{profile.firstName?.[0]}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-foreground truncate max-w-[120px] uppercase tracking-tighter">
                    {profile.firstName} {profile.lastName}
                </span>
                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                    {profile.role?.replace('_', ' ') || 'User'} Node
                </span>
            </div>
        </div>
    );
};

export default function GlobalLedgerPage() {
    const firestore = useFirestore();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');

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

    const stats = useMemo(() => {
        const valid = transactions?.filter(t => t.id !== '_init' && t.status === 'completed') || [];
        const totalVolume = valid.reduce((sum, t) => sum + t.amount, 0);
        const totalFees = valid.reduce((sum, t) => sum + (t.gatewayFee || 0), 0);
        
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayVolume = valid.filter(t => (t.transactionDate?.toDate ? t.transactionDate.toDate() : new Date()) >= today).reduce((sum, t) => sum + t.amount, 0);
        
        return { totalVolume, todayVolume, totalFees, count: valid.length };
    }, [transactions]);

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="flex flex-col space-y-10 animate-in fade-in duration-1000">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <Receipt size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Global Ledger</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Cross-Vertical Financial Audit Hub</p>
                    </div>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="relative group flex-1 sm:w-64 max-w-xs">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold text-sm" placeholder="Filter Ledger..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                    </div>
                    <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary animate-pulse">
                        <ShieldCheck size={14} className="mr-2" /> AM-04 SECURE
                    </Badge>
                </div>
            </header>

            <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="bg-primary text-white border-none shadow-2xl rounded-[2.5rem] overflow-hidden group">
                    <div className="absolute top-0 right-0 p-8 opacity-10 rotate-12 transition-transform group-hover:rotate-0 duration-1000"><TrendingUp size={120} /></div>
                    <CardContent className="p-8 space-y-2 relative z-10">
                        <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Cumulative Volume</p>
                        <h3 className="text-4xl font-black tracking-tighter leading-none">₣{stats.totalVolume.toLocaleString()}</h3>
                        <div className="mt-6 flex items-center gap-2 text-[9px] font-black uppercase tracking-widest bg-white/10 w-fit px-3 py-1 rounded-lg border border-white/10">
                            <CheckCircle2 size={12} /> {stats.count} Verified Nodes
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-card border-border/50 shadow-sm rounded-[2.5rem] overflow-hidden group hover:border-primary/30 transition-all duration-500">
                    <CardContent className="p-8 flex flex-col justify-between h-full space-y-2">
                        <div className="flex justify-between items-start">
                            <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm"><Activity size={24}/></div>
                            <Badge className="bg-green-500/10 text-green-500 border-none font-black text-[8px] uppercase tracking-widest">+12.5% Today</Badge>
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] mt-6">Daily Throughput</p>
                            <h3 className="text-3xl font-black tracking-tighter text-foreground mt-1">₣{stats.todayVolume.toLocaleString()}</h3>
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-card border-border/50 shadow-sm rounded-[2.5rem] overflow-hidden group hover:border-blue-500/30 transition-all duration-500">
                    <CardContent className="p-8 flex flex-col justify-between h-full space-y-2">
                        <div className="flex justify-between items-start">
                            <div className="size-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-600 shadow-sm"><Zap size={24}/></div>
                            <Badge className="bg-blue-500/10 text-blue-600 border-none font-black text-[8px] uppercase tracking-widest">Protocol yield</Badge>
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] mt-6">Total Gateway Fees</p>
                            <h3 className="text-3xl font-black tracking-tighter text-foreground mt-1">₣{stats.totalFees.toLocaleString()}</h3>
                        </div>
                    </CardContent>
                </Card>
            </section>

            <section className="space-y-6">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Transaction Registry</h3>
                    <div className="flex gap-2">
                        {['all', 'ride', 'food', 'parcel', 'topup'].map(f => (
                            <button key={f} onClick={() => setActiveFilter(f)} className={cn("px-4 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all", activeFilter === f ? "bg-primary text-white shadow-lg shadow-primary/20" : "bg-secondary text-muted-foreground hover:bg-secondary/80")}>{f}</button>
                        ))}
                    </div>
                </div>

                <div className="bg-card rounded-[3rem] border border-border/50 shadow-sm overflow-hidden flex flex-col">
                    <div className="grid grid-cols-12 px-8 py-5 border-b border-border/10 bg-secondary/20 text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
                        <div className="col-span-2">Vertical Node</div>
                        <div className="col-span-3">User Identity</div>
                        <div className="col-span-3">Reference / details</div>
                        <div className="col-span-2 text-center">Status</div>
                        <div className="col-span-2 text-right">Settlement</div>
                    </div>
                    
                    <div className="flex-1 divide-y divide-border/10 max-h-[600px] overflow-y-auto no-scrollbar">
                        {filteredTx.length > 0 ? filteredTx.map((tx) => {
                            const isCredit = tx.type === 'credit' || tx.type === 'payment';
                            const iconMap: any = { ride: Car, food: Utensils, parcel: Package, bus: Bus };
                            const Icon = iconMap[tx.serviceType?.toLowerCase()] || (tx.type === 'credit' ? Wallet : Receipt);
                            const color = isCredit ? "text-green-500" : "text-primary";
                            
                            return (
                                <div key={tx.id} className="grid grid-cols-12 px-8 py-6 items-center group hover:bg-secondary/30 transition-all duration-500 relative">
                                    <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                    
                                    <div className="col-span-2 flex items-center gap-4">
                                        <div className={cn("size-10 rounded-2xl flex items-center justify-center border border-border/50 shadow-sm transition-all group-hover:scale-110", isCredit ? "bg-green-500/5 text-green-500" : "bg-primary/5 text-primary")}>
                                            <Icon size={20} />
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-[10px] font-black uppercase tracking-tighter text-foreground truncate">{tx.serviceType || 'Audit'}</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-60">{tx.transactionDate ? format(tx.transactionDate.toDate(), 'MMM d, p') : 'Pending'}</span>
                                        </div>
                                    </div>

                                    <div className="col-span-3">
                                        <IdentityNode uid={tx.userId} />
                                    </div>

                                    <div className="col-span-3 pr-6">
                                        <p className="text-[10px] font-black uppercase tracking-tighter text-foreground truncate">{tx.details || 'Ecosystem Settlement'}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-[8px] font-mono font-bold text-muted-foreground uppercase opacity-40">Ref: {tx.reference || tx.id.substring(0,12)}</span>
                                            {tx.gatewayFee && (
                                                <Badge variant="outline" className="h-4 border-primary/20 text-primary text-[7px] px-1 font-black">FEE: ₣{tx.gatewayFee}</Badge>
                                            )}
                                        </div>
                                        {tx.status === 'failed' && tx.error && (
                                            <p className="text-[8px] font-bold text-destructive uppercase mt-1 truncate">{tx.error}</p>
                                        )}
                                    </div>

                                    <div className="col-span-2 flex justify-center">
                                        <Badge variant="outline" className={cn(
                                            "capitalize h-5 text-[8px] font-black px-2 tracking-widest border-none",
                                            tx.status === 'completed' ? "bg-green-500/10 text-green-500" : (tx.status === 'failed' ? "bg-destructive/10 text-destructive" : "bg-orange-500/10 text-orange-500")
                                        )}>
                                            {tx.status === 'failed' ? <XCircle className="size-2.5 mr-1" /> : (tx.status === 'completed' ? <CheckCircle2 className="size-2.5 mr-1" /> : <Clock className="size-2.5 mr-1" />)}
                                            {tx.status}
                                        </Badge>
                                    </div>

                                    <div className="col-span-2 text-right">
                                        <p className={cn("text-lg font-black tracking-tighter leading-none", tx.status === 'failed' ? 'opacity-40 line-through' : color)}>
                                            {tx.type === 'credit' ? '+' : '-'}₣{tx.amount.toLocaleString()}
                                        </p>
                                        <span className="text-[8px] font-black uppercase tracking-widest opacity-40 mt-1 block">{tx.method?.toUpperCase() || 'EATAPAY'}</span>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div className="py-40 text-center opacity-20 grayscale flex flex-col items-center gap-6">
                                <Receipt size={64} />
                                <h3 className="text-xl font-black uppercase tracking-[0.4em]">No financial nodes found</h3>
                            </div>
                        )}
                    </div>
                </div>
            </section>
        </div>
    );
}
