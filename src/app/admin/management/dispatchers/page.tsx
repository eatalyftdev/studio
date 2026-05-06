'use client';

/**
 * Admin — Dispatchers management panel.
 * Reads from /dispatchers collection (EL-DSP-xxx docs via Admin SDK writes;
 * also shows legacy firebase-uid keyed docs from the same collection).
 */

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Radio, Mail, Phone, ShieldCheck, Activity, Plus, Trash, Edit, Loader2, MapPin, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { createELDispatcherAction, updateELStatusAction } from '@/lib/el-schema-actions';

type Dispatcher = {
  id: string;
  custom_uid?: string;
  auth_uid?: string;
  full_name?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  phoneNumber?: string;
  assigned_zone?: string;
  shift?: string;
  status?: string;
  active_orders?: number;
  total_dispatched?: number;
  created_at?: any;
};

const schema = z.object({
  full_name:     z.string().min(2, 'Full name required'),
  email:         z.string().email('Invalid email'),
  phone:         z.string().min(9, 'Phone required'),
  assigned_zone: z.string().optional(),
  shift:         z.enum(['morning', 'afternoon', 'night']).default('morning'),
  password:      z.string().min(8, 'Password min 8 chars'),
});
type FormValues = z.infer<typeof schema>;

function AddDispatcherDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = React.useState(false);
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { shift: 'morning' } });

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      // Create Firebase Auth user via admin, then EL profile
      const { adminCreateUserAction } = await import('@/app/admin/admin-actions');
      const res = await adminCreateUserAction({
        email: values.email,
        password: values.password,
        displayName: values.full_name,
        role: 'dispatch',
      });
      if (!res?.success || !res?.uid) throw new Error(res?.error || 'Auth creation failed');

      const elRes = await createELDispatcherAction({
        auth_uid:       res.uid,
        full_name:      values.full_name,
        phone:          values.phone,
        email:          values.email,
        assigned_zone:  values.assigned_zone,
        shift:          values.shift,
      });
      if (!elRes.success) throw new Error(elRes.error);

      toast({ title: 'Dispatcher created', description: `ID: ${elRes.data?.custom_uid}` });
      onClose();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed', description: e?.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <FormField control={form.control} name="full_name" render={({ field }) => (
            <FormItem className="col-span-2"><FormLabel>Full Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem><FormLabel>Email</FormLabel><FormControl><Input type="email" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="phone" render={({ field }) => (
            <FormItem><FormLabel>Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="password" render={({ field }) => (
            <FormItem><FormLabel>Initial Password</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="assigned_zone" render={({ field }) => (
            <FormItem><FormLabel>Zone</FormLabel><FormControl><Input placeholder="e.g. Douala Centre" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="shift" render={({ field }) => (
            <FormItem className="col-span-2">
              <FormLabel>Shift</FormLabel>
              <FormControl>
                <select {...field} className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm">
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="night">Night</option>
                </select>
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>
        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
          Create Dispatcher
        </Button>
      </form>
    </Form>
  );
}

export default function DispatchersPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [showAdd, setShowAdd] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<Dispatcher | null>(null);

  const dispatchersQ = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'dispatchers')) : null,
    [firestore],
  );
  const { data: dispatchers, isLoading } = useCollection<Dispatcher>(dispatchersQ);

  const getName = (d: Dispatcher) =>
    d.full_name || [d.firstName, d.lastName].filter(Boolean).join(' ') || '—';

  const columns: ColumnDef<Dispatcher>[] = [
    {
      id: 'dispatcher',
      header: 'Dispatcher',
      cell: ({ row }) => {
        const d = row.original;
        const name = getName(d);
        return (
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              <AvatarFallback className="bg-primary/10 text-primary text-xs font-black">
                {name.split(' ').map((p: string) => p[0]).join('').slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-black text-sm">{name}</p>
              <p className="text-xs text-muted-foreground">{d.custom_uid || d.id}</p>
            </div>
          </div>
        );
      },
    },
    { accessorKey: 'email', header: 'Email', cell: ({ row }) => <span className="text-sm text-muted-foreground">{row.original.email || '—'}</span> },
    {
      id: 'zone',
      header: 'Zone / Shift',
      cell: ({ row }) => {
        const d = row.original;
        return (
          <div>
            <p className="text-sm font-bold flex items-center gap-1"><MapPin size={12} />{d.assigned_zone || '—'}</p>
            <p className="text-xs text-muted-foreground flex items-center gap-1"><Clock size={11} />{d.shift || '—'}</p>
          </div>
        );
      },
    },
    {
      id: 'stats',
      header: 'Active / Total',
      cell: ({ row }) => {
        const d = row.original;
        return <span className="text-sm font-bold">{d.active_orders ?? 0} / {d.total_dispatched ?? 0}</span>;
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const s = row.original.status || 'active';
        return (
          <Badge variant="outline" className={cn('font-black uppercase text-[10px]',
            s === 'active' ? 'text-emerald-600 border-emerald-500/40 bg-emerald-500/10' :
            s === 'suspended' ? 'text-red-600 border-red-500/40 bg-red-500/10' :
            'text-amber-600 border-amber-500/40 bg-amber-500/10')}>
            {s}
          </Badge>
        );
      },
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const d = row.original;
        const id = d.custom_uid || d.id;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal size={16} /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={async () => {
                await updateELStatusAction('dispatchers', id, d.status === 'active' ? 'suspended' : 'active');
                toast({ title: 'Status updated' });
              }}>
                {d.status === 'active' ? 'Suspend' : 'Activate'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(d)}>
                <Trash size={14} className="mr-2" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  if (isLoading) return <LoadingSpinner />;

  const list = (dispatchers || []).filter(d => d.id !== '_init');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Dispatchers</h1>
          <p className="text-sm text-muted-foreground">Manage dispatch operators. New profiles use EL-DSP-xxx IDs.</p>
        </div>
        <Button onClick={() => setShowAdd(true)} className="gap-2"><Plus size={16} /> Add Dispatcher</Button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total', value: list.length, icon: Radio, color: 'text-primary' },
          { label: 'Active', value: list.filter(d => d.status === 'active').length, icon: Activity, color: 'text-emerald-500' },
          { label: 'Suspended', value: list.filter(d => d.status === 'suspended').length, icon: ShieldCheck, color: 'text-destructive' },
        ].map(s => (
          <Card key={s.label}>
            <CardContent className="pt-4 flex items-center gap-3">
              <s.icon className={cn('size-8', s.color)} />
              <div>
                <p className="text-2xl font-black">{s.value}</p>
                <p className="text-xs text-muted-foreground uppercase tracking-widest">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Dispatchers</CardTitle>
          <CardDescription>{list.length} dispatcher{list.length !== 1 ? 's' : ''} — EL-DSP-xxx + legacy IDs</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={list} />
        </CardContent>
      </Card>

      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Dispatcher</DialogTitle>
            <DialogDescription>Creates a Firebase Auth account and an EL-DSP-xxx Firestore profile.</DialogDescription>
          </DialogHeader>
          <AddDispatcherDialog onClose={() => setShowAdd(false)} />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={v => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete dispatcher?</AlertDialogTitle>
            <AlertDialogDescription>This will remove the dispatcher profile. Firebase Auth account must be deleted separately from the Firebase console.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white" onClick={async () => {
              if (!deleteTarget) return;
              toast({ title: 'Use Firebase console to delete Auth users' });
              setDeleteTarget(null);
            }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
