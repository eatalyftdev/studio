'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import {
    Mail,
    CheckCircle2,
    XCircle,
    Activity,
    ShieldCheck,
    ChevronRight,
    ArrowUpDown,
    Trash2,
    Filter,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { apiClient } from '@/lib/api-client';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

type EmailLog = {
    id: string;
    recipient: string;
    subject: string;
    template: string;
    status: 'SENT' | 'FAILED';
    error?: string;
    timestamp: any;
    messageId?: string;
};

export default function EmailLogsPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const { user } = useUser();
    const [clearing, setClearing] = useState(false);

    const logsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'email_logs'), orderBy('timestamp', 'desc'), limit(200));
    }, [firestore]);

    const { data: logs, isLoading } = useCollection<EmailLog>(logsQuery);

    const handleClearLogs = async () => {
        if (!user) return;
        setClearing(true);
        try {
            const token = await user.getIdToken();
            const res = await apiClient('/api/admin/clear-email-logs', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to clear logs');
            toast({
                title: 'Email Logs Cleared',
                description: `${data.deleted} log entries have been removed.`,
            });
        } catch (err: any) {
            toast({ title: 'Error', description: err.message, variant: 'destructive' });
        } finally {
            setClearing(false);
        }
    };

    const columns: ColumnDef<EmailLog>[] = [
        {
            accessorKey: 'recipient',
            header: ({ column }) => (
                <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} className="text-[10px] font-black uppercase">
                    Recipient <ArrowUpDown className="ml-2 size-3" />
                </Button>
            ),
            cell: ({ row }) => (
                <div className="flex flex-col min-w-[150px]">
                    <span className="font-bold text-sm text-foreground truncate">{row.original.recipient}</span>
                    <span className="text-[10px] text-muted-foreground uppercase font-black tracking-widest opacity-60">Identity Node</span>
                </div>
            ),
        },
        {
            accessorKey: 'subject',
            header: 'Subject',
            cell: ({ row }) => (
                <div className="flex flex-col max-w-[250px]">
                    <span className="font-medium text-xs truncate">{row.original.subject}</span>
                    <Badge variant="secondary" className="w-fit text-[8px] h-4 font-black uppercase mt-1 opacity-60">{row.original.template}</Badge>
                </div>
            ),
        },
        {
            accessorKey: 'timestamp',
            header: 'Dispatch Time',
            cell: ({ row }) => {
                const date = row.original.timestamp?.toDate?.() || new Date();
                return (
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase whitespace-nowrap">{format(date, 'MMM d, p')}</span>
                        <span className="text-[8px] font-mono opacity-40 uppercase truncate max-w-[100px]">{row.original.messageId?.substring(0, 12)}</span>
                    </div>
                );
            },
        },
        {
            accessorKey: 'status',
            header: 'Status',
            cell: ({ row }) => {
                const isSent = row.original.status === 'SENT';
                return (
                    <div className="flex flex-col items-start gap-1">
                        <Badge
                            variant="outline"
                            className={cn(
                                'h-5 text-[9px] font-black uppercase tracking-widest px-2 gap-1.5',
                                isSent
                                    ? 'bg-green-500/10 text-green-500 border-green-500/20'
                                    : 'bg-destructive/10 text-destructive border-destructive/20'
                            )}
                        >
                            {isSent ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                            {row.original.status}
                        </Badge>
                        {!isSent && row.original.error && (
                            <p className="text-[8px] font-bold text-destructive truncate max-w-[150px] uppercase">{row.original.error}</p>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'actions',
            cell: () => (
                <div className="flex justify-end">
                    <Button variant="ghost" size="icon" className="rounded-xl h-9 w-9 hover:bg-secondary">
                        <ChevronRight size={16} />
                    </Button>
                </div>
            ),
        },
    ];

    const filteredLogs = logs?.filter((l) => l.id !== '_init') || [];
    const sentCount = filteredLogs.filter((l) => l.status === 'SENT').length;
    const failedCount = filteredLogs.filter((l) => l.status === 'FAILED').length;

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <Mail size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Email Registry</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Transactional Comms Audit Log</p>
                    </div>
                </div>
                <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2" /> Mailgun Synchronized
                </Badge>
            </div>

            {/* Quick stats */}
            <div className="grid grid-cols-3 gap-4">
                <div className="rounded-2xl bg-card border border-border/50 p-5 text-center shadow-sm">
                    <p className="text-2xl font-black text-foreground">{filteredLogs.length}</p>
                    <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-1 opacity-60">Total Logged</p>
                </div>
                <div className="rounded-2xl bg-green-500/5 border border-green-500/20 p-5 text-center shadow-sm">
                    <p className="text-2xl font-black text-green-500">{sentCount}</p>
                    <p className="text-[9px] font-black uppercase tracking-widest text-green-500/70 mt-1">Delivered</p>
                </div>
                <div className="rounded-2xl bg-destructive/5 border border-destructive/20 p-5 text-center shadow-sm">
                    <p className="text-2xl font-black text-destructive">{failedCount}</p>
                    <p className="text-[9px] font-black uppercase tracking-widest text-destructive/70 mt-1">Failed</p>
                </div>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8 flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Dispatch Ledger</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Last 200 transactional email events</CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-9 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest text-destructive border-destructive/30 hover:bg-destructive/10 shadow-sm"
                                    disabled={clearing || filteredLogs.length === 0}
                                >
                                    <Trash2 className="size-3 mr-2" />
                                    {clearing ? 'Clearing...' : 'Clear Logs'}
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                <AlertDialogHeader>
                                    <AlertDialogTitle className="font-black uppercase tracking-tight">Clear All Email Logs?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-sm text-muted-foreground">
                                        This will permanently delete all {filteredLogs.length} email log entries from the database. This action cannot be undone.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel className="rounded-xl font-black uppercase text-[10px]">Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                        onClick={handleClearLogs}
                                        className="rounded-xl font-black uppercase text-[10px] bg-destructive hover:bg-destructive/90"
                                    >
                                        Yes, Clear All
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                        <Button variant="outline" size="sm" className="h-9 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest shadow-sm">
                            <Filter className="size-3 mr-2" /> Filter
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="p-20 flex justify-center"><LoadingSpinner /></div>
                    ) : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredLogs} filterColumn="recipient" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="p-10 rounded-[3.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
                    <Activity className="size-8 animate-pulse" />
                </div>
                <div className="space-y-2">
                    <h4 className="text-lg font-black uppercase tracking-tighter">Mailgun Grid Monitor</h4>
                    <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                        End-to-end synchronized with the Mailgun API. All transactional nodes are secured and logged for platform integrity.
                    </p>
                </div>
            </div>
        </div>
    );
}
