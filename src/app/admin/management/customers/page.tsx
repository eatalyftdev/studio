'use client';

/**
 * Admin — Customers management panel.
 * Reads from /customers (EL-CST-xxx) AND /users (legacy Firebase-uid keyed docs)
 * giving the admin a unified view of all customer accounts.
 */

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Users, ShieldCheck, Activity, ShoppingBag, Star, Phone, Mail, Ban, CheckCircle2, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { updateELStatusAction } from '@/lib/el-schema-actions';

type Customer = {
  id: string;
  custom_uid?:    string;
  auth_uid?:      string;
  full_name?:     string;
  displayName?:   string;
  firstName?:     string;
  lastName?:      string;
  email?:         string;
  phone?:         string;
  phoneNumber?:   string;
  photoURL?:      string;
  status?:        string;
  wallet_balance?:number;
  total_orders?:  number;
  total_rides?:   number;
  referred_by?:   string;
  created_at?:    any;
  createdAt?:     any;
  _source?:       'el' | 'legacy';
};

export default function CustomersPage() {
  const { toast } = useToast();
  const firestore = useFirestore();

  // EL-schema customers (/customers collection)
  const elQ = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'customers'), orderBy('created_at', 'desc'), limit(200)) : null,
    [firestore],
  );
  // Legacy customers (/users collection — all existing app users)
  const legacyQ = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'users'), limit(500)) : null,
    [firestore],
  );

  const { data: elCustomers,     isLoading: elLoading }     = useCollection<Customer>(elQ);
  const { data: legacyCustomers, isLoading: legacyLoading } = useCollection<Customer>(legacyQ);

  const getName = (c: Customer) =>
    c.full_name || c.displayName || [c.firstName, c.lastName].filter(Boolean).join(' ') || '—';

  const getPhone = (c: Customer) => c.phone || c.phoneNumber || '—';

  const allCustomers: Customer[] = React.useMemo(() => {
    const el = (elCustomers || []).filter(c => c.id !== '_init').map(c => ({ ...c, _source: 'el' as const }));
    // Avoid duplicates: skip legacy docs whose auth_uid matches an EL doc
    const elAuthUids = new Set(el.map(c => c.auth_uid).filter(Boolean));
    const legacy = (legacyCustomers || [])
      .filter(c => c.id !== '_init' && !elAuthUids.has(c.id))
      .map(c => ({ ...c, _source: 'legacy' as const }));
    return [...el, ...legacy];
  }, [elCustomers, legacyCustomers]);

  const columns: ColumnDef<Customer>[] = [
    {
      id: 'customer',
      header: 'Customer',
      cell: ({ row }) => {
        const c = row.original;
        const name = getName(c);
        return (
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              <AvatarImage src={c.photoURL} />
              <AvatarFallback className="bg-primary/10 text-primary text-xs font-black">
                {name.split(' ').map((p: string) => p[0] || '').join('').slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="font-black text-sm">{name}</p>
              <p className="text-xs text-muted-foreground font-mono">{c.custom_uid || c.id.slice(0, 12)}</p>
            </div>
          </div>
        );
      },
    },
    {
      id: 'contact',
      header: 'Contact',
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div>
            <p className="text-xs flex items-center gap-1"><Mail size={10} /> {c.email || '—'}</p>
            <p className="text-xs flex items-center gap-1"><Phone size={10} /> {getPhone(c)}</p>
          </div>
        );
      },
    },
    {
      id: 'activity',
      header: 'Orders / Rides',
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-sm font-bold"><ShoppingBag size={12} />{c.total_orders ?? 0}</span>
            <span className="flex items-center gap-1 text-sm font-bold"><Star size={12} />{c.total_rides ?? 0}</span>
          </div>
        );
      },
    },
    {
      id: 'wallet',
      header: 'Wallet',
      cell: ({ row }) => {
        const c = row.original;
        return c.wallet_balance != null
          ? <span className="text-sm font-bold">XAF {c.wallet_balance.toLocaleString()}</span>
          : <span className="text-muted-foreground text-xs">Legacy</span>;
      },
    },
    {
      id: 'source',
      header: 'Schema',
      cell: ({ row }) => {
        const src = row.original._source;
        return (
          <Badge variant="outline" className={cn('text-[9px] font-black uppercase',
            src === 'el' ? 'text-primary border-primary/40 bg-primary/5' : 'text-muted-foreground')}>
            {src === 'el' ? 'EL-CST' : 'Legacy'}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const s = row.original.status || 'active';
        return (
          <Badge variant="outline" className={cn('font-black uppercase text-[10px]',
            s === 'active' ? 'text-emerald-600 border-emerald-500/40 bg-emerald-500/10' : 'text-red-600 border-red-500/40 bg-red-500/10')}>
            {s}
          </Badge>
        );
      },
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const c = row.original;
        const id = c.custom_uid || c.id;
        const isEl = c._source === 'el';
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal size={16} /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {!isEl && (
                <DropdownMenuItem asChild>
                  <Link href={`/admin/management/users/${c.id}/edit`}><Eye size={14} className="mr-2" /> View Profile</Link>
                </DropdownMenuItem>
              )}
              {isEl && (
                <DropdownMenuItem onClick={async () => {
                  const next = c.status === 'active' ? 'suspended' : 'active';
                  const r = await updateELStatusAction('customers', id, next);
                  toast({ title: r.success ? `Customer ${next}` : 'Failed', variant: r.success ? 'default' : 'destructive' });
                }}>
                  {c.status === 'active' ? <><Ban size={14} className="mr-2" />Suspend</> : <><CheckCircle2 size={14} className="mr-2" />Activate</>}
                </DropdownMenuItem>
              )}
              {!isEl && (
                <DropdownMenuItem onClick={async () => {
                  const { adminUpdateDocument } = await import('@/app/admin/admin-actions');
                  const next = c.status === 'active' ? 'suspended' : 'active';
                  await adminUpdateDocument('users', c.id, { status: next });
                  toast({ title: `Customer ${next}` });
                }}>
                  {c.status === 'active' ? 'Suspend' : 'Activate'}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  if (elLoading || legacyLoading) return <LoadingSpinner />;

  const elOnly = allCustomers.filter(c => c._source === 'el');
  const legacyOnly = allCustomers.filter(c => c._source === 'legacy');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Customers</h1>
        <p className="text-sm text-muted-foreground">Unified view of EL-CST-xxx (new schema) and legacy /users accounts.</p>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total',    value: allCustomers.length,   icon: Users,       color: 'text-primary' },
          { label: 'EL-Schema',value: elOnly.length,          icon: ShieldCheck, color: 'text-blue-500' },
          { label: 'Legacy',   value: legacyOnly.length,      icon: Activity,    color: 'text-amber-500' },
          { label: 'Active',   value: allCustomers.filter(c => !c.status || c.status === 'active').length, icon: CheckCircle2, color: 'text-emerald-500' },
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
          <CardTitle>All Customers</CardTitle>
          <CardDescription>{allCustomers.length} total — {elOnly.length} EL-schema + {legacyOnly.length} legacy</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable columns={columns} data={allCustomers} />
        </CardContent>
      </Card>
    </div>
  );
}
