'use client';

/**
 * @fileOverview EataLyft Horizon — Server Error Log Terminal
 * Streams live error entries from Firestore `server_logs`.
 * Admins can review raw errors, mark them resolved, and filter by status.
 */

import React, { useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, where, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  Trash2,
  ChevronDown,
  ChevronUp,
  Globe,
  Monitor,
  XCircle,
  RotateCcw,
  Inbox,
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

type LogLevel = 'error' | 'warn' | 'info';
type LogStatus = 'open' | 'resolved' | 'investigating';

interface ServerLog {
  id: string;
  title: string;
  userMessage: string;
  rawError: string;
  page: string;
  level: LogLevel;
  status: LogStatus;
  userAgent?: string;
  timestamp?: any;
}

const LEVEL_CONFIG: Record<LogLevel, { label: string; badgeClass: string; icon: React.ElementType }> = {
  error: { label: 'Error',   badgeClass: 'bg-red-500/10 text-red-600 border-red-500/20',    icon: XCircle },
  warn:  { label: 'Warning', badgeClass: 'bg-amber-500/10 text-amber-600 border-amber-500/20', icon: AlertTriangle },
  info:  { label: 'Info',    badgeClass: 'bg-blue-500/10 text-blue-600 border-blue-500/20',  icon: Clock },
};

const STATUS_CONFIG: Record<LogStatus, { label: string; badgeClass: string }> = {
  open:          { label: 'Open',          badgeClass: 'bg-red-500/10 text-red-600 border-red-500/20' },
  investigating: { label: 'Investigating', badgeClass: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
  resolved:      { label: 'Resolved',      badgeClass: 'bg-green-500/10 text-green-600 border-green-500/20' },
};

function LogRow({ log, onUpdate, onDelete }: {
  log: ServerLog;
  onUpdate: (id: string, status: LogStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const lvl = LEVEL_CONFIG[log.level] ?? LEVEL_CONFIG.error;
  const sta = STATUS_CONFIG[log.status] ?? STATUS_CONFIG.open;
  const LvlIcon = lvl.icon;

  return (
    <div className={cn(
      'bg-card border border-border/50 rounded-2xl overflow-hidden transition-all duration-200',
      log.status === 'resolved' && 'opacity-60'
    )}>
      <div
        className="flex items-start gap-4 p-5 cursor-pointer select-none"
        onClick={() => setExpanded(e => !e)}
      >
        {/* Level icon */}
        <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5', lvl.badgeClass.split(' ').slice(0, 1).join(' ') + ' bg-opacity-10')}>
          <LvlIcon size={16} className={lvl.badgeClass.split(' ').find(c => c.startsWith('text-'))} />
        </div>

        {/* Body */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-sm font-black uppercase tracking-tight text-foreground">{log.title}</span>
            <Badge className={cn('text-[9px] font-black uppercase tracking-widest h-5 px-2 border', lvl.badgeClass)}>{lvl.label}</Badge>
            <Badge className={cn('text-[9px] font-black uppercase tracking-widest h-5 px-2 border', sta.badgeClass)}>{sta.label}</Badge>
          </div>
          <p className="text-xs text-muted-foreground font-medium">{log.userMessage}</p>
          <div className="flex items-center gap-4 mt-2">
            <span className="flex items-center gap-1 text-[10px] text-muted-foreground/60 font-bold">
              <Globe size={9} /> {log.page}
            </span>
            <span className="text-[10px] text-muted-foreground/60 font-bold">
              {log.timestamp ? formatDistanceToNow(log.timestamp.toDate?.() || new Date(), { addSuffix: true }) : '—'}
            </span>
          </div>
        </div>

        {/* Chevron */}
        <div className="text-muted-foreground/40 shrink-0 mt-1">
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="border-t border-border/50 px-5 py-4 space-y-4 bg-secondary/20">
          {/* Raw error */}
          <div className="space-y-1">
            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">Raw Error</p>
            <pre className="text-[11px] font-mono text-foreground/80 bg-background/60 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap border border-border/50 leading-relaxed">
              {log.rawError || '—'}
            </pre>
          </div>

          {/* Timestamp */}
          {log.timestamp && (
            <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-bold">
              <Clock size={10} />
              {format(log.timestamp.toDate?.() || new Date(), 'PPpp')}
            </div>
          )}

          {/* User agent */}
          {log.userAgent && (
            <div className="flex items-start gap-2 text-[10px] text-muted-foreground font-medium">
              <Monitor size={10} className="mt-0.5 shrink-0" />
              <span className="break-all">{log.userAgent}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-2 flex-wrap">
            {log.status !== 'resolved' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onUpdate(log.id, 'resolved')}
                className="h-8 rounded-xl text-[10px] font-black uppercase tracking-widest gap-1.5 text-green-600 border-green-500/30 hover:bg-green-500/10"
              >
                <CheckCircle2 size={12} /> Mark Resolved
              </Button>
            )}
            {log.status !== 'investigating' && log.status !== 'resolved' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onUpdate(log.id, 'investigating')}
                className="h-8 rounded-xl text-[10px] font-black uppercase tracking-widest gap-1.5 text-amber-600 border-amber-500/30 hover:bg-amber-500/10"
              >
                <RotateCcw size={12} /> Mark Investigating
              </Button>
            )}
            {log.status === 'resolved' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onUpdate(log.id, 'open')}
                className="h-8 rounded-xl text-[10px] font-black uppercase tracking-widest gap-1.5 text-primary border-primary/30 hover:bg-primary/5"
              >
                <RotateCcw size={12} /> Reopen
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onDelete(log.id)}
              className="h-8 rounded-xl text-[10px] font-black uppercase tracking-widest gap-1.5 text-destructive hover:bg-destructive/10 ml-auto"
            >
              <Trash2 size={12} /> Delete
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ServerLogsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LogStatus | 'all'>('all');

  const logsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    const base = collection(firestore, 'server_logs');
    if (statusFilter !== 'all') {
      return query(base, where('status', '==', statusFilter), orderBy('timestamp', 'desc'), limit(200));
    }
    return query(base, orderBy('timestamp', 'desc'), limit(200));
  }, [firestore, statusFilter]);

  const { data: rawLogs } = useCollection<ServerLog>(logsRef);
  const logs = (rawLogs ?? []).filter(l => l.id !== '_init');

  const filtered = logs.filter(l => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      l.title?.toLowerCase().includes(q) ||
      l.rawError?.toLowerCase().includes(q) ||
      l.userMessage?.toLowerCase().includes(q) ||
      l.page?.toLowerCase().includes(q)
    );
  });

  const counts = {
    all: logs.length,
    open: logs.filter(l => l.status === 'open').length,
    investigating: logs.filter(l => l.status === 'investigating').length,
    resolved: logs.filter(l => l.status === 'resolved').length,
  };

  const handleUpdate = async (id: string, status: LogStatus) => {
    if (!firestore) return;
    try {
      await updateDoc(doc(firestore, 'server_logs', id), { status });
      toast({ variant: 'success' as any, title: 'Status Updated', description: `Log marked as ${status}.` });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: e.message });
    }
  };

  const handleDelete = async (id: string) => {
    if (!firestore) return;
    try {
      await deleteDoc(doc(firestore, 'server_logs', id));
      toast({ variant: 'success' as any, title: 'Entry Purged', description: 'Log entry removed from the server.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: e.message });
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-black uppercase tracking-tighter text-foreground">Server Logs</h1>
          <p className="text-sm text-muted-foreground mt-1 font-medium">Real-time error tracking from across the platform.</p>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          <div className="size-2 rounded-full bg-green-500 animate-pulse" />
          Live
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Logs', value: counts.all, color: 'text-foreground', bg: 'bg-secondary/50' },
          { label: 'Open',       value: counts.open, color: 'text-red-600',    bg: 'bg-red-500/10' },
          { label: 'Investigating', value: counts.investigating, color: 'text-amber-600', bg: 'bg-amber-500/10' },
          { label: 'Resolved',   value: counts.resolved, color: 'text-green-600', bg: 'bg-green-500/10' },
        ].map(s => (
          <div key={s.label} className={cn('rounded-2xl p-5 border border-border/50', s.bg)}>
            <p className={cn('text-3xl font-black tracking-tighter leading-none', s.color)}>{s.value}</p>
            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground mt-2">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by title, error, or page..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 h-11 rounded-xl bg-card border-border/50 text-sm font-medium"
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'open', 'investigating', 'resolved'] as const).map(s => (
            <Button
              key={s}
              variant={statusFilter === s ? 'default' : 'outline'}
              size="sm"
              onClick={() => setStatusFilter(s)}
              className={cn(
                'h-11 rounded-xl text-[10px] font-black uppercase tracking-widest px-4',
                statusFilter === s ? 'bg-primary text-white shadow-lg shadow-primary/20' : 'border-border/50'
              )}
            >
              {s}
            </Button>
          ))}
        </div>
      </div>

      {/* Log list */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="py-24 flex flex-col items-center gap-4 opacity-30">
            <Inbox size={48} />
            <p className="text-xs font-black uppercase tracking-widest">No error logs found</p>
          </div>
        ) : (
          filtered.map(log => (
            <LogRow
              key={log.id}
              log={log}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
            />
          ))
        )}
      </div>
    </div>
  );
}
