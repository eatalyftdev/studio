'use client';

/**
 * @fileOverview EataLyft Horizon — Ledger Reports Hub.
 * Date-filtered monthly CSV exports from ALL financial collections.
 * Real summary statistics per period. Downloadable via /api/ledger/export.
 */

import { apiClient } from '@/lib/api-client';
import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  FileText, Download, Calendar, ShieldCheck, Activity, CheckCircle2,
  Zap, TrendingUp, Loader2, Database, BarChart3, Car, Utensils,
  Package, Bus, Wrench, Baby, Wallet, Receipt
} from 'lucide-react';
import { format, subMonths, startOfMonth, endOfMonth, getDaysInMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { cn } from '@/lib/utils';

type Transaction = {
  id: string; amount: number; fee: number; totalAmount: number;
  type: string; status: string; transactionDate: any; serviceType?: string;
};

const SERVICE_ICONS: Record<string, React.ElementType> = {
  ride: Car, food: Utensils, parcel: Package, bus: Bus,
  handyman: Wrench, nanny: Baby, wallet: Wallet, other: Receipt,
};

export default function AccountingReportsHub() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [activeMonth, setActiveMonth] = useState<string | null>(null);

  // Last 6 monthly cycles
  const reportCycles = useMemo(() => {
    const cycles: { id: string; label: string; start: Date; end: Date; days: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const date = subMonths(new Date(), i);
      cycles.push({
        id:    format(date, 'yyyy-MM'),
        label: format(date, 'MMMM yyyy'),
        start: startOfMonth(date),
        end:   endOfMonth(date),
        days:  getDaysInMonth(date),
      });
    }
    return cycles;
  }, []);

  // Fetch last 1000 transactions to compute per-month stats client-side
  const txQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'transactions'), orderBy('transactionDate', 'desc'), limit(1000));
  }, [firestore]);

  const { data: transactions } = useCollection<Transaction>(txQuery);

  // Compute stats per cycle
  const cycleStats = useMemo(() => {
    const stats: Record<string, { gmv: number; fees: number; count: number; byService: Record<string, number> }> = {};
    if (!transactions) return stats;

    const valid = transactions.filter(t => t.id !== '_init');
    reportCycles.forEach(cycle => {
      const inPeriod = valid.filter(t => {
        try {
          const d = t.transactionDate?.toDate?.();
          return d && d >= cycle.start && d <= cycle.end;
        } catch { return false; }
      });
      const byService: Record<string, number> = {};
      inPeriod.forEach(t => {
        const svc = (t.serviceType || t.type || 'other').toLowerCase();
        byService[svc] = (byService[svc] || 0) + (t.amount || 0);
      });
      stats[cycle.id] = {
        gmv:       inPeriod.reduce((s, t) => s + (t.amount || 0), 0),
        fees:      inPeriod.reduce((s, t) => s + (t.fee || 0), 0),
        count:     inPeriod.length,
        byService,
      };
    });
    return stats;
  }, [transactions, reportCycles]);

  const handleExportCycle = async (cycleId: string) => {
    setIsExporting(cycleId);
    try {
      const res = await apiClient(`/api/ledger/export?format=csv&monthly=${cycleId}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Export failed' }));
        throw new Error(err.error || 'Export failed');
      }
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url;
      a.download = `eatalyft_ledger_${cycleId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        title: 'Report Downloaded',
        description: `${cycleId} ledger exported successfully.`,
      });
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportAll = async () => {
    setIsExporting('all');
    try {
      const res = await apiClient('/api/ledger/export?format=csv');
      if (!res.ok) throw new Error('Full export failed');
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url;
      a.download = `eatalyft_ledger_full_${format(new Date(), 'yyyy-MM-dd')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Full Ledger Exported', description: 'All-time CSV manifest downloaded.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: e.message });
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col space-y-10 p-8 md:p-12 animate-in fade-in duration-1000 overflow-y-auto no-scrollbar">
      <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/5">
            <Database size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Report Hub</h2>
            <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-2">Historical Settlement Manifest Extraction</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
            <ShieldCheck size={14} className="mr-2" /> Registry Audit Active
          </Badge>
          <Button
            onClick={handleExportAll}
            disabled={!!isExporting}
            variant="outline"
            className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-widest border-primary/20 text-primary bg-primary/5 hover:bg-primary hover:text-white gap-2 transition-all"
          >
            {isExporting === 'all' ? <Loader2 className="size-4 animate-spin" /> : <Download size={14} />}
            Full Export
          </Button>
        </div>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
        {/* Monthly cycle cards */}
        <div className="md:col-span-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {reportCycles.map(cycle => {
              const stats = cycleStats[cycle.id] || { gmv: 0, fees: 0, count: 0, byService: {} };
              const topServices = Object.entries(stats.byService).sort((a, b) => b[1] - a[1]).slice(0, 3);

              return (
                <Card
                  key={cycle.id}
                  className={cn(
                    'bg-card border rounded-[2.5rem] shadow-sm hover:shadow-xl hover:border-primary/30 transition-all duration-500 group overflow-hidden relative cursor-pointer',
                    activeMonth === cycle.id ? 'border-primary/40 shadow-primary/10' : 'border-border/50'
                  )}
                  onClick={() => setActiveMonth(activeMonth === cycle.id ? null : cycle.id)}
                >
                  <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

                  <CardContent className="p-7 space-y-5">
                    <div className="flex justify-between items-start">
                      <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-inner">
                        <Calendar size={24} />
                      </div>
                      <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-border/50 h-5 px-2">
                        {stats.count} nodes
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <h3 className="text-xl font-black uppercase tracking-tighter text-foreground leading-none">{cycle.label}</h3>
                      <div className="flex items-center gap-4">
                        <div>
                          <p className="text-2xl font-black tracking-tighter text-primary leading-none">₣{stats.gmv.toLocaleString()}</p>
                          <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mt-0.5">GMV</p>
                        </div>
                        <div>
                          <p className="text-lg font-black tracking-tighter text-green-600 leading-none">₣{stats.fees.toLocaleString()}</p>
                          <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mt-0.5">Fees</p>
                        </div>
                      </div>
                    </div>

                    {/* Top services */}
                    {topServices.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {topServices.map(([svc, amt]) => {
                          const Icon = SERVICE_ICONS[svc] || Receipt;
                          return (
                            <div key={svc} className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-secondary/50 border border-border/50">
                              <Icon size={10} className="text-primary" />
                              <span className="text-[9px] font-black uppercase">{svc}</span>
                              <span className="text-[9px] font-bold text-muted-foreground">₣{amt.toLocaleString()}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <Button
                      onClick={e => { e.stopPropagation(); handleExportCycle(cycle.id); }}
                      disabled={!!isExporting}
                      className="w-full h-12 rounded-2xl bg-secondary/50 hover:bg-primary text-foreground hover:text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-sm transition-all gap-2"
                    >
                      {isExporting === cycle.id
                        ? <Loader2 className="size-4 animate-spin" />
                        : <Download size={14} />}
                      {isExporting === cycle.id ? 'Exporting…' : 'Download CSV'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Audit integrity sidebar */}
        <aside className="md:col-span-4 space-y-8">
          <Card className="border-none shadow-2xl bg-[#1c2434] text-white rounded-[3rem] overflow-hidden group">
            <CardHeader className="p-10 pb-6">
              <div className="size-14 rounded-2xl bg-white/10 flex items-center justify-center border border-white/10 shadow-xl mb-6">
                <Zap size={28} className="text-primary animate-pulse" />
              </div>
              <CardTitle className="text-2xl font-black uppercase tracking-tighter">Yield Protocol</CardTitle>
              <CardDescription className="text-xs font-bold text-white/40 uppercase tracking-widest mt-2">Automated Multi-Split Logic</CardDescription>
            </CardHeader>
            <CardContent className="p-10 pt-0 space-y-6">
              <p className="text-sm font-medium text-white/60 leading-relaxed tracking-widest">
                Every extracted manifest reflects the platform commission, partner yield splits, and VAT reconciliation verified by Node AM-04.
              </p>
              {[
                'IFRS Compliant Nodes',
                'VAT Reconciliation',
                'Wallet Settlement Sync',
                'All Services Aggregated',
                'Real-time Firestore Data',
              ].map(item => (
                <div key={item} className="flex items-center gap-4">
                  <div className="size-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10">
                    <CheckCircle2 size={16} className="text-primary" />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-white/80">{item}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* All-time stats */}
          <div className="bg-card border border-border/50 rounded-[2.5rem] p-7 space-y-4">
            <h3 className="text-sm font-black uppercase tracking-widest text-foreground">All-Time Summary</h3>
            {[
              { label: '6-Month GMV', value: `₣${reportCycles.reduce((s, c) => s + (cycleStats[c.id]?.gmv || 0), 0).toLocaleString()}` },
              { label: 'Total Fees',  value: `₣${reportCycles.reduce((s, c) => s + (cycleStats[c.id]?.fees || 0), 0).toLocaleString()}` },
              { label: 'Tx Count',   value: reportCycles.reduce((s, c) => s + (cycleStats[c.id]?.count || 0), 0).toString() },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center justify-between py-2 border-b border-border/30 last:border-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</span>
                <span className="text-sm font-black text-foreground">{value}</span>
              </div>
            ))}
          </div>

          <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4 shadow-inner">
            <div className="size-14 rounded-2xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
              <ShieldCheck size={28} />
            </div>
            <h4 className="text-sm font-black uppercase tracking-widest text-foreground">Global Ledger Active</h4>
            <p className="text-[9px] text-muted-foreground font-medium leading-relaxed tracking-widest opacity-60">
              Reports include all services: rides, food, parcels, bus, handyman, nanny, and wallet transactions.
            </p>
          </div>
        </aside>
      </section>
    </div>
  );
}
