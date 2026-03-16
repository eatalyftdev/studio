'use client';

/**
<<<<<<< HEAD
 * @fileOverview Global Ecosystem Financial Registry.
 * High-fidelity audit terminal for Accountants to monitor every transaction node.
 * Includes clickable rows with full transaction + mission detail drawer.
=======
 * @fileOverview EataLyft Horizon — Global Ledger Audit Terminal.
 * Full financial registry for accountants — every transaction node across all services.
 * Clickable rows → full invoice/receipt detail. Date range & service filters. CSV/PDF export.
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
 */

import React, { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
<<<<<<< HEAD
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
=======
import {
  Receipt, Search, ShieldCheck, Activity, Filter, Clock, CheckCircle2, XCircle,
  Download, Car, Utensils, Package, Bus, Wrench, Baby, CreditCard, Wallet,
  Loader2, ChevronRight, Calendar
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, startOfDay, endOfDay, isAfter, isBefore, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';

type Transaction = {
<<<<<<< HEAD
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
=======
  id: string; userId: string; amount: number; fee: number; totalAmount: number;
  type: 'payment' | 'credit' | 'debit' | 'redemption' | 'payout' | 'topup' | string;
  status: string; transactionDate: any; details?: string; serviceType?: string;
  method?: string; reference?: string;
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
};

const IdentityNode = ({ uid }: { uid: string }) => {
  const firestore = useFirestore();
  const [profile, setProfile] = React.useState<any>(null);
  React.useEffect(() => {
    if (!firestore || !uid) return;
    getDoc(doc(firestore, 'users', uid)).then(snap => { if (snap.exists()) setProfile(snap.data()); });
  }, [firestore, uid]);
  if (!profile) return <div className="h-4 w-20 bg-secondary animate-pulse rounded" />;
  return (
    <div className="flex items-center gap-2 group">
      <Avatar className="size-7 border border-border/50 rounded-lg overflow-hidden">
        <AvatarImage src={profile.photoURL} className="object-cover" />
        <AvatarFallback className="font-black text-[8px] bg-secondary text-primary uppercase">{profile.firstName?.[0]}</AvatarFallback>
      </Avatar>
      <div className="flex flex-col min-w-0">
        <span className="text-[11px] font-bold text-foreground truncate max-w-[120px] uppercase tracking-tighter leading-none">{profile.firstName} {profile.lastName}</span>
        <span className="text-[7px] font-black text-muted-foreground uppercase tracking-widest opacity-60">{profile.role?.replace('_', ' ') || 'User'}</span>
      </div>
    </div>
  );
};

<<<<<<< HEAD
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
=======
const SERVICE_ICONS: Record<string, React.ElementType> = {
  ride: Car, food: Utensils, parcel: Package, bus: Bus,
  handyman: Wrench, nanny: Baby, wallet: Wallet, payout: CreditCard,
};

const FILTERS = [
  { id: 'all',      label: 'All' },
  { id: 'payment',  label: 'Payments' },
  { id: 'credit',   label: 'Top-Ups' },
  { id: 'payout',   label: 'Payouts' },
  { id: 'ride',     label: 'Rides' },
  { id: 'food',     label: 'Food' },
  { id: 'parcel',   label: 'Parcels' },
  { id: 'handyman', label: 'Handyman' },
  { id: 'nanny',    label: 'Nanny' },
];

export default function GlobalLedgerAudit() {
  const firestore = useFirestore();
  const router    = useRouter();
  const { toast } = useToast();

  const [searchQuery,  setSearchQuery]  = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [startDate,    setStartDate]    = useState('');
  const [endDate,      setEndDate]      = useState('');
  const [isExporting,  setIsExporting]  = useState(false);
  const [showFilters,  setShowFilters]  = useState(false);
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)

  const txQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(200));
  }, [firestore]);

  const { data: transactions, isLoading } = useCollection<Transaction>(txQuery);

<<<<<<< HEAD
        if (activeFilter !== 'all') result = result.filter(t => t.type === activeFilter || t.serviceType?.toLowerCase() === activeFilter);
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            result = result.filter(t => t.id.toLowerCase().includes(q) || t.details?.toLowerCase().includes(q) || t.reference?.toLowerCase().includes(q) || t.userId?.toLowerCase().includes(q));
        }
        return result;
    }, [transactions, activeFilter, searchQuery]);
=======
  const filteredTx = useMemo(() => {
    const valid = transactions?.filter(t => t.id !== '_init') || [];
    let result = valid;
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)

    if (activeFilter !== 'all') {
      result = result.filter(t =>
        t.type === activeFilter ||
        t.serviceType?.toLowerCase() === activeFilter
      );
    }

    if (startDate) {
      const start = startOfDay(parseISO(startDate));
      result = result.filter(t => {
        try { return !isBefore(t.transactionDate?.toDate?.(), start); } catch { return true; }
      });
    }
    if (endDate) {
      const end = endOfDay(parseISO(endDate));
      result = result.filter(t => {
        try { return !isAfter(t.transactionDate?.toDate?.(), end); } catch { return true; }
      });
    }

<<<<<<< HEAD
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
=======
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(t =>
        t.id.toLowerCase().includes(q) ||
        t.details?.toLowerCase().includes(q) ||
        t.reference?.toLowerCase().includes(q) ||
        t.userId?.toLowerCase().includes(q) ||
        t.serviceType?.toLowerCase().includes(q)
      );
    }
    return result;
  }, [transactions, activeFilter, searchQuery, startDate, endDate]);

  const summary = useMemo(() => ({
    totalAmount: filteredTx.reduce((s, t) => s + (t.amount || 0), 0),
    totalFees:   filteredTx.reduce((s, t) => s + (t.fee || 0), 0),
    totalGross:  filteredTx.reduce((s, t) => s + (t.totalAmount || t.amount || 0), 0),
  }), [filteredTx]);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const params = new URLSearchParams({ format: 'csv' });
      if (startDate) params.set('startDate', startDate);
      if (endDate)   params.set('endDate', endDate);
      if (activeFilter !== 'all') params.set('serviceType', activeFilter);
      const res = await fetch(`/api/ledger/export?${params}`);
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url;
      a.download = `ledger_${format(new Date(), 'yyyy-MM-dd')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Ledger Exported', description: `${filteredTx.length} transactions downloaded.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: e.message });
    } finally {
      setIsExporting(false);
    }
  };

  const handleRowClick = (tx: Transaction) => {
    router.push(`/history/transaction/${tx.id}`);
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex flex-col h-full bg-background animate-in fade-in duration-700 overflow-hidden">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-card border-b border-border/50 px-8 py-4 flex items-center justify-between shrink-0 gap-4">
        <div className="flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-lg border border-primary/5">
            <Receipt size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Global Ledger</h1>
            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.3em] mt-1 opacity-60">
              {filteredTx.length} records · ₣{summary.totalGross.toLocaleString()} gross
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative group w-64 hidden md:block">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              className="h-12 pl-11 rounded-2xl bg-secondary/50 border-none text-[10px] font-black uppercase tracking-widest"
              placeholder="Search nodes..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setShowFilters(v => !v)}
            className={cn('size-12 rounded-2xl', showFilters && 'bg-primary text-white border-primary')}
          >
            <Filter size={18} />
          </Button>
          <Button
            onClick={handleExport}
            disabled={isExporting}
            variant="outline"
            className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.2em] border-primary/20 text-primary bg-primary/5 hover:bg-primary hover:text-white gap-2 transition-all"
          >
            {isExporting ? <Loader2 className="size-4 animate-spin" /> : <Download size={14} />}
            CSV
          </Button>
        </div>
      </header>

      {/* Filters Bar */}
      {showFilters && (
        <div className="bg-card border-b border-border/50 px-8 py-4 space-y-3 animate-in slide-in-from-top-2 duration-300">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map(f => (
              <button
                key={f.id}
                onClick={() => setActiveFilter(f.id)}
                className={cn(
                  'px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all',
                  activeFilter === f.id ? 'bg-primary text-white shadow-md' : 'bg-secondary text-muted-foreground hover:text-foreground'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Calendar size={14} className="text-muted-foreground shrink-0" />
            <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
              className="h-10 rounded-xl bg-secondary/50 border-none text-[11px] font-bold w-40" />
            <span className="text-muted-foreground text-xs font-bold">to</span>
            <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
              className="h-10 rounded-xl bg-secondary/50 border-none text-[11px] font-bold w-40" />
            {(startDate || endDate) && (
              <button onClick={() => { setStartDate(''); setEndDate(''); }}
                className="text-[10px] font-black text-destructive uppercase tracking-widest hover:underline">
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      <main className="flex-1 overflow-hidden flex flex-col p-4 md:p-8 gap-4">
        {/* Summary bar */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Base Amount', value: `₣${summary.totalAmount.toLocaleString()}`, color: 'text-foreground' },
            { label: 'Fees Earned', value: `₣${summary.totalFees.toLocaleString()}`,   color: 'text-primary' },
            { label: 'Gross Total', value: `₣${summary.totalGross.toLocaleString()}`,  color: 'text-green-600' },
          ].map(({ label, value, color }) => (
            <div key={label} className="rounded-2xl p-3 bg-secondary/30 border border-border/50 flex flex-col">
              <span className={cn('text-lg font-black tracking-tighter leading-none', color)}>{value}</span>
              <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-1">{label}</span>
            </div>
          ))}
        </div>

        {/* Table */}
        <div className="bg-card rounded-[2.5rem] border border-border/50 shadow-sm flex-1 overflow-hidden flex flex-col">
          {/* Column headers */}
          <div className="hidden md:grid grid-cols-12 px-6 py-4 border-b border-border/10 bg-secondary/20 text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">
            <div className="col-span-2">Service</div>
            <div className="col-span-3">User</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2 text-right">Amount</div>
            <div className="col-span-1 text-right">Fee</div>
            <div className="col-span-1 text-right">Total</div>
            <div className="col-span-1 text-right">Method</div>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-border/10">
            {filteredTx.map(tx => {
              const status    = (tx.status || 'pending').toUpperCase();
              const isSuccess = status === 'SUCCESS' || status === 'COMPLETED';
              const isFailed  = status === 'FAILED';
              const Icon      = SERVICE_ICONS[tx.serviceType?.toLowerCase() || ''] ||
                                (tx.type === 'credit' ? Wallet : Receipt);
              const dateStr   = tx.transactionDate?.toDate
                ? format(tx.transactionDate.toDate(), 'MMM d, p')
                : '—';

              return (
                <div
                  key={tx.id}
                  onClick={() => handleRowClick(tx)}
                  className="grid grid-cols-12 px-6 py-5 items-center group hover:bg-secondary/30 transition-all duration-300 relative cursor-pointer active:scale-[0.995]"
                >
                  <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity rounded-l-2xl" />

                  {/* Service + date */}
                  <div className="col-span-3 md:col-span-2 flex items-center gap-3">
                    <div className={cn('size-10 rounded-2xl flex items-center justify-center border border-border/50 shadow-sm shrink-0',
                      isSuccess ? 'bg-green-500/5 text-green-500' : 'bg-primary/5 text-primary'
                    )}>
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0 hidden md:block">
                      <span className="text-[10px] font-black uppercase tracking-tighter text-foreground truncate block">{tx.serviceType || tx.type || 'Ledger'}</span>
                      <span className="text-[8px] font-bold text-muted-foreground opacity-60">{dateStr}</span>
                    </div>
                  </div>

                  {/* User */}
                  <div className="col-span-4 md:col-span-3">
                    {tx.userId ? <IdentityNode uid={tx.userId} /> : <span className="text-[10px] font-bold text-muted-foreground">—</span>}
                  </div>

                  {/* Status */}
                  <div className="col-span-2 flex justify-center">
                    <Badge variant="outline" className={cn(
                      'capitalize h-5 text-[8px] font-black px-2 tracking-widest border-none',
                      isSuccess ? 'bg-green-500/10 text-green-500' : isFailed ? 'bg-destructive/10 text-destructive' : 'bg-orange-500/10 text-orange-500'
                    )}>
                      {isSuccess ? <CheckCircle2 size={8} className="mr-1" /> : isFailed ? <XCircle size={8} className="mr-1" /> : <Clock size={8} className="mr-1" />}
                      {status}
                    </Badge>
                  </div>

                  {/* Amount */}
                  <div className="col-span-1 md:col-span-2 text-right font-bold text-sm">₣{(tx.amount || 0).toLocaleString()}</div>
                  <div className="col-span-1 text-right text-[10px] font-black text-primary hidden md:block">₣{(tx.fee || 0).toLocaleString()}</div>
                  <div className="col-span-1 text-right font-black text-sm tracking-tighter hidden md:block">₣{(tx.totalAmount || tx.amount || 0).toLocaleString()}</div>
                  <div className="col-span-1 text-right text-[8px] font-bold text-muted-foreground uppercase hidden md:block truncate">
                    {tx.method || '—'}
                  </div>

                  <ChevronRight size={14} className="absolute right-4 opacity-0 group-hover:opacity-30 transition-opacity text-foreground" />
                </div>
              );
            })}

            {filteredTx.length === 0 && (
              <div className="py-40 text-center opacity-20 grayscale flex flex-col items-center gap-6">
                <Receipt size={64} />
                <h3 className="text-xl font-black uppercase tracking-[0.4em]">No records found</h3>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
}
