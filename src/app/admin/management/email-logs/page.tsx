'use client';

/**
 * @fileOverview High-Fidelity Email Registry Terminal.
 * Provides administrative oversight for the Mailgun-powered communication node.
 * Synchronized with the EataSync ledger protocol.
 */

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { 
    Mail, 
    CheckCircle2, 
    XCircle, 
    Clock, 
    Activity, 
    ShieldCheck, 
    User, 
    ChevronRight,
    ArrowUpDown,
    Filter
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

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

    const logsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'email_logs'), orderBy('timestamp', 'desc'), limit(100));
    }, [firestore]);

    const { data: logs, isLoading } = useCollection<EmailLog>(logsQuery);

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
            )
        },
        {
            accessorKey: 'subject',
            header: 'Manifest Subject',
            cell: ({ row }) => (
                <div className="flex flex-col max-w-[250px]">
                    <span className="font-medium text-xs truncate">{row.original.subject}</span>
                    <Badge variant="secondary" className="w-fit text-[8px] h-4 font-black uppercase mt-1 opacity-60">{row.original.template}</Badge>
                </div>
            )
        },
        {
            accessorKey: 'timestamp',
            header: 'Dispatch Time',
            cell: ({ row }) => {
                const date = row.original.timestamp?.toDate?.() || new Date();
                return (
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black uppercase whitespace-nowrap">{format(date, 'MMM d, p')}</span>
                        <span className="text-[8px] font-mono opacity-40 uppercase truncate max-w-[100px]">{row.original.messageId?.substring(0,12)}</span>
                    </div>
                )
            }
        },
        {
            accessorKey: 'status',
            header: 'Outcome',
            cell: ({ row }) => {
                const isSent = row.original.status === 'SENT';
                return (
                    <div className="flex flex-col items-start gap-1">
                        <Badge variant="outline" className={cn(
                            "h-5 text-[9px] font-black uppercase tracking-widest px-2 gap-1.5",
                            isSent ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-destructive/10 text-destructive border-destructive/20"
                        )}>
                            {isSent ? <CheckCircle2 size={10}/> : <XCircle size={10}/>}
                            {row.original.status}
                        </Badge>
                        {!isSent && row.original.error && (
                            <p className="text-[8px] font-bold text-destructive truncate max-w-[150px] uppercase">{row.original.error}</p>
                        )}
                    </div>
                )
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <Button variant="ghost" size="icon" className="rounded-xl h-9 w-9 hover:bg-secondary">
                        <ChevronRight size={16} />
                    </Button>
                </div>
            )
        }
    ];

    const filteredLogs = logs?.filter(l => l.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                        <Mail size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Email Registry</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Transactional Comms Manifest Audit</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2" /> Admin SDK Synchronized
                    </Badge>
                </div>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8 flex flex-row items-center justify-between">
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Dispatch Ledger</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Audit of global transactional alerts</CardDescription>
                    </div>
                    <Button variant="outline" size="sm" className="h-9 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest shadow-sm">
                        <Filter className="size-3 mr-2" /> Filter Logs
                    </Button>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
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
