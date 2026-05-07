'use client';

import React, { useMemo, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { ArrowLeft, Package, Utensils, MapPin, ChevronRight, AlertCircle, Activity, ShieldCheck, Wallet, ArrowRight, Sun, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type AssignedOrder = {
  id: string; 
  orderId?: string; 
  userId: string;
  pickupLocation?: string;
  dropoffLocation?: string;
  deliveryAddress?: string;
  price?: number;
  totalAmount?: number;
  status: 'assigned' | 'pickup' | 'in_transit' | 'preparing' | 'ready' | 'out_for_delivery';
  orderType: 'parcel' | 'food';
  createdAt: { toDate: () => Date };
  orderDate?: { toDate: () => Date };
};

const OrderCard = ({ order, isDark }: { order: AssignedOrder; isDark: boolean }) => {
  const router = useRouter();
  const deliveryId = order.orderType === 'parcel' ? order.id : order.id;
  const location = order.pickupLocation || order.deliveryAddress || 'Verified Corridor';

  return (
    <div
      onClick={() => router.push(`/agent/delivery/${deliveryId}?type=${order.orderType}`)}
      className="group relative flex flex-col gap-6 bg-card border border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] p-8 shadow-sm hover:shadow-2xl active:scale-[0.99] cursor-pointer overflow-hidden"
    >
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
      
      <div className="flex justify-between items-start relative z-10">
        <div className="flex items-center gap-5">
          <div className={cn(
              "size-16 rounded-[1.5rem] flex items-center justify-center shadow-sm border border-border/50 transition-all duration-700 group-hover:scale-110",
              order.orderType === 'parcel' ? "bg-orange-500/10 text-orange-500" : "bg-primary/10 text-primary"
          )}>
            {order.orderType === 'parcel' ? <Package size={28} /> : <Utensils size={28} />}
          </div>
          <div>
            <div className="flex items-center gap-3">
                <h4 className="font-black text-xl uppercase tracking-tighter leading-none text-foreground">{order.orderType} Mission</h4>
                <Badge variant="outline" className="text-[8px] h-5 uppercase font-black tracking-widest border-primary/20 text-primary bg-primary/5 px-2">AM-04 NODE</Badge>
            </div>
            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-2 opacity-60">Manifest: #{order.id.substring(0, 8).toUpperCase()}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-black text-foreground tracking-tighter leading-none">₣{(order.price || order.totalAmount)?.toLocaleString() ?? '0.00'}</p>
          <p className="text-[9px] text-muted-foreground uppercase font-black tracking-widest mt-1.5 opacity-60">Pilot Yield</p>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs bg-secondary/30 p-5 rounded-2xl border border-border/50 group-hover:bg-secondary/50 transition-all relative z-10 shadow-inner">
        <div className="flex items-center gap-4 min-w-0">
          <div className={cn("size-10 rounded-xl flex items-center justify-center text-primary shadow-sm shrink-0 border border-border/50", isDark ? "bg-[#1a1a1a]" : "bg-white")}>
            <MapPin size={18} />
          </div>
          <p className="text-xs font-black uppercase tracking-widest truncate text-foreground/80">{location}</p>
        </div>
        <div className="flex items-center gap-3 ml-4">
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary opacity-0 group-hover:opacity-100 group-hover:mr-1 transition-all">Commence</span>
            <div className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-all">
                <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
        </div>
      </div>

      <div className="flex items-center justify-between px-1 relative z-10">
          <div className="flex items-center gap-2">
            <div className="size-1.5 rounded-full bg-primary animate-pulse"></div>
            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">Status: {order.status.replace(/_/g, ' ')}</span>
          </div>
          <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">Verified Corridor Node</span>
      </div>
      
      <div className="absolute -right-6 -bottom-6 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
    </div>
  );
};

export default function AgentOrdersPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'light';
    setIsDark(theme === 'dark');
  }, []);

  const toggleTheme = () => {
    const newTheme = isDark ? 'light' : 'dark';
    setIsDark(!isDark);
    localStorage.setItem('theme', newTheme);
    if (newTheme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  };

  const assignedParcelsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, 'parcels'),
      where('agentId', '==', user.uid),
      where('status', 'in', ['assigned', 'pickup', 'in_transit']),
      orderBy('createdAt', 'desc')
    );
  }, [user, firestore]);

  const assignedFoodOrdersQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, 'food_orders'),
      where('agentId', '==', user.uid),
      where('status', 'in', ['ready', 'out_for_delivery']),
      orderBy('orderDate', 'desc')
    );
  }, [user, firestore]);

  const { data: assignedParcels, isLoading: isLoadingParcels } = useCollection<AssignedOrder>(assignedParcelsQuery);
  const { data: assignedFoodOrders, isLoading: isLoadingFoodOrders } = useCollection<AssignedOrder>(assignedFoodOrdersQuery);

  const allAssignedOrders = useMemo(() => {
    const parcels = (assignedParcels || []).map(p => ({ ...p, orderType: 'parcel' as const, createdAt: p.createdAt }));
    const foodOrders = (assignedFoodOrders || []).map(o => ({ ...o, id: o.id, orderType: 'food' as const, createdAt: o.orderDate, price: o.totalAmount, pickupLocation: 'Verified Kitchen Hub' }));

    return ([...parcels, ...foodOrders] as AssignedOrder[])
      .filter(order => order && (order.createdAt || (order as any).orderDate))
      .sort((a, b) => {
          const dateA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
          const dateB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
          return dateB - dateA;
      });
  }, [assignedParcels, assignedFoodOrders]);

  const isLoading = isUserLoading || isLoadingParcels || isLoadingFoodOrders;

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className={cn("flex min-h-screen w-full flex-col text-foreground font-display antialiased pb-32 transition-colors duration-700", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 md:px-10 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Manifest Hub</span>
                <h1 className="text-xl md:text-2xl font-black uppercase tracking-tighter leading-none">Active Missions</h1>
            </div>
        </div>
        <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-secondary transition-all" onClick={toggleTheme}>
                {isDark ? <Sun size={20} /> : <Moon size={20} />}
            </Button>
            <div className="hidden sm:flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-secondary/50 border border-border/50 shadow-inner">
                <Activity className="size-4 text-primary animate-pulse" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">{allAssignedOrders.length} Tasks Locked</span>
            </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 animate-in fade-in duration-1000">
        {allAssignedOrders.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {allAssignedOrders.map((order) => (
              <OrderCard key={`${order.orderType}-${order.id}`} order={order} isDark={isDark} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center py-40 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3.5rem] bg-secondary/10 group hover:opacity-50 transition-all duration-700">
             <div className="relative mb-8">
                <Package size={64} className="text-muted-foreground relative z-10" />
                <div className="absolute inset-0 bg-primary/10 blur-3xl rounded-full"></div>
             </div>
            <h3 className="text-3xl font-black uppercase tracking-tighter">Manifest Inactive</h3>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-[250px] mt-3 leading-relaxed px-6">
              No active missions assigned to your terminal. Scan the radar for nearby logistics corridors.
            </p>
            <Button variant="outline" className="mt-10 h-14 px-10 rounded-2xl font-black uppercase tracking-widest text-[10px] border-border hover:bg-primary hover:text-white transition-all shadow-xl" asChild>
                <Link href="/agent/dashboard">Open Mission Radar</Link>
            </Button>
          </div>
        )}
      </main>

      <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-40">
            <div className="bg-background/80 backdrop-blur-xl border border-border/50 rounded-full px-6 py-2.5 pointer-events-auto flex items-center gap-4 shadow-2xl shadow-black/10 transition-all duration-700">
                <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="text-primary" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Sync Node: AM-04</span>
                </div>
                <div className="w-px h-3 bg-border"></div>
                <div className="flex items-center gap-2">
                    <Activity size={14} className="text-primary animate-pulse" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground">Ledger Verified</span>
                </div>
            </div>
        </div>
    </div>
  );
}
