
'use client';

import React, { useMemo, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { ArrowLeft, Package, Utensils, MapPin, ChevronRight, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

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
  
  // Parcels have their ID as the main identifier. Food orders use `orderId`.
  const deliveryId = order.orderType === 'parcel' ? order.id : order.id;
  const location = order.pickupLocation || order.deliveryAddress || 'Unknown';

  return (
    <div
      onClick={() => router.push(`/agent/delivery/${deliveryId}?type=${order.orderType}`)}
      className="bg-card-dark rounded-xl p-4 border border-white/5 shadow-sm active:bg-white/5 transition-colors cursor-pointer"
    >
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-3">
          <div className="size-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            {order.orderType === 'parcel' ? <Package /> : <Utensils />}
          </div>
          <div>
            <h4 className="font-bold capitalize text-base">{order.orderType} Delivery</h4>
            <p className="text-xs text-white/50 mt-0.5 capitalize">{order.status.replace(/_/g, ' ')}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold text-white">₣{(order.price || order.totalAmount)?.toFixed(2) ?? '0.00'}</p>
          <p className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Est. Earnings</p>
        </div>
      </div>
      <div className="flex items-center justify-between text-xs text-white/60 bg-surface-dark p-2 rounded-lg">
        <div className="flex items-center gap-1.5 truncate">
          <MapPin className="h-3 w-3 shrink-0" />
          <span className="truncate">{location.split(',')[0]}</span>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0" />
      </div>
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
    // Changed from collectionGroup to direct collection query for consistency with top-level food_orders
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
    const foodOrders = (assignedFoodOrders || []).map(o => ({ ...o, id: o.id, orderType: 'food' as const, createdAt: o.orderDate, price: o.totalAmount, pickupLocation: 'Restaurant' }));

    return [...parcels, ...foodOrders]
      .filter(order => order && (order.createdAt || order.orderDate))
      .sort((a, b) => (b.createdAt?.toDate()?.getTime() || b.orderDate?.toDate()?.getTime() || 0) - (a.createdAt?.toDate()?.getTime() || a.orderDate?.toDate()?.getTime() || 0));
  }, [assignedParcels, assignedFoodOrders]);

  const isLoading = isUserLoading || isLoadingParcels || isLoadingFoodOrders;

  if (isLoading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden pb-24">
      <header className="sticky top-0 z-50 flex items-center bg-background-dark/90 backdrop-blur-md p-4 pb-2 justify-between border-b border-white/5">
        <Button variant="ghost" size="icon" className="text-white shrink-0" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <h2 className="text-xl font-bold leading-tight flex-1 uppercase text-center pr-10">My Orders</h2>
      </header>

      <main className="flex-1 p-4">
        {allAssignedOrders.length > 0 ? (
          <div className="space-y-3">
            {allAssignedOrders.map((order) => (
              <OrderCard key={`${order.orderType}-${order.id}`} order={order} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center text-center h-full pt-24">
             <div className="size-20 bg-card-dark rounded-full flex items-center justify-center border border-white/5 mb-4">
                <AlertCircle className="size-10 text-white/30" />
             </div>
            <h3 className="text-lg font-bold">No Active Orders</h3>
            <p className="text-white/50 text-sm max-w-xs mt-1">
              New jobs assigned to you will appear here. Check the "Home" tab for new requests.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
