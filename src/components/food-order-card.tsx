'use client';

import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { format } from 'date-fns';
import { Vendor } from '@/lib/types';
import LoadingSpinner from './loading-spinner';

type FoodOrder = { 
    id: string; 
    vendorId: string; 
    totalAmount: number; 
    orderDate: any; 
    status: string; 
    items: { name: string; quantity: number }[] 
};

interface FoodOrderCardProps {
  order: FoodOrder;
}

export function FoodOrderCard({ order }: FoodOrderCardProps) {
  const firestore = useFirestore();

  const vendorRef = useMemoFirebase(() => {
    if (!firestore || !order.vendorId) return null;
    return doc(firestore, 'vendors', order.vendorId);
  }, [firestore, order.vendorId]);

  const { data: vendor, isLoading } = useDoc<Vendor>(vendorRef);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {isLoading ? 'Loading restaurant...' : vendor?.name || 'Unknown Restaurant'}
        </CardTitle>
        <CardDescription>
          Order on {order.orderDate ? format(order.orderDate.toDate(), 'PPP') : 'N/A'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex justify-between items-center">
        <span className="text-sm font-semibold capitalize px-2 py-1 rounded-full bg-secondary text-secondary-foreground">{order.status}</span>
        <span className="text-lg font-bold">₣{order.totalAmount.toFixed(2)}</span>
      </CardContent>
    </Card>
  );
}
