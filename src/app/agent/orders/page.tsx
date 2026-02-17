'use client';

import React, { useMemo, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { ArrowLeft, Package, Utensils, MapPin, ChevronRight, AlertCircle, Activity, ShieldCheck, Wallet, ArrowRight } from 'lucide-react';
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

const OrderCard = ({ order }: { order: AssignedOrder }) => {
  const router = useRouter();
  const deliveryId = order.orderType === 'parcel' ? order.id : order.id;
  const location = order.pickupLocation || order.deliveryAddress || 'Verified Corridor';

  return (
    <div
      onClick={() => router.push(`/agent/delivery/${deliveryId}?type=${order.orderType}`)}
      className="group relative flex flex-col gap-6 bg-white/5 border border-white/5 hover:border-primary/30 transition-all duration-700 rounded-[2rem] p-6 shadow-2xl active:scale-[0.99] cursor-pointer overflow-hidden"
    >
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
      
      <div className="flex justify-between items-start relative z-10">
        <div className="flex items-center gap-4">
          <div className={cn(
              "size-14 rounded-2xl flex items-center justify-center shadow-xl border border-white/5 transition-all duration-700 group-hover:scale-110",
              order.orderType === 'parcel' ? "bg-orange-500/10 text-orange-500" : "bg-primary/10 text-primary"
          )}>
            {order.orderType === 'parcel' ? <Package size={28} /> : <Utensils size={28} />}
          </div>
          <div>
            <div className="flex items-center gap-2">
                <h4 className="font-black text-lg uppercase tracking-tighter leading-none">{order.orderType} Mission</h4>
                <Badge variant="outline" className="text-[8px] h-4 uppercase font-black tracking-widest border-primary/20 text-primary bg-primary/5">AM-04 NODE</Badge>
            </div>
            <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest mt-2">Manifest: #{order.id.substring(0, 8).toUpperCase()}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-black text-white tracking-tighter">₣{(order.price || order.totalAmount)?.toLocaleString() ?? '0.00'}</p>
          <p className="text-[9px] text-white/40 uppercase font-black tracking-widest mt-1">Pilot Yield</p>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs bg-white/5 p-4 rounded-2xl border border-white/5 group-hover:bg-white/10 transition-colors relative z-10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-8 rounded-xl bg-[#1a0c0c] flex items-center justify-center text-primary shadow-inner shrink-0">
            <MapPin size={16} />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-widest truncate text-white/70">{location}</p>
        </div>
        <div className="flex items-center gap-3">
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary group-hover:mr-2 transition-all">Authorize</span>
            <ArrowRight size={16} className="text-primary group-hover:translate-x-1 transition-transform" />
        </div>
      </div>

      <div className="flex items-center gap-2 px-1 relative z-10">
          <div className="size-1.5 rounded-full bg-primary animate-pulse"></div>
          <span className="text-[9px] font-black uppercase tracking-[0.3em] text-[#cb9090] opacity-60">Status: {order.status.replace(/_/g, ' ')}</span>
      </div>
      
      <div className="absolute -right-4 -bottom-4 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
    </div>
  );
};

export default function AgentOrdersPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();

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
    const foodOrders = (assignedFoodOrders || []).map(o => ({ ...o, id: o.id, orderType: 'food' as const, createdAt: o.orderDate, price: o.totalAmount, pickupLocation: 'Verified Restaurant' }));

    return [...parcels, ...foodOrders]
      .filter(order => order && (order.createdAt || order.orderDate))
      .sort((a, b) => {
          const dateA = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : 0;
          const dateB = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : 0;
          return dateB - dateA;
      });
  }, [assignedParcels, assignedFoodOrders]);

  const isLoading = isUserLoading || isLoadingParcels || isLoadingFoodOrders;

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#1a0c0c] text-white font-display antialiased pb-32">
      <header className="sticky top-0 z-50 bg-[#1a0c0c]/95 backdrop-blur-xl border-b border-white/5 px-6 md:px-10 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-white/5" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col">
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Operational Manifest</span>
                <h1 className="text-xl md:text-2xl font-black uppercase tracking-tighter leading-none">Active Missions</h1>
            </div>
        </div>
        <div className="hidden sm:flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-white/5 border border-white/10 shadow-inner">
            <Activity className="size-4 text-primary animate-pulse" />
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">{allAssignedOrders.length} Manifests Active</span>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 animate-in fade-in duration-1000">
        {allAssignedOrders.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {allAssignedOrders.map((order) => (
              <OrderCard key={`${order.orderType}-${order.id}`} order={order} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center py-40 opacity-30 grayscale border-2 border-dashed border-white/10 rounded-[3.5rem] bg-white/5 group hover:opacity-50 transition-all duration-700">
             <div className="relative mb-8">
                <Package size={64} className="text-muted-foreground relative z-10" />
                <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full"></div>
             </div>
            <h3 className="text-3xl font-black uppercase tracking-tighter">Manifest Quiescent</h3>
            <p className="text-xs font-bold text-[#cb9090] uppercase tracking-widest max-w-xs mt-3 leading-relaxed">
              No active missions assigned to your node. Check the radar for nearby logistics opportunities.
            </p>
            <Button variant="outline" className="mt-10 h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] border-white/10 hover:bg-primary hover:text-white transition-all shadow-xl" asChild>
                <Link href="/agent/dashboard">Go to Radar</Link>
            </Button>
          </div>
        )}
      </main>

      <div className="fixed bottom-24 left-0 right-0 flex justify-center pointer-events-none px-6 z-[60]">
            <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-full px-6 py-2.5 pointer-events-auto flex items-center gap-4 shadow-2xl shadow-black/50">
                <div className="flex items-center gap-2">
                    <ShieldCheck size={14} className="text-primary" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-white/60">Node AM-04-Sync</span>
                </div>
                <div className="w-px h-3 bg-white/10"></div>
                <div className="flex items-center gap-2">
                    <Activity size={14} className="text-primary animate-pulse" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em] text-white/60">Grid Verified</span>
                </div>
            </div>
        </div>
    </div>
  );
}
