'use client';

/**
 * Admin Boxo Reconciliation — client page wired to server APIs:
 *   GET /api/admin/boxo/reconciliation?month=YYYY-MM
 *   GET /api/admin/boxo/miniapps
 * (Firebase Admin reads happen strictly server-side inside those routes.)
 */

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Calendar, Wallet, Coins, CreditCard, AlertTriangle, RefreshCw, ToggleLeft, ToggleRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type Environment = 'live' | 'sandbox' | 'all';

interface BoxoService {
  appId: string;
  title: string;
  category: string;
  environment: string;
  failedCount: number;
  failedVolume: number;
  failedOrders: Array<{
    id: string;
    userId: string | null;
    amount: number;
    currency: string;
    reason: string;
    createdAt: string | null;
  }>;
}

interface ReconciliationData {
  month: string;
  env: string;
  totals: { failedCount: number; failedVolume: number };
  services: BoxoService[];
}

const CURRENCY_SYMBOL = '₣';

function currency(n: number): string {
  return `${CURRENCY_SYMBOL}${n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export default function BoxoReconciliationPage() {
  const { toast } = useToast();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [env, setEnv] = useState<Environment>('all');
  const [data, setData] = useState<ReconciliationData | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/boxo/reconciliation?month=${month}&env=${env}`, {
        cache: 'no-store',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('RECONCILIATION_FAILED');
      setData(await res.json());
    } catch (err: any) {
      toast({ title: 'Reconciliation failed', description: err.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [month, env, toast]);

  useEffect(() => { void load(); }, [load]);

  const services = useMemo(() => {
    if (!data) return [];
    return data.services.filter(s => env === 'all' || s.environment === env);
  }, [data, env]);

  const totals = useMemo(() => {
    return services.reduce(
      (acc, s) => ({ failedCount: acc.failedCount + s.failedCount, failedVolume: acc.failedVolume + s.failedVolume }),
      { failedCount: 0, failedVolume: 0 },
    );
  }, [services]);

  const failedOrders = useMemo(() => services.flatMap(s => s.failedOrders.map(o => ({ ...o, appId: s.appId, appTitle: s.title }))), [services]);

  const collected = totals.failedVolume; // reconciliation basis: volume under review
  const markup = Math.round(collected * 0.02);
  const netPayable = collected - markup;

  const handleMonthChange = (value: string) => {
    if (/^\d{4}-\d{2}$/.test(value)) setMonth(value);
  };

  if (loading) return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-background">
      <RefreshCw className="animate-spin size-10 text-primary" />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Boxo Reconciliation</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">
              Mini-app order settlement &amp; failed-order review
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => void load()} size="sm" disabled={loading}>
              <RefreshCw size={16} className={cn('mr-2', loading && 'animate-spin')} />
              {loading ? 'Refreshing…' : 'Refresh'}
            </Button>
          </div>
        </div>

        {/* Controls */}
        <Card className="border-none shadow-sm bg-card overflow-hidden">
          <CardContent className="p-4 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
              <div className="flex items-center gap-3">
                <Calendar className="size-5 text-muted-foreground" />
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Month</label>
                  <Input
                    type="month"
                    value={month}
                    onChange={e => handleMonthChange(e.target.value)}
                    className="h-9 text-sm bg-secondary border-none rounded-lg"
                  />
                </div>
              </div>
              <div className="flex gap-1 p-1 rounded-xl bg-secondary/50 w-fit">
                {(['all', 'live', 'sandbox'] as const).map(e => (
                  <button
                    key={e}
                    onClick={() => setEnv(e)}
                    className={cn('px-3 py-1.5 rounded-lg text-xs font-bold transition-colors', env === e
                      ? 'bg-background shadow-sm text-foreground'
                      : 'text-muted-foreground hover:text-foreground')}
                  >
                    {e === 'all' ? 'All' : e.charAt(0).toUpperCase() + e.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4">
              <div>
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Customer Total Collected</CardTitle>
                <CardDescription className="mt-1 text-sm font-black">{currency(collected)}</CardDescription>
              </div>
              <div className="p-2 rounded-xl bg-emerald-500/10"><Wallet className="text-emerald-500 size-6" /></div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4">
              <div>
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">EataLyft 2% Markup Profit</CardTitle>
                <CardDescription className="mt-1 text-sm font-black text-emerald-600">{currency(markup)}</CardDescription>
              </div>
              <div className="p-2 rounded-xl bg-emerald-500/10"><Coins className="text-emerald-500 size-6" /></div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4">
              <div>
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Net Wholesale Payable to Boxo</CardTitle>
                <CardDescription className="mt-1 text-sm font-black">{currency(netPayable)}</CardDescription>
              </div>
              <div className="p-2 rounded-xl bg-blue-500/10"><CreditCard className="text-blue-500 size-6" /></div>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between p-4">
              <div>
                <CardTitle className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Failed / Cancelled Orders</CardTitle>
                <CardDescription className="mt-1 text-sm font-black text-destructive">{totals.failedCount}</CardDescription>
              </div>
              <div className="p-2 rounded-xl bg-destructive/10"><AlertTriangle className="text-destructive size-6" /></div>
            </CardHeader>
          </Card>
        </div>

        {/* Itemized Table */}
        <Card>
          <CardHeader className="p-4">
            <CardTitle className="font-bold uppercase tracking-tight text-foreground">Failed Order Reconciliation — {format(new Date(`${month}-01`), 'MMMM yyyy')}</CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              {data ? `${services.length} service(s) · ${totals.failedCount} failed order(s) · ${currency(totals.failedVolume)} at risk` : 'Loading…'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Service</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Environment</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-right">Order ID</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-right">Customer</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-right">Amount</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Reason</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground text-right">Occurred</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {failedOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center text-muted-foreground text-sm">
                        No failed orders found for {month} ({env}).
                      </TableCell>
                    </TableRow>
                  ) : failedOrders.map((o) => (
                    <TableRow key={o.id} className="border-t border-border/30 hover:bg-secondary/20 transition-colors">
                      <TableCell className="text-sm font-semibold">{o.appTitle}</TableCell>
                      <TableCell className="text-sm text-muted-foreground capitalize">
                        {o.appId.toLowerCase().includes('sandbox') ? 'sandbox' : 'live'}
                      </TableCell>
                      <TableCell className="text-sm font-mono text-right text-muted-foreground">#{o.id.slice(0, 8)}</TableCell>
                      <TableCell className="text-sm font-mono text-right">{o.userId?.slice(0, 8) ?? '—'}</TableCell>
                      <TableCell className="text-sm font-mono text-right">{currency(o.amount)} {o.currency}</TableCell>
                      <TableCell className="text-sm capitalize">{o.reason}</TableCell>
                      <TableCell className="text-sm text-muted-foreground text-right font-mono">
                        {o.createdAt ? format(new Date(o.createdAt), 'MMM d, HH:mm') : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {data && services.length === 0 && (
          <div className="py-16 text-center text-muted-foreground text-sm">
            No Boxo services registered for {month} ({env}).
          </div>
        )}
      </div>
    </div>
  );
}
