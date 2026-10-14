'use client';

/**
 * @fileOverview Universal Transaction Ledger Component.
 * Aggregates ALL financial movements for any user/role by their UID:
 *  - Top-level `transactions` collection (MoMo top-ups, service payments, payouts)
 *  - Top-level `payout_requests` collection (payout history — pending/accepted/failed)
 *  - `users/{uid}/transactions` subcollection (role-specific settled transactions)
 * Merges, deduplicates and sorts by date so every row — success, pending, failed — is visible.
 */

import React, { useMemo, useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import {
    collection,
    query,
    where,
    orderBy,
    limit,
} from 'firebase/firestore';
import {
    CheckCircle2,
    Clock,
    XCircle,
    ArrowDownLeft,
    ArrowUpRight,
    Banknote,
    Wallet,
    Car,
    Utensils,
    Package,
    Bus,
    Wrench,
    Baby,
    BedDouble,
    Receipt,
    Search,
    Filter,
    Loader2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type TxStatus = 'pending' | 'completed' | 'success' | 'failed' | 'processing' | string;

type UnifiedTx = {
    id: string;
    uid: string;
    amount: number;
    fee?: number;
    totalAmount?: number;
    type: string;
    status: TxStatus;
    details: string;
    serviceType?: string;
    method?: string;
    date: Date | null;
    source: 'global' | 'payout' | 'user';
};

const safeDate = (val: any): Date | null => {
    if (!val) return null;
    if (val?.toDate) return val.toDate();
    if (typeof val === 'number') return new Date(val);
    if (typeof val === 'string') return new Date(val);
    return null;
};

const STATUS_CFG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
    success:    { label: 'Success',    color: 'text-green-600 bg-green-500/10 border-green-500/20',   icon: CheckCircle2 },
    completed:  { label: 'Completed',  color: 'text-green-600 bg-green-500/10 border-green-500/20',   icon: CheckCircle2 },
    SUCCESS:    { label: 'Success',    color: 'text-green-600 bg-green-500/10 border-green-500/20',   icon: CheckCircle2 },
    COMPLETED:  { label: 'Completed',  color: 'text-green-600 bg-green-500/10 border-green-500/20',   icon: CheckCircle2 },
    accepted:   { label: 'Accepted',   color: 'text-green-600 bg-green-500/10 border-green-500/20',   icon: CheckCircle2 },
    pending:    { label: 'Pending',    color: 'text-orange-500 bg-orange-500/10 border-orange-500/20', icon: Clock },
    PENDING:    { label: 'Pending',    color: 'text-orange-500 bg-orange-500/10 border-orange-500/20', icon: Clock },
    processing: { label: 'Processing', color: 'text-orange-500 bg-orange-500/10 border-orange-500/20', icon: Clock },
    PROCESSING: { label: 'Processing', color: 'text-orange-500 bg-orange-500/10 border-orange-500/20', icon: Clock },
    failed:     { label: 'Failed',     color: 'text-red-500 bg-red-500/10 border-red-500/20',          icon: XCircle },
    FAILED:     { label: 'Failed',     color: 'text-red-500 bg-red-500/10 border-red-500/20',          icon: XCircle },
};

const getStatusCfg = (status: string) =>
    STATUS_CFG[status] ?? { label: status.replace(/_/g, ' '), color: 'text-muted-foreground bg-secondary border-border/50', icon: Clock };

const getTypeIcon = (serviceType?: string, txType?: string) => {
    const s = (serviceType || txType || '').toLowerCase();
    if (s.includes('ride') || s.includes('mobility')) return Car;
    if (s.includes('food') || s.includes('restaurant')) return Utensils;
    if (s.includes('parcel') || s.includes('logistic') || s.includes('delivery')) return Package;
    if (s.includes('bus') || s.includes('travel')) return Bus;
    if (s.includes('handyman') || s.includes('fix')) return Wrench;
    if (s.includes('nanny') || s.includes('care')) return Baby;
    if (s.includes('hotel') || s.includes('stay')) return BedDouble;
    if (s.includes('payout') || s.includes('withdrawal')) return Banknote;
    if (s.includes('top') || s.includes('topup') || s.includes('wallet') || s.includes('credit')) return Wallet;
    return Receipt;
};

const isCredit = (type: string, source: string) => {
    const t = (type || '').toLowerCase();
    if (source === 'payout') return false;
    if (t === 'credit' || t === 'payment' || t === 'redemption' || t === 'bonus' || t === 'topup') return true;
    return false;
};

const StatusBadge = ({ status }: { status: string }) => {
    const cfg = getStatusCfg(status);
    const Icon = cfg.icon;
    return (
        <Badge variant="outline" className={cn('h-5 text-[8px] font-black uppercase tracking-widest px-1.5 gap-1 border', cfg.color)}>
            <Icon size={9} />
            {cfg.label}
        </Badge>
    );
};

type Props = {
    uid: string;
    maxItems?: number;
    showSearch?: boolean;
    className?: string;
};

export default function TransactionLedger({ uid, maxItems = 50, showSearch = true, className }: Props) {
    const firestore = useFirestore();
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState<'all' | 'success' | 'pending' | 'failed'>('all');
    const [receipt, setReceipt] = useState<UnifiedTx | null>(null);

    // 1. Top-level `transactions` where userId == uid
    const globalTxQ = useMemoFirebase(() => {
        if (!firestore || !uid) return null;
        return query(
            collection(firestore, 'transactions'),
            where('userId', '==', uid),
            orderBy('transactionDate', 'desc'),
            limit(maxItems)
        );
    }, [firestore, uid, maxItems]);

    // 2. `payout_requests` where userId == uid
    const payoutQ = useMemoFirebase(() => {
        if (!firestore || !uid) return null;
        return query(
            collection(firestore, 'payout_requests'),
            where('userId', '==', uid),
            orderBy('requestedAt', 'desc'),
            limit(30)
        );
    }, [firestore, uid]);

    // 3. `users/{uid}/transactions` subcollection (role-specific)
    const userTxQ = useMemoFirebase(() => {
        if (!firestore || !uid) return null;
        return query(
            collection(firestore, 'users', uid, 'transactions'),
            orderBy('transactionDate', 'desc'),
            limit(maxItems)
        );
    }, [firestore, uid, maxItems]);

    const { data: globalTxData, isLoading: l1 } = useCollection<any>(globalTxQ);
    const { data: payoutData, isLoading: l2 } = useCollection<any>(payoutQ);
    const { data: userTxData, isLoading: l3 } = useCollection<any>(userTxQ);

    const isLoading = l1 || l2 || l3;

    const transactions = useMemo(() => {
        const seen = new Set<string>();
        const rows: UnifiedTx[] = [];

        const addRow = (row: UnifiedTx) => {
            if (seen.has(row.id)) return;
            seen.add(row.id);
            rows.push(row);
        };

        // Global transactions (top-ups, payments)
        (globalTxData || []).filter(t => t.id !== '_init').forEach(t => {
            addRow({
                id: t.id,
                uid: t.userId,
                amount: Number(t.amount || 0),
                fee: Number(t.fee || 0),
                totalAmount: Number(t.totalAmount || t.amount || 0),
                type: t.type || 'payment',
                status: t.status || 'pending',
                details: t.details || t.serviceType || 'Transaction',
                serviceType: t.serviceType,
                method: t.method,
                date: safeDate(t.transactionDate),
                source: 'global',
            });
        });

        // Payout requests
        (payoutData || []).filter(p => p.id !== '_init').forEach(p => {
            addRow({
                id: `payout_${p.id}`,
                uid: p.userId,
                amount: Number(p.amount || 0),
                fee: Number(p.fee || 0),
                totalAmount: Number(p.netAmount || p.amount || 0),
                type: 'payout',
                status: p.status || 'pending',
                details: `Payout — ${p.method || 'MoMo'}`,
                serviceType: 'payout',
                method: p.method,
                date: safeDate(p.requestedAt),
                source: 'payout',
            });
        });

        // User subcollection transactions (role-specific)
        (userTxData || []).filter(t => t.id !== '_init').forEach(t => {
            addRow({
                id: `user_${t.id}`,
                uid,
                amount: Number(t.amount || 0),
                type: t.type || 'credit',
                status: t.status || 'completed',
                details: t.details || t.serviceType || 'Settlement',
                serviceType: t.serviceType,
                date: safeDate(t.transactionDate),
                source: 'user',
            });
        });

        // Sort by date descending
        return rows.sort((a, b) => {
            const da = a.date?.getTime() ?? 0;
            const db = b.date?.getTime() ?? 0;
            return db - da;
        });
    }, [globalTxData, payoutData, userTxData, uid]);

    const filtered = useMemo(() => {
        let list = transactions;

        if (filterStatus !== 'all') {
            list = list.filter(t => {
                const s = (t.status || '').toLowerCase();
                if (filterStatus === 'success') return s === 'success' || s === 'completed' || s === 'accepted';
                if (filterStatus === 'pending') return s === 'pending' || s === 'processing';
                if (filterStatus === 'failed') return s === 'failed';
                return true;
            });
        }

        if (search.trim()) {
            const q = search.toLowerCase();
            list = list.filter(t =>
                (t.details || '').toLowerCase().includes(q) ||
                (t.serviceType || '').toLowerCase().includes(q) ||
                (t.type || '').toLowerCase().includes(q) ||
                (t.id || '').toLowerCase().includes(q)
            );
        }

        return list;
    }, [transactions, filterStatus, search]);

    if (isLoading) {
        return (
            <div className="py-16 flex items-center justify-center gap-3 text-muted-foreground opacity-40">
                <Loader2 size={20} className="animate-spin" />
                <span className="text-[10px] font-black uppercase tracking-[0.3em]">Syncing Ledger...</span>
            </div>
        );
    }

    return (
        <div className={cn('space-y-6', className)}>
            {showSearch && (
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1 group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input
                            className="h-11 pl-11 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold text-xs"
                            placeholder="Search transactions..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                    <div className="flex items-center gap-1.5 bg-secondary/30 rounded-2xl p-1 border border-border/50">
                        {(['all', 'success', 'pending', 'failed'] as const).map(f => (
                            <button
                                key={f}
                                onClick={() => setFilterStatus(f)}
                                className={cn(
                                    'px-3 h-9 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all',
                                    filterStatus === f
                                        ? 'bg-white shadow text-primary'
                                        : 'text-muted-foreground hover:bg-white/50'
                                )}
                            >
                                {f === 'all' ? 'All' : f === 'success' ? '✓ Done' : f === 'pending' ? '⏳ Pending' : '✕ Failed'}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <div className="grid grid-cols-2 gap-3">
                {([
                    { label: 'Shown inflow', value: filtered.filter(t => isCredit(t.type, t.source)).reduce((n, t) => n + t.amount, 0), credit: true },
                    { label: 'Shown outflow', value: filtered.filter(t => !isCredit(t.type, t.source)).reduce((n, t) => n + t.amount, 0), credit: false },
                ] as const).map(s => (
                    <div key={s.label} className="rounded-2xl border border-border/50 bg-card p-4 shadow-sm">
                        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{s.label}</p>
                        <p className={cn('mt-1 text-xl font-black tracking-tighter tabular-nums', s.credit ? 'text-green-600' : 'text-foreground')}>
                            {s.credit ? '+' : '-'}₣{Math.floor(s.value).toLocaleString()}
                        </p>
                    </div>
                ))}
            </div>

            <div className="bg-card rounded-[2.5rem] border border-border/50 shadow-sm overflow-hidden divide-y divide-border/50">
                {filtered.length > 0 ? (
                    filtered.map(tx => {
                        const credit = isCredit(tx.type, tx.source);
                        const Icon = getTypeIcon(tx.serviceType, tx.type);
                        return (
                            <button
                                key={tx.id}
                                type="button"
                                onClick={() => setReceipt(tx)}
                                aria-label={`View receipt for ${tx.details}`}
                                className="flex w-full items-center justify-between p-5 text-left hover:bg-secondary/30 transition-all duration-300 group"
                            >
                                <div className="flex items-center gap-4 min-w-0">
                                    <div className={cn(
                                        'size-12 rounded-2xl flex items-center justify-center border shrink-0 transition-all duration-300 group-hover:scale-105',
                                        credit
                                            ? 'bg-green-500/10 text-green-600 border-green-500/20'
                                            : tx.source === 'payout'
                                                ? 'bg-blue-500/10 text-blue-600 border-blue-500/20'
                                                : 'bg-red-500/10 text-red-500 border-red-500/20'
                                    )}>
                                        <Icon size={22} />
                                    </div>
                                    <div className="flex flex-col min-w-0">
                                        <span className="font-black text-sm uppercase tracking-tight text-foreground truncate max-w-[180px] group-hover:text-primary transition-colors">
                                            {tx.details}
                                        </span>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">
                                                {tx.date ? format(tx.date, 'MMM d, yyyy · p') : 'Syncing...'}
                                            </span>
                                            {tx.source === 'payout' && (
                                                <Badge variant="outline" className="h-4 text-[7px] font-black uppercase px-1 border-blue-500/20 text-blue-500 bg-blue-500/5">
                                                    Payout
                                                </Badge>
                                            )}
                                            {tx.source === 'global' && tx.method && (
                                                <Badge variant="outline" className="h-4 text-[7px] font-black uppercase px-1">
                                                    {tx.method}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col items-end gap-1.5 shrink-0 ml-4">
                                    <p className={cn(
                                        'font-black text-lg tracking-tighter leading-none',
                                        credit ? 'text-green-600' : tx.source === 'payout' ? 'text-blue-600' : 'text-foreground'
                                    )}>
                                        {credit ? '+' : '-'}₣{tx.amount.toLocaleString()}
                                    </p>
                                    {tx.fee && tx.fee > 0 && (
                                        <span className="text-[8px] font-bold text-muted-foreground opacity-50 tracking-wider">
                                            Fee ₣{tx.fee.toLocaleString()}
                                        </span>
                                    )}
                                    <StatusBadge status={tx.status} />
                                </div>
                            </button>
                        );
                    })
                ) : (
                    <div className="py-24 text-center flex flex-col items-center gap-5 opacity-20 grayscale">
                        <Receipt size={56} />
                        <div className="space-y-1">
                            <p className="text-sm font-black uppercase tracking-[0.3em]">Ledger Empty</p>
                            <p className="text-[9px] font-bold uppercase tracking-widest">No transactions match your filter</p>
                        </div>
                    </div>
                )}
            </div>

            <Dialog open={!!receipt} onOpenChange={(open) => { if (!open) setReceipt(null); }}>
                <DialogContent className="max-w-sm rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl bg-background max-h-[90dvh] overflow-y-auto overscroll-contain">
                    <DialogHeader className="p-6 pb-4">
                        <DialogTitle className="text-base font-black uppercase tracking-tighter">Fiscal Receipt</DialogTitle>
                    </DialogHeader>
                    {receipt && (
                        <div className="px-6 pb-6 space-y-3 text-sm">
                            <div className="rounded-2xl bg-secondary/40 p-4 space-y-2">
                                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Reference</span><span className="font-mono font-bold text-right break-all">{receipt.id}</span></div>
                                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Description</span><span className="font-bold text-right">{receipt.details}</span></div>
                                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Date (WAT)</span><span className="font-bold text-right">{receipt.date ? receipt.date.toLocaleString('en-GB', { timeZone: 'Africa/Douala' }) : '—'}</span></div>
                                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Channel</span><span className="font-bold text-right">{receipt.method || receipt.serviceType || receipt.type}</span></div>
                                <div className="flex justify-between gap-3"><span className="text-muted-foreground">Amount</span><span className="font-black tabular-nums">₣{Math.floor(receipt.amount).toLocaleString()}</span></div>
                                {receipt.fee ? (
                                    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Fee</span><span className="font-bold tabular-nums">₣{Math.floor(receipt.fee).toLocaleString()}</span></div>
                                ) : null}
                                <div className="flex justify-between gap-3 border-t border-border/50 pt-2"><span className="text-muted-foreground">Status</span><StatusBadge status={receipt.status} /></div>
                            </div>
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="h-12 w-full rounded-2xl bg-secondary font-black uppercase tracking-widest text-[10px] transition-transform active:scale-95"
                            >
                                Print / Share Receipt
                            </button>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {filtered.length > 0 && (
                <div className="flex items-center justify-between px-2">
                    <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-40">
                        {filtered.length} record{filtered.length !== 1 ? 's' : ''} · All sources merged
                    </span>
                    <div className="flex items-center gap-3 opacity-30">
                        <div className="size-1.5 rounded-full bg-green-500" />
                        <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                            {filtered.filter(t => { const s = t.status.toLowerCase(); return s === 'success' || s === 'completed' || s === 'accepted'; }).length} settled
                        </span>
                        <div className="size-1.5 rounded-full bg-orange-500" />
                        <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                            {filtered.filter(t => { const s = t.status.toLowerCase(); return s === 'pending' || s === 'processing'; }).length} pending
                        </span>
                        <div className="size-1.5 rounded-full bg-red-500" />
                        <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground">
                            {filtered.filter(t => t.status.toLowerCase() === 'failed').length} failed
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
}
