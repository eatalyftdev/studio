
'use client';

/**
 * @fileOverview Global Ecosystem Reporting Manifest.
 * Synchronized with the EataSync Cloud Cluster.
 * Facilitates high-fidelity CSV manifest extraction for monthly audits.
 */

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
    FileText, 
    Download, 
    Calendar, 
    ShieldCheck, 
    Activity, 
    CheckCircle2, 
    Clock,
    Zap,
    TrendingUp,
    Loader2,
    Database,
    ChevronRight,
    Search
} from 'lucide-react';
import { format, subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { exportTransactionsCSVAction } from '@/app/admin/admin-actions';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function AccountingReportsHub() {
    const { toast } = useToast();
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

    function useMemo<T>(factory: () => T, deps: any[]): T {
        return React.useMemo(factory, deps);
    }

    const handleExportCycle = async (cycleId: string) => {
        setIsExporting(cycleId);
        try {
            // Priority Dispatch: Trigger server-side manifest aggregation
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
                <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2" /> REGISTRY AUDIT ACTIVE
                </Badge>
            </header>

            <section className="grid grid-cols-1 md:grid-cols-12 gap-10 items-start">
                
                {/* Export Control Grid */}
                <div className="md:col-span-8 space-y-8">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                        {reportCycles.map((cycle) => (
                            <Card key={cycle.id} className="bg-card border border-border/50 rounded-[2.5rem] p-8 shadow-sm hover:shadow-xl hover:border-primary/30 transition-all duration-700 group overflow-hidden relative">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                <div className="flex justify-between items-start mb-10">
                                    <div className="size-14 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all duration-500 shadow-inner">
                                        <Calendar size={28} />
                                    </div>
                                    <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-border/50 group-hover:border-primary/20 h-5 px-2">Cycle Verified</Badge>
                                </div>
                                <div className="space-y-1 mb-8">
                                    <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground leading-none">{cycle.label}</h3>
                                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60">Complete Financial Node</p>
                                </div>
                                <Button 
                                    onClick={() => handleExportCycle(cycle.id)}
                                    disabled={!!isExporting}
                                    className="w-full h-14 rounded-2xl bg-secondary/50 hover:bg-primary text-foreground hover:text-white font-black uppercase tracking-[0.2em] text-[10px] shadow-sm transition-all group/btn"
                                >
                                    {isExporting === cycle.id ? <Loader2 className="size-4 animate-spin mr-2" /> : <Download size={16} className="mr-2 group-hover/btn:translate-y-0.5 transition-transform" />}
                                    {isExporting === cycle.id ? 'Syncing...' : 'Extract Manifest'}
                                </Button>
                                <div className="absolute -right-4 -bottom-4 size-20 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </Card>
                        ))}
                    </div>
                </div>

                {/* Audit Integrity Sidebar */}
                <aside className="md:col-span-4 space-y-8">
                    <Card className="border-none shadow-2xl bg-[#1c2434] text-white rounded-[3rem] overflow-hidden group">
                        <CardHeader className="p-10 pb-6">
                            <div className="size-14 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/10 shadow-xl mb-6">
                                <Zap size={28} className="text-primary animate-pulse" />
                            </div>
                            <CardTitle className="text-2xl font-black uppercase tracking-tighter">Yield Protocol</CardTitle>
                            <CardDescription className="text-xs font-bold text-white/40 uppercase tracking-widest mt-2">Automated Multi-Split Logic</CardDescription>
                        </CardHeader>
                        <CardContent className="p-10 pt-0 space-y-8">
                            <p className="text-sm font-medium text-white/60 leading-relaxed uppercase tracking-widest opacity-80">
                                Every extracted manifest reflects the finalized 2% protocol fee and Partner Yield splits verified by Node AM-04.
                            </p>
                            <div className="space-y-4">
                                <div className="flex items-center gap-4 group/item">
                                    <div className="size-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10 group-hover/item:border-primary/50 transition-all"><CheckCircle2 size={16} className="text-primary" /></div>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-white/80">IFRS COMPLIANT NODES</span>
                                </div>
                                <div className="flex items-center gap-4 group/item">
                                    <div className="size-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10 group-hover/item:border-primary/50 transition-all"><CheckCircle2 size={16} className="text-primary" /></div>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-white/80">VAT RECONCILIATION</span>
                                </div>
                                <div className="flex items-center gap-4 group/item">
                                    <div className="size-8 rounded-lg bg-white/5 flex items-center justify-center border border-white/10 group-hover/item:border-primary/50 transition-all"><CheckCircle2 size={16} className="text-primary" /></div>
                                    <span className="text-[10px] font-black uppercase tracking-widest text-white/80">WALLET SETTLEMENT SYNC</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                        <div className="size-16 rounded-[1.5rem] bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                            <ShieldCheck size={32} />
                        </div>
                        <div className="space-y-2 px-4">
                            <h4 className="text-lg font-black uppercase tracking-tighter leading-none">Global Ledger active</h4>
                            <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                Data nodes are synchronized from the Firestore core. Any manual ledger adjustments are end-to-end logged.
                            </p>
                        </div>
                    </div>
                </aside>
            </section>
        </div>
    );
}
