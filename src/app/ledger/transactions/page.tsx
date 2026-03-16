
'use client';

/**
 * @fileOverview Global Ecosystem Financial Registry.
 * High-fidelity audit terminal for Accountants to monitor every transaction node.
 * Includes clickable rows with full transaction + mission detail drawer.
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
    Filter,
    Clock,
    CheckCircle2,
    XCircle,
    Download,
    Car,
    Utensils,
    Package,
    Bus,
    CreditCard,
    Loader2,
    X,
    ArrowUpRight,
    ArrowDownLeft,
    Wallet,
    Baby,
    Wrench,
    Building2,
    ChevronRight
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
    type: 'payment' | 'credit' | 'debit' | 'redemption' | 'payout' | 'topup';
    status: 'pending' | 'SUCCESS' | 'FAILED' | 'completed' | 'failed';
    transactionDate: any;
    details?: string;
    serviceType?: string;
    method?: string;
    reference?: string;
    missionId?: string;
    rideId?: string;
    orderId?: string;
    parcelId?: string;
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

const TransactionDetailDrawer = ({ tx, onClose }: { tx: Transaction; onClose: () => void }) => {
    const firestore = useFirestore();
    const [missionData, setMissionData] = React.useState<any>(null);
    const [missionLoading, setMissionLoading] = React.useState(false);
    const [userProfile, setUserProfile] = React.useState<any>(null);

    React.useEffect(() => {
        if (!firestore || !tx) return;

        // Fetch user profile
        if (tx.userId) {
            getDoc(doc(firestore, 'users', tx.userId)).then(snap => {
                if (snap.exists()) setUserProfile(snap.data());
            });
        }

        // Fetch linked mission
        const missionId = tx.missionId || tx.rideId || tx.orderId || tx.parcelId;
        if (!missionId) return;

        const collectionMap: Record<string, string> = {
            ride: 'rides',
            food: 'food_orders',
            parcel: 'parcels',
            bus: 'bus',
            nanny: 'nanny_jobs',
            handyman: 'handyman_jobs',
        };
        const col = collectionMap[tx.serviceType?.toLowerCase() || ''];
        if (!col) return;

        setMissionLoading(true);
        getDoc(doc(firestore, col, missionId)).then(snap => {
            if (snap.exists()) setMissionData({ id: snap.id, ...snap.data() });
        }).finally(() => setMissionLoading(false));
    }, [firestore, tx]);

    const status = (tx.status || 'pending').toUpperCase();
    const isSuccess = status === 'SUCCESS' || status === 'COMPLETED';
    const isFailed = status === 'FAILED';

    const iconMap: Record<string, any> = { ride: Car, food: Utensils, parcel: Package, bus: Bus, payout: CreditCard, nanny: Baby, handyman: Wrench };
    const Icon = iconMap[tx.serviceType?.toLowerCase() || tx.type] || (tx.type === 'credit' || tx.type === 'topup' ? ArrowUpRight : Receipt);

    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end" onClick={onClose}>
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <div
                className="relative w-full sm:w-[480px] h-[85vh] sm:h-full bg-card border-t sm:border-l sm:border-t-0 border-border/50 rounded-t-[2.5rem] sm:rounded-none overflow-y-auto no-scrollbar animate-in slide-in-from-bottom sm:slide-in-from-right duration-500 shadow-2xl flex flex-col"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="sticky top-0 z-10 bg-card/95 backdrop-blur-xl border-b border-border/10 px-8 py-6 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className={cn(
                            "size-12 rounded-2xl flex items-center justify-center border border-border/50",
                            isSuccess ? "bg-green-500/10 text-green-500" : isFailed ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
                        )}>
                            <Icon size={22} />
                        </div>
                        <div>
                            <h2 className="text-sm font-black uppercase tracking-tighter leading-none">Transaction Detail</h2>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Node Audit Record</p>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="rounded-2xl size-10 bg-secondary/50" onClick={onClose}>
                        <X size={18} />
                    </Button>
                </div>

                <div className="p-8 space-y-8 flex-1">
                    {/* Status Banner */}
                    <div className={cn(
                        "p-6 rounded-[2rem] border flex items-center justify-between",
                        isSuccess ? "bg-green-500/5 border-green-500/20" : isFailed ? "bg-destructive/5 border-destructive/20" : "bg-orange-500/5 border-orange-500/20"
                    )}>
                        <div>
                            <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">Transaction Status</p>
                            <div className="flex items-center gap-2">
                                {isSuccess ? <CheckCircle2 size={16} className="text-green-500" /> : isFailed ? <XCircle size={16} className="text-destructive" /> : <Clock size={16} className="text-orange-500" />}
                                <span className={cn("font-black text-sm uppercase tracking-tighter", isSuccess ? "text-green-500" : isFailed ? "text-destructive" : "text-orange-500")}>{status}</span>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-3xl font-black tracking-tighter text-foreground">₣{(tx.totalAmount || tx.amount || 0).toLocaleString()}</p>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-40 mt-1">Gross Total</p>
                        </div>
                    </div>

                    {/* Financial Breakdown */}
                    <div className="space-y-4">
                        <h3 className="text-[9px] font-black uppercase tracking-[0.4em] text-primary">Financial Breakdown</h3>
                        <div className="bg-secondary/30 rounded-[2rem] border border-border/50 divide-y divide-border/10 overflow-hidden">
                            {[
                                { label: 'Base Amount', value: `₣${(tx.amount || 0).toLocaleString()}` },
                                { label: 'Platform Fee (2%)', value: `₣${(tx.fee || 0).toLocaleString()}`, highlight: true },
                                { label: 'Gross Total', value: `₣${(tx.totalAmount || tx.amount || 0).toLocaleString()}`, bold: true },
                                { label: 'Payment Method', value: tx.method || 'Wallet' },
                                { label: 'Reference', value: tx.reference ? `#${tx.reference}` : `#${tx.id.substring(0, 12).toUpperCase()}` },
                            ].map(item => (
                                <div key={item.label} className="flex items-center justify-between px-6 py-4">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">{item.label}</span>
                                    <span className={cn("text-sm font-black", item.bold ? "text-foreground" : item.highlight ? "text-primary" : "text-foreground")}>{item.value}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Node Info */}
                    <div className="space-y-4">
                        <h3 className="text-[9px] font-black uppercase tracking-[0.4em] text-primary">Node Details</h3>
                        <div className="bg-secondary/30 rounded-[2rem] border border-border/50 divide-y divide-border/10 overflow-hidden">
                            {[
                                { label: 'Transaction ID', value: `#${tx.id.substring(0, 16).toUpperCase()}` },
                                { label: 'Service Vertical', value: tx.serviceType || tx.type || 'General' },
                                { label: 'Transaction Type', value: tx.type },
                                { label: 'Timestamp', value: tx.transactionDate ? format(tx.transactionDate.toDate ? tx.transactionDate.toDate() : new Date(tx.transactionDate.seconds * 1000), 'MMM d, yyyy • HH:mm') : 'Pending' },
                                ...(tx.details ? [{ label: 'Details', value: tx.details }] : []),
                            ].map(item => (
                                <div key={item.label} className="flex items-start justify-between px-6 py-4 gap-4">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60 shrink-0">{item.label}</span>
                                    <span className="text-[10px] font-bold text-right font-mono text-foreground break-all">{item.value}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* User Identity */}
                    {userProfile && (
                        <div className="space-y-4">
                            <h3 className="text-[9px] font-black uppercase tracking-[0.4em] text-primary">User Identity</h3>
                            <div className="flex items-center gap-4 p-6 bg-secondary/30 rounded-[2rem] border border-border/50">
                                <Avatar className="size-14 border-2 border-primary/10 rounded-2xl shadow-md">
                                    <AvatarImage src={userProfile.photoURL} className="object-cover" />
                                    <AvatarFallback className="font-black bg-background text-primary uppercase text-sm">{userProfile.firstName?.[0]}</AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                    <p className="font-black text-base uppercase tracking-tighter text-foreground">{userProfile.firstName} {userProfile.lastName}</p>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{userProfile.role?.replace('_', ' ')} • {userProfile.email}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Mission History */}
                    {(missionLoading || missionData) && (
                        <div className="space-y-4">
                            <h3 className="text-[9px] font-black uppercase tracking-[0.4em] text-primary">Mission History</h3>
                            {missionLoading ? (
                                <div className="h-24 bg-secondary/30 rounded-[2rem] animate-pulse border border-border/50" />
                            ) : missionData && (
                                <div className="p-6 bg-secondary/30 rounded-[2rem] border border-border/50 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary bg-primary/5">
                                            #{missionData.id.substring(0, 8).toUpperCase()}
                                        </Badge>
                                        <Badge variant="outline" className={cn(
                                            "text-[8px] font-black uppercase capitalize",
                                            missionData.status === 'completed' || missionData.status === 'delivered' ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-orange-500/10 text-orange-500 border-orange-500/20"
                                        )}>
                                            {missionData.status?.replace('_', ' ')}
                                        </Badge>
                                    </div>
                                    <div className="space-y-2">
                                        {missionData.pickupAddress && (
                                            <div className="flex gap-3 items-start">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60 shrink-0 w-16">From</span>
                                                <span className="text-[10px] font-bold text-foreground">{missionData.pickupAddress}</span>
                                            </div>
                                        )}
                                        {missionData.dropoffAddress && (
                                            <div className="flex gap-3 items-start">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60 shrink-0 w-16">To</span>
                                                <span className="text-[10px] font-bold text-foreground">{missionData.dropoffAddress}</span>
                                            </div>
                                        )}
                                        {missionData.address && (
                                            <div className="flex gap-3 items-start">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60 shrink-0 w-16">Location</span>
                                                <span className="text-[10px] font-bold text-foreground">{missionData.address}</span>
                                            </div>
                                        )}
                                        {missionData.serviceType && (
                                            <div className="flex gap-3 items-start">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60 shrink-0 w-16">Service</span>
                                                <span className="text-[10px] font-bold text-foreground uppercase">{missionData.serviceType}</span>
                                            </div>
                                        )}
                                        {missionData.category && (
                                            <div className="flex gap-3 items-start">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60 shrink-0 w-16">Category</span>
                                                <span className="text-[10px] font-bold text-foreground uppercase">{missionData.category}</span>
                                            </div>
                                        )}
                                        {(missionData.fare || missionData.totalAmount || missionData.totalCost) && (
                                            <div className="flex gap-3 items-start">
                                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-60 shrink-0 w-16">Value</span>
                                                <span className="text-[10px] font-black text-primary">₣{(missionData.fare || missionData.totalAmount || missionData.totalCost || 0).toLocaleString()}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Audit Footer */}
                    <div className="p-6 rounded-[2rem] bg-secondary/20 border border-border/30 text-center">
                        <ShieldCheck size={20} className="mx-auto text-primary mb-2 opacity-40" />
                        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-40">
                            Record verified by EataSync Node AM-04. All transactions are immutable and end-to-end logged.
                        </p>
                    </div>
                </div>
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
    const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

    const txQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(200));
    }, [firestore]);

    const { data: transactions, isLoading } = useCollection<Transaction>(txQuery);

    const filteredTx = useMemo(() => {
        const valid = transactions?.filter(t => t.id !== '_init') || [];
        let result = valid;

        if (activeFilter !== 'all') result = result.filter(t => t.type === activeFilter || t.serviceType?.toLowerCase() === activeFilter);
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            result = result.filter(t => t.id.toLowerCase().includes(q) || t.details?.toLowerCase().includes(q) || t.reference?.toLowerCase().includes(q) || t.userId?.toLowerCase().includes(q));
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
        <>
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
                                { id: 'topup', label: 'Wallet Loads' },
                                { id: 'payout', label: 'Payouts' },
                                { id: 'debit', label: 'Debits' },
                            ].map(tab => (
                                <button key={tab.id} onClick={() => setActiveFilter(tab.id)} className={cn("px-6 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shrink-0", activeFilter === tab.id ? "bg-card text-primary shadow-md" : "text-muted-foreground hover:text-foreground")}>
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">{filteredTx.length} nodes</span>
                            <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] bg-primary/5 border-primary/20 text-primary">
                                <ShieldCheck size={14} className="mr-2" /> Protocol Guard Active
                            </Badge>
                        </div>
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
                                
                                const iconMap: any = { ride: Car, food: Utensils, parcel: Package, bus: Bus, payout: CreditCard, nanny: Baby, handyman: Wrench };
                                const Icon = iconMap[tx.serviceType?.toLowerCase()] || (tx.type === 'credit' || tx.type === 'topup' ? ArrowUpRight : Receipt);
                                
                                return (
                                    <div 
                                        key={tx.id} 
                                        onClick={() => setSelectedTx(tx)}
                                        className="grid grid-cols-12 px-8 py-6 items-center group hover:bg-secondary/30 transition-all duration-500 relative cursor-pointer"
                                    >
                                        <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                        <div className="col-span-2 flex items-center gap-4">
                                            <div className={cn("size-10 rounded-2xl flex items-center justify-center border border-border/50 shadow-sm transition-all", isSuccess ? "bg-green-500/5 text-green-500" : "bg-primary/5 text-primary")}>
                                                <Icon size={20} />
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-[10px] font-black uppercase tracking-tighter text-foreground truncate">{tx.serviceType || tx.type || 'Audit'}</span>
                                                <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-60">{tx.transactionDate ? format(tx.transactionDate.toDate ? tx.transactionDate.toDate() : new Date(tx.transactionDate.seconds * 1000), 'MMM d, p') : 'Pending'}</span>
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
                                        <div className="col-span-2 text-right flex items-center justify-end gap-3">
                                            <span className="font-black text-base tracking-tighter">₣{(tx.totalAmount || tx.amount || 0).toLocaleString()}</span>
                                            <ChevronRight size={14} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </div>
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

            {selectedTx && (
                <TransactionDetailDrawer tx={selectedTx} onClose={() => setSelectedTx(null)} />
            )}
        </>
    );
}
