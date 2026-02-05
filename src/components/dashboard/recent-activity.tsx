'use client';
import { useUser, useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import { Pizza, Car, Truck, Sparkles, Receipt, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

type Transaction = {
  id: string;
  type: 'payment' | 'credit' | 'debit' | 'redemption';
  details: string;
  transactionDate?: any;
  amount: number;
  serviceType?: string;
};

export function RecentActivity() {
  const { user } = useUser();
  const firestore = useFirestore();
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/transactions`), orderBy('transactionDate', 'desc'), limit(4));
  }, [firestore, user]);

  const { data: transactions, isLoading } = useCollection<Transaction>(transactionsQuery);

  if (isLoading) {
    return (
        <div className="flex flex-col gap-4 px-1">
            <div className="h-4 w-32 bg-secondary rounded-full animate-pulse"></div>
            <div className="flex flex-col gap-3">
                {[1, 2].map(i => <div key={i} className="h-20 w-full animate-pulse rounded-2xl bg-secondary"></div>)}
            </div>
        </div>
    )
  }

  if (!transactions || transactions.length === 0 || transactions[0].id === '_init') {
    return null;
  }

  const getIconConfig = (type: string, service?: string) => {
    if (service === 'Ride') return { icon: Car, color: 'text-primary', bg: 'bg-primary/10' };
    if (service === 'Food') return { icon: Pizza, color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
    if (service === 'Parcel') return { icon: Truck, color: 'text-orange-500', bg: 'bg-orange-500/10' };
    if (type === 'redemption') return { icon: Sparkles, color: 'text-amber-500', bg: 'bg-amber-500/10' };
    return { icon: Receipt, color: 'text-blue-500', bg: 'bg-blue-500/10' };
  }
  
  return (
    <section className="animate-in fade-in slide-in-from-bottom-2 duration-1000">
      <div className="flex items-center justify-between mb-6 px-1">
        <h3 className="text-foreground text-xl font-black uppercase tracking-tighter">Audit Trail</h3>
        <Link href="/profile/history" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
          Full Ledger <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
        </Link>
      </div>
      <div className="flex flex-col gap-3">
        {transactions.filter(tx => tx.id !== '_init').map(tx => {
            const config = getIconConfig(tx.type, tx.serviceType);
            const Icon = config.icon;
            return (
                <div key={tx.id} className="flex items-center justify-between p-4 rounded-[1.5rem] bg-card hover:bg-secondary/50 transition-all border border-border/50 group active:scale-[0.99]">
                    <div className="flex items-center gap-4">
                        <div className={cn("size-12 rounded-2xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform", config.bg, config.color)}>
                            <Icon className="size-6" />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-foreground font-black text-sm uppercase tracking-tighter">{tx.details || tx.serviceType || 'Transaction'}</span>
                            <span className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest opacity-60 mt-0.5">
                                {tx.transactionDate ? format(tx.transactionDate.toDate(), 'MMM d, p') : 'Processing'}
                            </span>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className={cn("font-black text-sm tracking-tight", tx.type === 'credit' || tx.type === 'redemption' ? 'text-green-500' : 'text-foreground')}>
                            {tx.type === 'credit' || tx.type === 'redemption' ? '+' : '-'}₣{tx.amount.toLocaleString()}
                        </p>
                        <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest opacity-40 mt-1">Confirmed</p>
                    </div>
                </div>
            )
        })}
      </div>
    </section>
  );
}
