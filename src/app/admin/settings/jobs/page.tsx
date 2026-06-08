'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import { apiClient } from '@/lib/api-client';
import {
    Play,
    Clock,
    CheckCircle2,
    XCircle,
    Loader2,
    RefreshCw,
    Activity,
    Zap,
    Car,
    ShoppingBag,
    DollarSign,
    Bell,
    Package,
    ChevronDown,
    ChevronRight,
    Calendar,
    MessageSquare,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow, format } from 'date-fns';

const PREDEFINED_JOBS = [
    {
        id: 'cancel-stale-rides',
        name: 'Cancel Stale Rides',
        description: 'Auto-cancel ride requests with no driver assigned after 30 minutes.',
        module: 'Mobility',
        schedule: 'Every 15 min',
        icon: Car,
        color: 'text-blue-500',
        bg: 'bg-blue-500/10',
    },
    {
        id: 'cancel-stale-food',
        name: 'Cancel Stale Food Orders',
        description: 'Auto-cancel food orders with no vendor response after 60 minutes.',
        module: 'Food',
        schedule: 'Every 30 min',
        icon: ShoppingBag,
        color: 'text-orange-500',
        bg: 'bg-orange-500/10',
    },
    {
        id: 'sync-driver-availability',
        name: 'Sync Driver Availability',
        description: 'Mark drivers offline if their heartbeat is missing for over 15 minutes.',
        module: 'Dispatch',
        schedule: 'Every 5 min',
        icon: Zap,
        color: 'text-emerald-500',
        bg: 'bg-emerald-500/10',
    },
    {
        id: 'reconcile-payments',
        name: 'Payment Reconciliation',
        description: 'Auto-fail payment transactions stuck in pending for over 24 hours.',
        module: 'Payments',
        schedule: 'Every 6 hours',
        icon: DollarSign,
        color: 'text-amber-500',
        bg: 'bg-amber-500/10',
    },
    {
        id: 'notification-queue',
        name: 'Notification Dispatch Queue',
        description: 'Dispatch all scheduled notifications that are due.',
        module: 'Notifications',
        schedule: 'Every 1 min',
        icon: Bell,
        color: 'text-purple-500',
        bg: 'bg-purple-500/10',
    },
    {
        id: 'wa-broadcast-scheduler',
        name: 'WA Broadcast Scheduler',
        description: 'Fire any WhatsApp broadcast campaigns whose scheduled time has passed. Resolves recipients, sends in controlled batches, and updates campaign records.',
        module: 'Messaging',
        schedule: 'Every 1 min',
        icon: MessageSquare,
        color: 'text-green-600',
        bg: 'bg-green-500/10',
    },
];

type JobMeta = {
    lastRun?: any;
    lastStatus?: 'success' | 'failed';
    lastDuration?: number;
    lastResult?: string;
};

type Execution = {
    id: string;
    startedAt: any;
    endedAt?: any;
    status: 'running' | 'success' | 'failed';
    duration?: number;
    triggeredBy?: string;
    result?: { processed: number; message: string };
    error?: string;
};

function JobCard({
    job,
    meta,
    onRun,
    runningId,
}: {
    job: (typeof PREDEFINED_JOBS)[0];
    meta: JobMeta | null;
    onRun: (id: string) => Promise<void>;
    runningId: string | null;
}) {
    const Icon = job.icon;
    const [showHistory, setShowHistory] = useState(false);
    const firestore = useFirestore();
    const [executions, setExecutions] = useState<Execution[]>([]);
    const [loadingExec, setLoadingExec] = useState(false);

    const loadHistory = async () => {
        if (!firestore) return;
        setLoadingExec(true);
        try {
            const { getDocs } = await import('firebase/firestore');
            const execRef = collection(firestore, `system/settings/cron_jobs/${job.id}/executions`);
            const q = query(execRef, orderBy('startedAt', 'desc'), limit(5));
            const snap = await getDocs(q);
            setExecutions(snap.docs.map(d => ({ ...(d.data() as Omit<Execution, 'id'>), id: d.id })));
        } catch (e) {
            console.error('Failed to load execution history:', e);
        } finally {
            setLoadingExec(false);
        }
    };

    const handleToggleHistory = () => {
        if (!showHistory) loadHistory();
        setShowHistory(v => !v);
    };

    const isRunning = runningId === job.id;

    return (
        <Card className="border-none shadow-sm bg-card rounded-[3rem] overflow-hidden group">
            <CardHeader className="bg-secondary/30 border-b border-border/10 p-8 flex flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-5">
                    <div className={cn(
                        "size-14 rounded-[1.5rem] flex items-center justify-center border border-border/50 shadow-sm transition-all duration-500",
                        job.bg, job.color
                    )}>
                        <Icon size={26} />
                    </div>
                    <div>
                        <CardTitle className="text-base font-black uppercase tracking-tight">{job.name}</CardTitle>
                        <div className="flex items-center gap-2 mt-1.5">
                            <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest px-2 border-border/30">{job.module}</Badge>
                            <span className="text-[9px] font-bold text-muted-foreground opacity-50 flex items-center gap-1">
                                <Clock className="size-2.5" /> {job.schedule}
                            </span>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {meta?.lastStatus && (
                        <div className={cn(
                            "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest",
                            meta.lastStatus === 'success' ? "bg-emerald-500/10 text-emerald-500" : "bg-destructive/10 text-destructive"
                        )}>
                            {meta.lastStatus === 'success' ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
                            {meta.lastStatus}
                        </div>
                    )}
                    <Button
                        onClick={() => onRun(job.id)}
                        disabled={isRunning || !!runningId}
                        className="h-11 px-6 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20 gap-2"
                    >
                        {isRunning ? <Loader2 className="animate-spin size-4" /> : <Play className="size-4" />}
                        Run Now
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="p-8 space-y-5">
                <p className="text-[11px] text-muted-foreground font-medium leading-relaxed opacity-70">{job.description}</p>
                {meta && (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {meta.lastRun && (
                            <div className="bg-secondary/30 rounded-2xl p-4 space-y-1">
                                <p className="text-[8px] font-black uppercase tracking-widest opacity-40">Last Run</p>
                                <p className="text-[11px] font-bold">
                                    {formatDistanceToNow(meta.lastRun?.toDate?.() || new Date(meta.lastRun), { addSuffix: true })}
                                </p>
                            </div>
                        )}
                        {meta.lastDuration !== undefined && (
                            <div className="bg-secondary/30 rounded-2xl p-4 space-y-1">
                                <p className="text-[8px] font-black uppercase tracking-widest opacity-40">Duration</p>
                                <p className="text-[11px] font-bold">{(meta.lastDuration / 1000).toFixed(2)}s</p>
                            </div>
                        )}
                        {meta.lastResult && (
                            <div className="bg-secondary/30 rounded-2xl p-4 space-y-1 md:col-span-1 col-span-2">
                                <p className="text-[8px] font-black uppercase tracking-widest opacity-40">Last Result</p>
                                <p className="text-[10px] font-medium text-muted-foreground truncate">{meta.lastResult}</p>
                            </div>
                        )}
                    </div>
                )}
                <button
                    type="button"
                    onClick={handleToggleHistory}
                    className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
                >
                    {showHistory ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                    Execution History
                </button>
                {showHistory && (
                    <div className="space-y-3 pt-2">
                        {loadingExec ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="size-5 animate-spin text-primary" />
                            </div>
                        ) : executions.length === 0 ? (
                            <div className="py-8 text-center opacity-30">
                                <Activity className="size-6 mx-auto mb-2" />
                                <p className="text-[9px] font-black uppercase tracking-widest">No executions yet</p>
                            </div>
                        ) : executions.map(exec => (
                            <div key={exec.id} className={cn(
                                "flex items-start justify-between gap-4 p-4 rounded-2xl border",
                                exec.status === 'success' ? "border-emerald-500/20 bg-emerald-500/5" :
                                exec.status === 'failed' ? "border-destructive/20 bg-destructive/5" :
                                "border-border/30 bg-secondary/20"
                            )}>
                                <div className="flex items-center gap-3">
                                    {exec.status === 'success' ? <CheckCircle2 className="size-4 text-emerald-500 shrink-0" /> :
                                     exec.status === 'failed' ? <XCircle className="size-4 text-destructive shrink-0" /> :
                                     <Loader2 className="size-4 animate-spin text-primary shrink-0" />}
                                    <div>
                                        <p className="text-[10px] font-black uppercase tracking-tight">
                                            {exec.result?.message || exec.error || exec.status}
                                        </p>
                                        <p className="text-[9px] text-muted-foreground font-medium opacity-50 mt-0.5">
                                            {exec.startedAt?.toDate
                                                ? format(exec.startedAt.toDate(), 'MMM d, HH:mm:ss')
                                                : 'Unknown time'}
                                        </p>
                                    </div>
                                </div>
                                {exec.duration && (
                                    <span className="text-[9px] font-black text-muted-foreground opacity-40 shrink-0">
                                        {(exec.duration / 1000).toFixed(2)}s
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export default function JobsPage() {
    const { toast } = useToast();
    const firestore = useFirestore();
    const [runningId, setRunningId] = useState<string | null>(null);
    const [jobMetas, setJobMetas] = useState<Record<string, JobMeta>>({});
    const [loadingMetas, setLoadingMetas] = useState(true);

    const loadMetas = useCallback(async () => {
        if (!firestore) return;
        setLoadingMetas(true);
        try {
            const results: Record<string, JobMeta> = {};
            await Promise.all(PREDEFINED_JOBS.map(async job => {
                const ref = doc(firestore, `system/settings/cron_jobs/${job.id}`);
                const snap = await getDoc(ref);
                if (snap.exists()) results[job.id] = snap.data() as JobMeta;
            }));
            setJobMetas(results);
        } catch (e) {
            console.error('Failed to load job metas:', e);
        } finally {
            setLoadingMetas(false);
        }
    }, [firestore]);

    useEffect(() => { loadMetas(); }, [loadMetas]);

    const handleRun = async (jobId: string) => {
        setRunningId(jobId);
        try {
            const res = await apiClient('/api/admin/jobs/run', {
                method: 'POST',
                body: JSON.stringify({ jobId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Job failed');
            toast({
                title: 'Job Completed',
                description: data.result?.message || `${jobId} ran successfully.`,
            });
            await loadMetas();
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Job Failed', description: e.message });
        } finally {
            setRunningId(null);
        }
    };

    return (
        <div className="w-full space-y-10 animate-in fade-in duration-1000 p-6 md:p-10">
            <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div>
                    <h2 className="text-4xl font-black tracking-tighter uppercase text-foreground leading-none">System Jobs</h2>
                    <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-3 opacity-60">Background task scheduler and execution monitor</p>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <Activity className="size-3.5 mr-2 animate-pulse" />
                        {PREDEFINED_JOBS.length} Jobs Registered
                    </Badge>
                    <Button onClick={loadMetas} variant="outline" className="h-12 px-5 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2">
                        <RefreshCw className="size-4" />
                        Refresh
                    </Button>
                </div>
            </header>

            {loadingMetas ? (
                <div className="flex items-center justify-center h-64">
                    <Loader2 className="size-8 animate-spin text-primary" />
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {PREDEFINED_JOBS.map(job => (
                        <JobCard
                            key={job.id}
                            job={job}
                            meta={jobMetas[job.id] || null}
                            onRun={handleRun}
                            runningId={runningId}
                        />
                    ))}
                </div>
            )}

            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <Calendar size={32} />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Automated Task Engine</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-10 leading-relaxed uppercase tracking-widest opacity-60">
                        All jobs execute server-side via secure API routes. Execution logs are stored in Firestore for full auditability. Use "Run Now" for manual triggers.
                    </p>
                </div>
            </div>
        </div>
    );
}
