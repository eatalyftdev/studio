'use client';
import { useUser, useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Pizza, Car } from 'lucide-react';
import Link from 'next/link';

type Transaction = {
  id: string;
  type: 'payment' | 'credit' | 'debit';
  details: string;
  timestamp: any;
  amount: number;
  transactionDate?: any;
};

const iconMap = {
    payment: Pizza,
    ride: Car,
};

export function RecentActivity() {
  const { user } = useUser();
  const firestore = useFirestore();
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/transactions`), orderBy('transactionDate', 'desc'), limit(5));
  }, [firestore, user]);

  const { data: transactions, isLoading } = useCollection<Transaction>(transactionsQuery);

  if (isLoading) {
    return <div className="flex flex-col gap-3 mt-4">
        <div className="h-16 w-full animate-pulse rounded-xl bg-card"></div>
        <div className="h-16 w-full animate-pulse rounded-xl bg-card"></div>
    </div>
  }

  if (!transactions || transactions.length === 0) {
    return null;
  }

  const getIcon = (type: string) => {
    if (type.includes('Food') || type.includes('payment')) return iconMap.payment;
    if (type.includes('Ride')) return iconMap.ride;
    return iconMap.payment;
  }
  
  return (
    <section className="pb-6">
      <div className="flex items-center justify-between mb-4 mt-2 px-1">
        <h3 className="text-foreground text-lg font-bold">Recent</h3>
        <Link href="/profile/history" className="text-primary text-sm font-semibold hover:underline">
          See All
        </Link>
      </div>
      <div className="flex flex-col gap-3">
        {transactions.map(tx => {
            const Icon = getIcon(tx.type);
            return (
                <div key={tx.id} className="flex items-center justify-between p-3 rounded-xl bg-card hover:bg-secondary transition-colors border border-border">
                    <div className="flex items-center gap-4">
                        <div className="size-10 rounded-full bg-secondary flex items-center justify-center text-muted-foreground">
                            <Icon className="h-5 w-5" />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-foreground font-bold text-sm">{tx.details || tx.type}</span>
                            <span className="text-muted-foreground text-xs">
                                {tx.transactionDate?.toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric'})}, {tx.transactionDate?.toDate().toLocaleTimeString('en-US', { hour: '2-digit', minute:'2-digit' })}
                            </span>
                        </div>
                    </div>
                    <span className="text-foreground font-bold text-sm">
                       -₣{tx.amount.toFixed(2)}
                    </span>
                </div>
            )
        })}
      </div>
    </section>
  );
}
