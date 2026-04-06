'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, serverTimestamp } from 'firebase/firestore';
import { setDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Sparkles,
  Plus,
  Trash,
  Zap,
  ShieldCheck,
  RefreshCw,
  Clock,
  Users,
  Activity,
  CheckCircle2,
} from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format, formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';
import { apiClient } from '@/lib/api-client';

type SystemUpdate = {
  id: string;
  version: string;
  title: string;
  description: string;
  type: 'feature' | 'fix' | 'improvement' | 'security';
  createdAt: any;
};

type AdminLog = {
  id: string;
  action: string;
  version: number;
  triggeredBy: string;
  note?: string;
  timestamp: any;
};

function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('text-xs font-bold uppercase tracking-widest text-muted-foreground', className)}>
      {children}
    </p>
  );
}

export default function AdminSystemUpdates() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheNote, setCacheNote] = useState('');

  // ── System Updates (changelog) ──────────────────────────────────────────
  const updatesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'system_updates'), orderBy('createdAt', 'desc'));
  }, [firestore]);
  const { data: updates, isLoading: updatesLoading } = useCollection<SystemUpdate>(updatesQuery);

  // ── Admin Cache-Clear Logs ───────────────────────────────────────────────
  const logsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'admin_logs'),
      orderBy('timestamp', 'desc'),
      limit(50)
    );
  }, [firestore]);
  const { data: adminLogs, isLoading: logsLoading } = useCollection<AdminLog>(logsQuery);

  // ── Handlers ─────────────────────────────────────────────────────────────
  const handleClearCache = async () => {
    setIsClearingCache(true);
    try {
      const res = await apiClient('/api/admin/clear-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ triggeredBy: 'admin', note: cacheNote }),
      });
      const data = await res.json();
      if (data.success) {
        toast({
          title: '✅ Cache Cleared',
          description: `All clients will refresh to v${data.version}. Logs saved.`,
        });
        setCacheNote('');
      } else {
        throw new Error(data.message);
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to clear cache.', variant: 'destructive' });
    } finally {
      setIsClearingCache(false);
    }
  };

  const handleSaveUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!firestore) return;
    const formData = new FormData(e.currentTarget);
    const data = {
      version: formData.get('version') as string,
      title: formData.get('title') as string,
      description: formData.get('description') as string,
      type: formData.get('type') as string,
      createdAt: serverTimestamp(),
    };
    const updateCol = collection(firestore, 'system_updates');
    addDocumentNonBlocking(updateCol, data).then((docRef) => {
      if (docRef) setDocumentNonBlocking(docRef, { id: docRef.id }, { merge: true });
    });
    toast({ title: 'Update Published', description: 'Technical log has been synchronized.' });
    setIsAddOpen(false);
  };

  const handleDelete = (id: string) => {
    if (!firestore) return;
    const updateRef = doc(firestore, 'system_updates', id);
    deleteDocumentNonBlocking(updateRef);
    toast({ title: 'Log Removed' });
  };

  // ── Table columns — changelog ────────────────────────────────────────────
  const updateColumns: ColumnDef<SystemUpdate>[] = [
    {
      accessorKey: 'version',
      header: 'v-Core',
      cell: ({ row }) => (
        <span className="font-mono font-black text-xs">v.{row.original.version}</span>
      ),
    },
    {
      accessorKey: 'type',
      header: 'Category',
      cell: ({ row }) => {
        const type = row.original.type;
        const colors: Record<string, string> = {
          feature: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
          fix: 'bg-green-500/10 text-green-500 border-green-500/20',
          improvement: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
          security: 'bg-destructive/10 text-destructive border-destructive/20',
        };
        return (
          <Badge
            variant="outline"
            className={cn('uppercase text-[9px] font-black h-5 px-2', colors[type])}
          >
            {type}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'title',
      header: 'Headline',
      cell: ({ row }) => <span className="font-bold text-sm">{row.original.title}</span>,
    },
    {
      accessorKey: 'createdAt',
      header: 'Release Time',
      cell: ({ row }) => {
        const date = row.original.createdAt?.toDate?.() || new Date();
        return (
          <span className="text-[10px] font-black text-muted-foreground uppercase">
            {format(date, 'MMM d, p')}
          </span>
        );
      },
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive"
            onClick={() => handleDelete(row.original.id)}
          >
            <Trash size={14} />
          </Button>
        </div>
      ),
    },
  ];

  // ── Table columns — cache clear logs ────────────────────────────────────
  const logColumns: ColumnDef<AdminLog>[] = [
    {
      accessorKey: 'action',
      header: 'Action',
      cell: ({ row }) => (
        <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-[9px] font-black uppercase px-2 h-5">
          {row.original.action}
        </Badge>
      ),
    },
    {
      accessorKey: 'version',
      header: 'Version',
      cell: ({ row }) => (
        <span className="font-mono font-black text-xs">v{row.original.version}</span>
      ),
    },
    {
      accessorKey: 'triggeredBy',
      header: 'Operator',
      cell: ({ row }) => (
        <span className="text-xs font-bold capitalize">{row.original.triggeredBy}</span>
      ),
    },
    {
      accessorKey: 'note',
      header: 'Note',
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground">{row.original.note || '—'}</span>
      ),
    },
    {
      accessorKey: 'timestamp',
      header: 'Time',
      cell: ({ row }) => {
        const date = row.original.timestamp?.toDate?.() || new Date();
        return (
          <span className="text-[10px] font-black text-muted-foreground uppercase">
            {formatDistanceToNow(date, { addSuffix: true })}
          </span>
        );
      },
    },
  ];

  if (updatesLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-8 animate-in fade-in duration-700">

      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">
            System Control
          </h2>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">
            Cache management, update deployment, and ecosystem changelog
          </p>
        </div>
        <Button
          onClick={() => setIsAddOpen(true)}
          className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20"
        >
          <Plus className="mr-2" size={16} /> Log System Update
        </Button>
      </div>

      {/* ── Cache Clear Command Center ───────────────────────────────────── */}
      <Card className="border border-primary/20 bg-gradient-to-br from-primary/5 to-background shadow-lg overflow-hidden">
        <CardHeader className="pb-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/30">
              <Zap size={20} className="text-white" />
            </div>
            <div>
              <CardTitle className="font-black uppercase tracking-tight text-lg">
                Cache & Deployment Control
              </CardTitle>
              <CardDescription className="text-xs font-bold uppercase tracking-widest mt-0.5">
                Push updates to all connected users instantly via WebSocket broadcast
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-4">
            {[
              { icon: Users, label: 'Live Users', value: 'Real-time' },
              { icon: Activity, label: 'Broadcast', value: 'WebSocket' },
              { icon: ShieldCheck, label: 'Audit', value: 'Firestore' },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="bg-secondary/60 rounded-xl p-4 flex items-center gap-3">
                <Icon size={18} className="text-primary shrink-0" />
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    {label}
                  </p>
                  <p className="text-sm font-black text-foreground">{value}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Note field + button */}
          <div className="flex gap-3 items-end">
            <div className="flex-1 space-y-2">
              <Label className="ml-1">Release Note (optional)</Label>
              <Input
                value={cacheNote}
                onChange={(e) => setCacheNote(e.target.value)}
                placeholder="e.g. New payment gateway deployed"
                className="h-12 bg-secondary/50 border-none rounded-xl font-medium"
              />
            </div>
            <Button
              onClick={handleClearCache}
              disabled={isClearingCache}
              className="h-12 px-8 font-black uppercase tracking-widest text-xs bg-primary shadow-lg shadow-primary/30 shrink-0"
            >
              {isClearingCache ? (
                <RefreshCw size={16} className="mr-2 animate-spin" />
              ) : (
                <Zap size={16} className="mr-2" />
              )}
              {isClearingCache ? 'Broadcasting…' : 'Clear Cache & Push Update'}
            </Button>
          </div>

          {/* How it works */}
          <div className="rounded-xl bg-secondary/40 p-4 space-y-2">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              What happens when you press the button
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs font-bold text-foreground/80">
              {[
                '1. App version incremented in Firestore',
                '2. Audit log saved to admin_logs',
                '3. WebSocket broadcasts system_update to all clients',
                '4. Each client clears cache and reloads',
              ].map((step) => (
                <div key={step} className="flex items-start gap-2">
                  <CheckCircle2 size={13} className="text-primary shrink-0 mt-0.5" />
                  <span>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Cache Clear Logs ─────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Clock size={16} className="text-primary" />
          <h3 className="text-sm font-black uppercase tracking-widest text-foreground">
            Deployment Audit Log
          </h3>
        </div>
        <Card className="border-none shadow-sm overflow-hidden bg-card">
          <CardContent className="pt-6">
            {logsLoading ? (
              <LoadingSpinner />
            ) : (
              <DataTable
                columns={logColumns}
                data={(adminLogs || []).filter((l) => l.action === 'CACHE_CLEAR')}
                filterColumn="action"
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── System Changelog ─────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-primary" />
          <h3 className="text-sm font-black uppercase tracking-widest text-foreground">
            Ecosystem Changelog
          </h3>
        </div>
        <Card className="border-none shadow-sm overflow-hidden bg-card">
          <CardContent className="pt-6">
            <DataTable
              columns={updateColumns}
              data={updates?.filter((u) => u.id !== '_init') || []}
              filterColumn="title"
            />
          </CardContent>
        </Card>
      </div>

      {/* ── Add Update Dialog ────────────────────────────────────────────── */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary">
              Log Update Vector
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveUpdate} className="space-y-5 pt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="ml-1">Build Version</Label>
                <Input
                  name="version"
                  placeholder="e.g. 2.0.4"
                  required
                  className="h-12 bg-secondary/50 border-none rounded-xl font-mono font-bold"
                />
              </div>
              <div className="space-y-2">
                <Label className="ml-1">Update Type</Label>
                <Select name="type" defaultValue="improvement">
                  <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="feature">Feature</SelectItem>
                    <SelectItem value="fix">Bug Fix</SelectItem>
                    <SelectItem value="improvement">Improvement</SelectItem>
                    <SelectItem value="security">Security</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="ml-1">Vector Headline</Label>
              <Input
                name="title"
                required
                className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
              />
            </div>
            <div className="space-y-2">
              <Label className="ml-1">Technical Insight</Label>
              <Textarea
                name="description"
                rows={5}
                required
                className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed"
                placeholder="Detail the technical shifts..."
              />
            </div>
            <DialogFooter className="pt-2">
              <Button
                type="submit"
                className="w-full h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20"
              >
                Deploy Log Entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
