'use client';

/**
 * @fileOverview EataLyft Horizon — Global Ledger Audit Terminal.
 * Full financial registry for accountants — every transaction node across all services.
 * Clickable rows → full invoice/receipt detail. Date range & service filters. CSV/PDF export.
 */

import { apiClient } from '@/lib/api-client';
import React, { useState, useMemo } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Receipt, Search, ShieldCheck, Activity, Filter, Clock, CheckCircle2, XCircle,
  Download, Car, Utensils, Package, Bus, Wrench, Baby, CreditCard, Wallet,
  Loader2, ChevronRight, Calendar, X, ArrowUpRight, ArrowDownLeft
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format, startOfDay, endOfDay, isAfter, isBefore, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';

type Transaction = {
  id: string; userId: string; amount: number; fee: number; totalAmount: number;
  type: 'payment' | 'credit' | 'debit' | 'redemption' | 'payout' | 'topup' | string;
  status: string; transactionDate: any; details?: string; serviceType?: string;
  method?: string; reference?: string;
};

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

  const txQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(200));
  }, [firestore]);

  const { data: transactions, isLoading } = useCollection<Transaction>(txQuery);

  const filteredTx = useMemo(() => {
    const valid = transactions?.filter(t => t.id !== '_init') || [];
    let result = valid;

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
      const res = await apiClient(`/api/ledger/export?${params}`);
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
}
