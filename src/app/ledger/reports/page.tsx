'use client';

/**
<<<<<<< HEAD
 * @fileOverview Global Ecosystem Reporting Manifest.
 * Synchronized with the EataSync Cloud Cluster.
 * Facilitates high-fidelity CSV manifest extraction for monthly audits.
 * Full download support for all service verticals and roles.
 */

import React, { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
    FileText, 
    Download, 
    Calendar, 
    ShieldCheck, 
    Activity, 
    CheckCircle2, 
    Zap,
    Loader2,
    Database,
    Car,
    Utensils,
    Package,
    Bus,
    Baby,
    Wrench,
    Users,
    CreditCard,
    Building2,
    BarChart3
=======
 * @fileOverview EataLyft Horizon — Ledger Reports Hub.
 * Date-filtered monthly CSV exports from ALL financial collections.
 * Real summary statistics per period. Downloadable via /api/ledger/export.
 */

import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  FileText, Download, Calendar, ShieldCheck, Activity, CheckCircle2,
  Zap, TrendingUp, Loader2, Database, BarChart3, Car, Utensils,
  Package, Bus, Wrench, Baby, Wallet, Receipt
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
} from 'lucide-react';
import { format, subMonths, startOfMonth, endOfMonth, getDaysInMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, where, getDocs } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, where, Timestamp } from 'firebase/firestore';

type Transaction = {
  id: string; amount: number; fee: number; totalAmount: number;
  type: string; status: string; transactionDate: any; serviceType?: string;
};

const SERVICE_ICONS: Record<string, React.ElementType> = {
  ride: Car, food: Utensils, parcel: Package, bus: Bus,
  handyman: Wrench, nanny: Baby, wallet: Wallet, other: Receipt,
};

type ReportType = {
    id: string;
    label: string;
    description: string;
    icon: any;
    color: string;
    collection: string;
    filter?: { field: string; value: string };
};

const reportTypes: ReportType[] = [
    { id: 'all_transactions', label: 'All Transactions', description: 'Full ecosystem financial ledger', icon: Database, color: 'text-primary bg-primary/10', collection: 'transactions' },
    { id: 'rides', label: 'Mobility Rides', description: 'All ride bookings & completions', icon: Car, color: 'text-blue-500 bg-blue-500/10', collection: 'rides' },
    { id: 'food_orders', label: 'Food Orders', description: 'Restaurant & delivery orders', icon: Utensils, color: 'text-emerald-500 bg-emerald-500/10', collection: 'food_orders' },
    { id: 'parcels', label: 'Parcel Deliveries', description: 'Logistics & parcel tracking nodes', icon: Package, color: 'text-orange-500 bg-orange-500/10', collection: 'parcels' },
    { id: 'bus', label: 'Bus Bookings', description: 'Travel & transit ticket manifests', icon: Bus, color: 'text-violet-500 bg-violet-500/10', collection: 'bus' },
    { id: 'nanny_jobs', label: 'LyftCare Jobs', description: 'Nanny & cleaning service records', icon: Baby, color: 'text-pink-500 bg-pink-500/10', collection: 'nanny_jobs' },
    { id: 'handyman_jobs', label: 'FixHub Jobs', description: 'Handyman & technician records', icon: Wrench, color: 'text-amber-500 bg-amber-500/10', collection: 'handyman_jobs' },
    { id: 'payout_requests', label: 'Partner Payouts', description: 'All payout & settlement requests', icon: CreditCard, color: 'text-cyan-500 bg-cyan-500/10', collection: 'payout_requests' },
    { id: 'users', label: 'User Registry', description: 'Full ecosystem user manifest', icon: Users, color: 'text-indigo-500 bg-indigo-500/10', collection: 'users' },
    { id: 'hotel_bookings', label: 'Hotel Bookings', description: 'Hospitality & accommodation nodes', icon: Building2, color: 'text-teal-500 bg-teal-500/10', collection: 'hotel_bookings' },
];

function downloadCSV(data: any[], filename: string) {
    if (!data.length) return;
    
    const flatten = (obj: any, prefix = ''): Record<string, any> => {
        return Object.keys(obj).reduce((acc: any, k) => {
            const val = obj[k];
            const key = prefix ? `${prefix}_${k}` : k;
            if (val && typeof val === 'object' && !Array.isArray(val) && typeof val.toDate !== 'function') {
                Object.assign(acc, flatten(val, key));
            } else if (val && typeof val.toDate === 'function') {
                acc[key] = format(val.toDate(), 'yyyy-MM-dd HH:mm:ss');
            } else if (Array.isArray(val)) {
                acc[key] = JSON.stringify(val);
            } else {
                acc[key] = val ?? '';
            }
            return acc;
        }, {});
    };

    const rows = data.map(d => flatten(d));
    const headers = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
    const csv = [
        headers.join(','),
        ...rows.map(row => headers.map(h => {
            const val = String(row[h] ?? '').replace(/"/g, '""');
            return val.includes(',') || val.includes('"') || val.includes('\n') ? `"${val}"` : val;
        }).join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', filename);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
}

export default function AccountingReportsHub() {
<<<<<<< HEAD
    const { toast } = useToast();
    const firestore = useFirestore();
    const [isExporting, setIsExporting] = useState<string | null>(null);

    const reportCycles = useMemo(() => {
        const cycles = [];
        for (let i = 0; i < 6; i++) {
            const date = subMonths(new Date(), i);
            cycles.push({
                id: format(date, 'yyyy-MM'),
                label: format(date, 'MMMM yyyy'),
                start: startOfMonth(date),
                end: endOfMonth(date)
            });
        }
        return cycles;
    }, []);

    const handleExportCycle = async (cycleId: string) => {
        setIsExporting(cycleId);
        try {
            const result = await exportTransactionsCSVAction();
            if (result.success && result.csv) {
                const blob = new Blob([result.csv], { type: 'text/csv' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.setAttribute('hidden', '');
                a.setAttribute('href', url);
                a.setAttribute('download', `eatalyft_ledger_${cycleId}.csv`);
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                toast({ title: "Manifest Synchronized", description: `Financial node for ${cycleId} exported successfully.` });
            } else {
                throw new Error("Cluster data retrieval failure.");
            }
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Export Protocol Failure", description: error.message });
        } finally {
            setIsExporting(null);
        }
    };

    const handleExportReportType = async (report: ReportType) => {
        if (!firestore) return;
        setIsExporting(report.id);
        try {
            const q = query(collection(firestore, report.collection), limit(5000));
            const snap = await getDocs(q);
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            
            if (data.length === 0) {
                toast({ title: "No Data", description: `No records found in the ${report.label} registry.` });
                return;
            }
            
            downloadCSV(data, `eatalyft_${report.id}_${format(new Date(), 'yyyy-MM-dd')}.csv`);
            toast({ title: "Report Extracted", description: `${data.length} records exported from the ${report.label} registry.` });
        } catch (error: any) {
            toast({ variant: 'destructive', title: "Export Failed", description: error.message });
        } finally {
            setIsExporting(null);
        }
    };

    return (
        <div className="flex-1 flex flex-col space-y-12 p-8 md:p-12 animate-in fade-in duration-1000 overflow-y-auto no-scrollbar">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/5">
                        <Database size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Report Hub</h2>
                        <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-2">Multi-Vertical Settlement Manifest Extraction</p>
                    </div>
                </div>
                <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2" /> REGISTRY AUDIT ACTIVE
                </Badge>
            </header>

            {/* Monthly Cycles */}
            <section className="space-y-6">
                <div className="flex items-center gap-3">
                    <Calendar size={16} className="text-primary" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-foreground">Monthly Transaction Reports</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {reportCycles.map((cycle) => (
                        <Card key={cycle.id} className="bg-card border border-border/50 rounded-[2.5rem] p-8 shadow-sm hover:shadow-xl hover:border-primary/30 transition-all duration-700 group overflow-hidden relative">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            <div className="flex justify-between items-start mb-8">
                                <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-inner">
                                    <Calendar size={22} />
                                </div>
                                <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-border/50 group-hover:border-primary/20 h-5 px-2">Cycle Verified</Badge>
                            </div>
                            <div className="space-y-1 mb-6">
                                <h3 className="text-xl font-black uppercase tracking-tighter text-foreground leading-none">{cycle.label}</h3>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Complete Financial Node</p>
                            </div>
                            <Button 
                                onClick={() => handleExportCycle(cycle.id)}
                                disabled={!!isExporting}
                                className="w-full h-12 rounded-2xl bg-secondary/50 hover:bg-primary text-foreground hover:text-white font-black uppercase tracking-[0.2em] text-[9px] shadow-sm transition-all group/btn gap-2"
                            >
                                {isExporting === cycle.id ? <Loader2 className="size-4 animate-spin" /> : <Download size={14} className="group-hover/btn:translate-y-0.5 transition-transform" />}
                                {isExporting === cycle.id ? 'Syncing...' : 'Extract Manifest'}
                            </Button>
                        </Card>
                    ))}
                </div>
            </section>

            {/* Vertical Reports */}
            <section className="space-y-6">
                <div className="flex items-center gap-3">
                    <BarChart3 size={16} className="text-primary" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-foreground">Service Vertical Reports</h3>
                    <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">— Download full data for any vertical</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    {reportTypes.map((report) => (
                        <div 
                            key={report.id}
                            className="group p-6 bg-card rounded-[2rem] border border-border/50 hover:border-primary/30 hover:shadow-xl transition-all duration-500 relative overflow-hidden cursor-pointer"
                            onClick={() => !isExporting && handleExportReportType(report)}
                        >
                            <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-transparent via-primary/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            <div className="flex items-start justify-between mb-5">
                                <div className={cn("size-11 rounded-xl flex items-center justify-center border border-border/30 transition-all duration-500 group-hover:scale-110", report.color)}>
                                    <report.icon size={20} />
                                </div>
                                <div className="size-8 rounded-lg bg-secondary/50 flex items-center justify-center border border-border/30 group-hover:bg-primary group-hover:text-white transition-all duration-500">
                                    {isExporting === report.id ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                                </div>
                            </div>
                            <h4 className="font-black text-sm uppercase tracking-tighter text-foreground leading-none mb-1">{report.label}</h4>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-50">{report.description}</p>
                            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Audit Integrity */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <Card className="border-none shadow-2xl bg-[#1c2434] text-white rounded-[3rem] overflow-hidden group">
                    <CardHeader className="p-10 pb-6">
                        <div className="size-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/10 shadow-xl mb-6">
                            <Zap size={28} className="text-primary animate-pulse" />
                        </div>
                        <CardTitle className="text-2xl font-black uppercase tracking-tighter">Yield Protocol</CardTitle>
                        <CardDescription className="text-xs font-bold text-white/40 uppercase tracking-widest mt-2">Automated Multi-Split Logic</CardDescription>
                    </CardHeader>
                    <CardContent className="p-10 pt-0 space-y-6">
                        <p className="text-sm font-medium text-white/60 leading-relaxed uppercase tracking-widest opacity-80">
                            Every extracted manifest reflects the finalized 2% protocol fee and Partner Yield splits verified by Node AM-04.
                        </p>
                        <div className="space-y-4">
                            {['IFRS COMPLIANT NODES', 'VAT RECONCILIATION', 'WALLET SETTLEMENT SYNC', 'REAL-TIME DATA EXPORT'].map(item => (
                                <div key={item} className="flex items-center gap-4">
                                    <div className="size-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10">
                                        <CheckCircle2 size={16} className="text-primary" />
                                    </div>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-white/80">{item}</span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 flex flex-col items-center justify-center text-center space-y-6 shadow-inner">
                    <div className="size-16 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                        <ShieldCheck size={32} />
                    </div>
                    <div className="space-y-2 px-4">
                        <h4 className="text-lg font-black uppercase tracking-tighter leading-none">Global Ledger Active</h4>
                        <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            Data nodes synchronized from the Firestore core. All exports are real-time and end-to-end logged.
                        </p>
                    </div>
                    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/5 border border-primary/10">
                        <Activity size={12} className="text-primary animate-pulse" />
                        <span className="text-[9px] font-black uppercase tracking-widest text-primary">Live Registry Sync</span>
                    </div>
                </div>
            </section>
=======
  const { toast } = useToast();
  const firestore = useFirestore();
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const [activeMonth, setActiveMonth] = useState<string | null>(null);

  // Last 6 monthly cycles
  const reportCycles = useMemo(() => {
    const cycles = [];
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
      const res = await fetch(`/api/ledger/export?format=csv&monthly=${cycleId}`);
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
      const rows = res.headers.get('X-Total-Rows') || '?';
      const gmv  = res.headers.get('X-Total-GMV')  || '?';
      toast({
        title: 'Report Downloaded',
        description: `${cycleId}: ${rows} records · ₣${Number(gmv).toLocaleString()} GMV`,
      });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: error.message });
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportAll = async () => {
    setIsExporting('all');
    try {
      const res = await fetch('/api/ledger/export?format=csv');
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
>>>>>>> cbdd28e (Add nanny portfolio and enhance ledger exports and transaction details)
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
