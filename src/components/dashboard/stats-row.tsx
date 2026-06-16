'use client';

/**
 * Monthly Stats Row — 4 compact stat pills.
 * Counts are read from Firestore subcollections for the current month.
 */

import { useEffect, useState } from 'react';
import { Bus, Package, Utensils, ShoppingBag } from 'lucide-react';
import { useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, query, where, getCountFromServer, Timestamp } from 'firebase/firestore';
import { cn } from '@/lib/utils';

interface Stat {
  icon: React.ElementType;
  label: string;
  count: number | null;
  color: string;
  bg: string;
}

const startOfMonth = (): Timestamp => {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return Timestamp.fromDate(d);
};

export function StatsRow() {
  const { user } = useUser();
  const firestore = useFirestore();
  const [stats, setStats] = useState<number[]>([0, 0, 0, 0]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !firestore) { setLoading(false); return; }
    const uid  = user.uid;
    const from = startOfMonth();

    const fetchCounts = async () => {
      try {
        const [bus, parcel, food, shop] = await Promise.all([
          getCountFromServer(query(
            collection(firestore, 'bookings'),
            where('userId', '==', uid),
            where('type', '==', 'bus'),
            where('createdAt', '>=', from),
          )).catch(() => ({ data: () => ({ count: 0 }) })),
          getCountFromServer(query(
            collection(firestore, 'parcels'),
            where('senderId', '==', uid),
            where('createdAt', '>=', from),
          )).catch(() => ({ data: () => ({ count: 0 }) })),
          getCountFromServer(query(
            collection(firestore, 'orders'),
            where('userId', '==', uid),
            where('createdAt', '>=', from),
          )).catch(() => ({ data: () => ({ count: 0 }) })),
          getCountFromServer(query(
            collection(firestore, 'shop_orders'),
            where('userId', '==', uid),
            where('createdAt', '>=', from),
          )).catch(() => ({ data: () => ({ count: 0 }) })),
        ]);
        setStats([
          bus.data().count,
          parcel.data().count,
          food.data().count,
          shop.data().count,
        ]);
      } catch {
        setStats([0, 0, 0, 0]);
      } finally {
        setLoading(false);
      }
    };

    fetchCounts();
  }, [user, firestore]);

  const ITEMS: Array<{ icon: React.ElementType; label: string; color: string; bg: string }> = [
    { icon: Bus,          label: 'Bus Tickets',  color: 'text-[#E31E24]',  bg: 'bg-[#E31E24]/10' },
    { icon: Package,      label: 'Parcels Sent', color: 'text-orange-500', bg: 'bg-orange-500/10' },
    { icon: Utensils,     label: 'Food Orders',  color: 'text-orange-500', bg: 'bg-orange-500/10' },
    { icon: ShoppingBag,  label: 'Shop Orders',  color: 'text-emerald-600',bg: 'bg-emerald-500/10' },
  ];

  return (
    <div className="mx-4 grid grid-cols-4 gap-2">
      {ITEMS.map(({ icon: Icon, label, color, bg }, i) => (
        <div key={label} className="bg-white rounded-2xl border border-gray-100 p-3 flex flex-col items-center gap-1.5 shadow-sm">
          <div className={cn('size-9 rounded-xl flex items-center justify-center', bg)}>
            <Icon size={16} className={color} />
          </div>
          {loading ? (
            <div className="h-5 w-6 rounded bg-gray-100 animate-pulse" />
          ) : (
            <span className="text-[17px] font-black text-gray-900 leading-none">{stats[i]}</span>
          )}
          <p className="text-[8px] font-bold text-gray-500 text-center leading-tight">{label}</p>
          <p className="text-[7px] text-gray-400 font-medium">This Month</p>
        </div>
      ))}
    </div>
  );
}
