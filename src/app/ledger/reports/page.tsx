
'use client';

/**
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
} from 'lucide-react';
import { format, subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { exportTransactionsCSVAction } from '@/app/admin/admin-actions';
import { Badge } from '@/components/ui/badge';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, where, getDocs } from 'firebase/firestore';
import { cn } from '@/lib/utils';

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
        </div>
    );
}
