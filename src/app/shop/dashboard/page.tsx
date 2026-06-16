'use client';

import React from 'react';
import { ShoppingCart, Package, DollarSign, TrendingUp, ArrowUpRight, Clock, Eye, Star, AlertCircle, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { useFireDoc } from '@/hooks/use-fire-doc';
import { useFireCollection } from '@/hooks/use-fire-collection';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

type ShopProfile = { id: string; shopName?: string; name?: string; status?: string; isVerified?: boolean; logoUrl?: string; rating?: number };
type WalletData   = { id: string; balance?: number };
type Order        = { id: string; status: string; totalAmount?: number; createdAt?: any; customerName?: string; items?: any[] };
type Product      = { id: string; name: string; price: number; inStock?: boolean };

const STATUS_COLOR: Record<string, string> = {
  pending:    'bg-amber-500/10 text-amber-500 border-amber-500/20',
  confirmed:  'bg-blue-500/10 text-blue-500 border-blue-500/20',
  processing: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
  ready:      'bg-teal-500/10 text-teal-500 border-teal-500/20',
  completed:  'bg-green-500/10 text-green-500 border-green-500/20',
  cancelled:  'bg-destructive/10 text-destructive border-destructive/20',
};

function StatCard({ title, value, sub, icon: Icon, color, href }: { title: string; value: string; sub?: string; icon: React.ElementType; color: string; href?: string }) {
  const inner = (
    <Card className="border-none shadow-sm hover:shadow-lg transition-all duration-300 group rounded-3xl overflow-hidden">
      <CardContent className="p-6 flex items-start justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">{title}</p>
          <p className="text-3xl font-black tracking-tight">{value}</p>
          {sub && <p className="text-xs text-muted-foreground font-bold mt-1">{sub}</p>}
        </div>
        <div className={cn('size-12 rounded-2xl flex items-center justify-center text-white shadow-lg group-hover:scale-110 transition-transform duration-300', color)}>
          <Icon size={22} />
        </div>
      </CardContent>
    </Card>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export default function ShopDashboardHome() {
  const { data: profile, isLoading: profileLoading } = useFireDoc<ShopProfile>('/api/shop/profile', { dataKey: 'shop' });
  const { data: wallet, isLoading: walletLoading }   = useFireDoc<WalletData>('/api/shop/wallet', { dataKey: 'wallet' });
  const { data: orders, isLoading: ordersLoading }   = useFireCollection<Order>('/api/shop/orders', { dataKey: 'orders' });
  const { data: products, isLoading: productsLoading } = useFireCollection<Product>('/api/shop/products', { dataKey: 'products' });

  const shopName = profile?.shopName || profile?.name || 'My Shop';
  const balance  = wallet?.balance ?? 0;
  const recentOrders = (orders || []).slice(0, 5);
  const pendingCount = (orders || []).filter(o => o.status === 'pending').length;
  const activeProducts = (products || []).filter(p => p.inStock !== false).length;
  const totalRevenue = (orders || []).filter(o => o.status === 'completed').reduce((s, o) => s + (o.totalAmount || 0), 0);

  const isLoading = profileLoading || walletLoading || ordersLoading || productsLoading;

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Operator Dashboard</p>
          <h1 className="text-3xl font-black tracking-tight">
            {profileLoading ? <Skeleton className="h-9 w-48 rounded-xl" /> : shopName}
          </h1>
          {profile && (
            <div className="flex items-center gap-2 mt-2">
              <Badge variant="outline" className={cn('text-[9px] font-black uppercase tracking-widest h-6',
                profile.status === 'active' ? 'text-green-500 border-green-500/20 bg-green-500/10' :
                profile.status === 'pending_approval' ? 'text-amber-500 border-amber-500/20 bg-amber-500/10' :
                'text-destructive border-destructive/20 bg-destructive/10'
              )}>
                {(profile.status || 'pending').replace('_', ' ')}
              </Badge>
              {profile.isVerified && <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest h-6 text-primary border-primary/20 bg-primary/10">Verified</Badge>}
            </div>
          )}
        </div>
        <Link href="/shop/dashboard/products">
          <Button className="bg-primary hover:bg-red-600 text-white font-black rounded-2xl h-11 px-5 shadow-lg shadow-primary/20">
            + Add Product
          </Button>
        </Link>
      </div>

      {/* Pending orders banner */}
      {pendingCount > 0 && (
        <Link href="/shop/dashboard/orders">
          <div className="flex items-center gap-3 p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl hover:bg-amber-500/15 transition-colors">
            <AlertCircle size={18} className="text-amber-500 flex-shrink-0" />
            <div className="flex-1">
              <p className="font-black text-sm text-amber-600">
                {pendingCount} pending order{pendingCount > 1 ? 's' : ''} awaiting your action
              </p>
            </div>
            <ChevronRight size={16} className="text-amber-500" />
          </div>
        </Link>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-3xl" />)
        ) : (
          <>
            <StatCard title="Wallet Balance" value={`₣${balance.toLocaleString()}`} sub="EataPay" icon={DollarSign} color="bg-primary" href="/shop/dashboard/wallet" />
            <StatCard title="Total Orders" value={String(orders?.length ?? 0)} sub={`${pendingCount} pending`} icon={ShoppingCart} color="bg-blue-500" href="/shop/dashboard/orders" />
            <StatCard title="Products" value={String(products?.length ?? 0)} sub={`${activeProducts} in stock`} icon={Package} color="bg-emerald-500" href="/shop/dashboard/products" />
            <StatCard title="Revenue" value={`₣${totalRevenue.toLocaleString()}`} sub="Completed orders" icon={TrendingUp} color="bg-purple-500" />
          </>
        )}
      </div>

      {/* Recent Orders */}
      <Card className="border-none shadow-sm rounded-3xl">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-black uppercase tracking-widest">Recent Orders</CardTitle>
            <Link href="/shop/dashboard/orders">
              <Button variant="ghost" size="sm" className="text-primary font-black text-xs rounded-xl">View All <ArrowUpRight size={14} /></Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {ordersLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-2xl" />)
          ) : recentOrders.length === 0 ? (
            <div className="py-8 text-center">
              <ShoppingCart size={32} className="text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground font-bold">No orders yet</p>
            </div>
          ) : (
            recentOrders.map(order => (
              <div key={order.id} className="flex items-center gap-4 p-4 bg-secondary/30 rounded-2xl hover:bg-secondary/50 transition-colors">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <ShoppingCart size={16} className="text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-black text-sm truncate">#{order.id.slice(-6).toUpperCase()}</p>
                  <p className="text-xs text-muted-foreground font-bold">{order.customerName || 'Customer'} · {(order.items || []).length} item{(order.items || []).length !== 1 ? 's' : ''}</p>
                </div>
                <div className="text-right">
                  <Badge variant="outline" className={cn('text-[9px] font-black uppercase tracking-widest h-5 mb-1', STATUS_COLOR[order.status] || STATUS_COLOR.pending)}>
                    {order.status}
                  </Badge>
                  <p className="text-xs font-black">₣{(order.totalAmount || 0).toLocaleString()}</p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Quick links */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { href: '/shop/dashboard/products', label: 'Manage Products', icon: Package, color: 'text-emerald-500 bg-emerald-500/10' },
          { href: '/shop/dashboard/categories', label: 'Categories', icon: Eye, color: 'text-blue-500 bg-blue-500/10' },
          { href: '/shop/dashboard/upload', label: 'Upload Media', icon: TrendingUp, color: 'text-purple-500 bg-purple-500/10' },
          { href: '/shop/dashboard/wallet', label: 'Wallet', icon: DollarSign, color: 'text-primary bg-primary/10' },
          { href: '/shop/dashboard/profile', label: 'Edit Profile', icon: Star, color: 'text-amber-500 bg-amber-500/10' },
          { href: '/shop/dashboard/support', label: 'Get Support', icon: Clock, color: 'text-teal-500 bg-teal-500/10' },
        ].map(item => (
          <Link key={item.href} href={item.href}>
            <div className="bg-card border border-border/30 rounded-3xl p-5 flex items-center gap-3 hover:shadow-md transition-all group active:scale-[0.98]">
              <div className={cn('size-10 rounded-2xl flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform', item.color)}>
                <item.icon size={18} />
              </div>
              <span className="text-sm font-black">{item.label}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
