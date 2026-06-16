'use client';

import React, { useState } from 'react';
import { ShoppingCart, Clock, CheckCircle, XCircle, ChevronDown, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFireCollection } from '@/hooks/use-fire-collection';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

type Order = {
  id: string;
  status: string;
  totalAmount?: number;
  createdAt?: any;
  customerName?: string;
  customerPhone?: string;
  items?: { name: string; qty: number; price: number }[];
  address?: string;
};

const STATUS_COLOR: Record<string, string> = {
  pending:    'bg-amber-500/10 text-amber-500 border-amber-500/20',
  confirmed:  'bg-blue-500/10 text-blue-500 border-blue-500/20',
  processing: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  ready:      'bg-teal-500/10 text-teal-500 border-teal-500/20',
  completed:  'bg-green-500/10 text-green-500 border-green-500/20',
  cancelled:  'bg-destructive/10 text-destructive border-destructive/20',
};

const STATUSES = ['all', 'pending', 'confirmed', 'processing', 'ready', 'completed', 'cancelled'];
const NEXT_ACTIONS: Record<string, { label: string; next: string }[]> = {
  pending:    [{ label: 'Confirm Order', next: 'confirmed' }, { label: 'Cancel', next: 'cancelled' }],
  confirmed:  [{ label: 'Start Processing', next: 'processing' }, { label: 'Cancel', next: 'cancelled' }],
  processing: [{ label: 'Mark Ready', next: 'ready' }],
  ready:      [{ label: 'Mark Completed', next: 'completed' }],
};

export default function ShopOrdersPage() {
  const { toast } = useToast();
  const [filter, setFilter] = useState('all');
  const [updating, setUpdating] = useState<string | null>(null);

  const { data: orders, isLoading, mutate } = useFireCollection<Order>('/api/shop/orders', { dataKey: 'orders' });

  const filtered = (orders || []).filter(o => filter === 'all' || o.status === filter);

  const updateStatus = async (orderId: string, status: string) => {
    setUpdating(orderId);
    try {
      const res = await fetch('/api/shop/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: orderId, status }),
      });
      if (!res.ok) throw new Error('Failed to update');
      toast({ title: 'Order updated', description: `Status changed to ${status}` });
      mutate();
    } catch (e: any) {
      toast({ title: 'Error', description: e.message, variant: 'destructive' });
    } finally {
      setUpdating(null);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Shop Orders</p>
          <h1 className="text-2xl font-black tracking-tight">Orders</h1>
        </div>
        <Button variant="outline" size="icon" className="rounded-2xl" onClick={() => mutate()}>
          <RefreshCw size={16} />
        </Button>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {STATUSES.map(s => (
          <button key={s} onClick={() => setFilter(s)} className={cn(
            'flex-shrink-0 h-8 px-4 rounded-full text-[10px] font-black uppercase tracking-widest transition-all capitalize',
            filter === s ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-secondary text-muted-foreground hover:bg-secondary/80'
          )}>{s}</button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-3xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="border-none shadow-sm rounded-3xl">
          <CardContent className="py-16 text-center">
            <ShoppingCart size={40} className="text-muted-foreground mx-auto mb-3" />
            <p className="font-black text-lg">No {filter === 'all' ? '' : filter} orders</p>
            <p className="text-sm text-muted-foreground mt-1">Orders will appear here as customers shop.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filtered.map(order => {
            const actions = NEXT_ACTIONS[order.status] || [];
            return (
              <Card key={order.id} className="border-none shadow-sm rounded-3xl hover:shadow-md transition-all">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-black text-base">#{order.id.slice(-6).toUpperCase()}</p>
                        <Badge variant="outline" className={cn('text-[9px] font-black uppercase tracking-widest h-5', STATUS_COLOR[order.status] || STATUS_COLOR.pending)}>
                          {order.status}
                        </Badge>
                      </div>
                      {order.customerName && <p className="text-sm text-muted-foreground font-bold mt-0.5">{order.customerName}</p>}
                      {order.customerPhone && <p className="text-xs text-muted-foreground">{order.customerPhone}</p>}
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-black text-primary">₣{(order.totalAmount || 0).toLocaleString()}</p>
                    </div>
                  </div>

                  {order.items && order.items.length > 0 && (
                    <div className="bg-secondary/30 rounded-2xl p-3 mb-4 space-y-1.5">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-sm">
                          <span className="font-bold">{item.name} <span className="text-muted-foreground">×{item.qty}</span></span>
                          <span className="font-black">₣{(item.price * item.qty).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {order.address && (
                    <p className="text-xs text-muted-foreground mb-4 font-medium">📍 {order.address}</p>
                  )}

                  {actions.length > 0 && (
                    <div className="flex gap-2 flex-wrap">
                      {actions.map(action => (
                        <Button
                          key={action.next}
                          size="sm"
                          onClick={() => updateStatus(order.id, action.next)}
                          disabled={updating === order.id}
                          className={cn(
                            'rounded-xl font-black text-xs h-9',
                            action.next === 'cancelled' ? 'bg-destructive/10 text-destructive hover:bg-destructive/20 border border-destructive/20' : 'bg-primary hover:bg-red-600 text-white'
                          )}
                          variant={action.next === 'cancelled' ? 'ghost' : 'default'}
                        >
                          {updating === order.id ? '...' : action.label}
                        </Button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
