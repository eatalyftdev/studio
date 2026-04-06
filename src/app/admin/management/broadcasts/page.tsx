'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import { Megaphone, Plus, Bell, Target, Link as LinkIcon, CheckCircle2, XCircle, Wifi } from 'lucide-react';
import { DataTable } from '../users/data-table';
import { ColumnDef } from '@tanstack/react-table';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

type Broadcast = {
  id: string;
  title: string;
  body: string;
  targetAudience: string;
  tokensFound?: number;
  fcmSuccess?: number;
  fcmFailure?: number;
  wsEmitted?: boolean;
  createdAt: any;
};

const AUDIENCE_OPTIONS = [
  { value: 'all',      label: 'Everyone — All Roles' },
  { value: 'riders',   label: 'Riders (Standard Users)' },
  { value: 'drivers',  label: 'Lyft Pilots (Drivers)' },
  { value: 'agents',   label: 'Fleet Agents (Delivery)' },
  { value: 'vendors',  label: 'Vendors (Restaurants)' },
  { value: 'handymen', label: 'Handymen' },
  { value: 'nannies',  label: 'Nannies / Caregivers' },
  { value: 'agencies', label: 'Agency Managers' },
  { value: 'admins',   label: 'Admins Only' },
];

export default function AdminBroadcastCenter() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const broadcastQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'broadcast_notifications'), orderBy('createdAt', 'desc'));
  }, [firestore]);

  const { data: broadcasts, isLoading } = useCollection<Broadcast>(broadcastQuery);

  const handleSendBroadcast = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const payload = {
      title: formData.get('title') as string,
      body: formData.get('body') as string,
      targetAudience: formData.get('audience') as string,
      deepLink: (formData.get('deepLink') as string) || null,
    };

    if (!payload.title || !payload.body) return;
    setIsSending(true);

    try {
      const res = await apiClient('/api/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await res.json();

      if (res.ok) {
        toast({
          title: 'Broadcast Dispatched!',
          description: `FCM: ${result.fcmSuccess} delivered · ${result.tokensFound} tokens found · WebSocket: ${result.wsEmitted ? 'live ✓' : 'offline'}`,
        });
        setIsAddOpen(false);
      } else {
        toast({ title: 'Broadcast Failed', description: (result as { error?: string }).error, variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Network Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsSending(false);
    }
  };

  const columns: ColumnDef<Broadcast>[] = [
    {
      accessorKey: 'title',
      header: 'Headline',
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-bold text-sm">{row.original.title}</span>
          <span className="text-[10px] text-muted-foreground truncate max-w-[200px]">{row.original.body}</span>
        </div>
      ),
    },
    {
      accessorKey: 'targetAudience',
      header: 'Audience',
      cell: ({ row }) => (
        <Badge variant="outline" className="uppercase text-[9px] font-black h-5 px-2 bg-secondary/50">
          {row.original.targetAudience}
        </Badge>
      ),
    },
    {
      accessorKey: 'fcmSuccess',
      header: 'Delivery',
      cell: ({ row }) => {
        const { tokensFound, fcmSuccess, fcmFailure, wsEmitted } = row.original;
        if (tokensFound === undefined) return <span className="text-[10px] text-muted-foreground">—</span>;
        return (
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-green-500 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> {fcmSuccess ?? 0} FCM ok
            </span>
            {(fcmFailure ?? 0) > 0 && (
              <span className="text-[10px] font-bold text-red-400 flex items-center gap-1">
                <XCircle className="w-3 h-3" /> {fcmFailure} failed
              </span>
            )}
            <span className={cn('text-[10px] font-bold flex items-center gap-1', wsEmitted ? 'text-blue-400' : 'text-muted-foreground')}>
              <Wifi className="w-3 h-3" /> WS {wsEmitted ? 'live' : 'offline'}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: 'createdAt',
      header: 'Dispatch Time',
      cell: ({ row }) => {
        const date = row.original.createdAt?.toDate?.() || new Date();
        return (
          <span className="text-[10px] font-black text-muted-foreground uppercase">
            {format(date, 'MMM d, p')}
          </span>
        );
      },
    },
  ];

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tighter text-primary flex items-center gap-2">
            <Megaphone className="w-6 h-6" /> Broadcast Center
          </h1>
          <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold mt-1">
            FCM Push · WebSocket Live · All Roles
          </p>
        </div>
        <Button
          onClick={() => setIsAddOpen(true)}
          className="gap-2 font-bold uppercase tracking-widest text-xs h-10 px-5 rounded-full shadow-lg shadow-primary/20"
        >
          <Plus className="w-4 h-4" /> New Broadcast
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { icon: Bell,         label: 'Total Sent',    value: broadcasts?.filter(b => b.id !== '_init').length ?? 0 },
          { icon: Target,       label: 'Roles Covered', value: AUDIENCE_OPTIONS.length - 1 },
          { icon: CheckCircle2, label: 'FCM Delivered', value: broadcasts?.reduce((s, b) => s + (b.fcmSuccess ?? 0), 0) ?? 0 },
          { icon: Wifi,         label: 'WS Broadcasts', value: broadcasts?.filter(b => b.wsEmitted).length ?? 0 },
        ].map(({ icon: Icon, label, value }) => (
          <Card key={label} className="bg-secondary/30 border-border/50 rounded-2xl">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-xl font-black text-foreground leading-none">{value}</p>
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-0.5">{label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="rounded-2xl border-border/50 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="font-black uppercase tracking-tighter text-lg">Dispatch History</CardTitle>
          <CardDescription className="text-xs font-bold uppercase tracking-widest">
            All FCM + WebSocket broadcasts with delivery receipts
          </CardDescription>
        </CardHeader>
        <CardContent>
          {broadcasts && broadcasts.filter(b => b.id !== '_init').length > 0 ? (
            <DataTable columns={columns} data={broadcasts.filter(b => b.id !== '_init')} />
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Megaphone className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm font-bold text-muted-foreground">No broadcasts yet</p>
              <p className="text-xs text-muted-foreground/60 mt-1">
                Click &quot;New Broadcast&quot; to send your first push notification to all devices
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary flex items-center gap-2">
              <Megaphone className="w-5 h-5" /> Global Dispatch
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSendBroadcast} className="space-y-5 pt-2">
            <div className="space-y-2">
              <Label>Target Audience</Label>
              <Select name="audience" defaultValue="all">
                <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AUDIENCE_OPTIONS.map(o => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Alert Headline</Label>
              <Input
                name="title"
                required
                placeholder="Flash Sale: 50% Off Rides!"
                className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
              />
            </div>
            <div className="space-y-2">
              <Label>Message Content</Label>
              <Textarea
                name="body"
                rows={4}
                required
                className="bg-secondary/50 border-none rounded-xl font-medium resize-none leading-relaxed"
                placeholder="Keep it concise and high-impact..."
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1">
                <LinkIcon className="w-3 h-3" /> Deep Link (optional)
              </Label>
              <Input
                name="deepLink"
                placeholder="/promo or /wallet"
                className="h-12 bg-secondary/50 border-none rounded-xl font-mono text-xs"
              />
            </div>
            <p className="text-[10px] text-muted-foreground font-medium leading-relaxed bg-secondary/30 rounded-xl p-3">
              Sends FCM push to all registered devices + instant WebSocket delivery to online users. Delivery receipts are shown in history.
            </p>
            <DialogFooter>
              <Button
                type="submit"
                disabled={isSending}
                className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-lg shadow-primary/20"
              >
                {isSending ? 'Dispatching…' : 'Dispatch Ecosystem Alert'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1', className)}>
      {children}
    </p>
  );
}
