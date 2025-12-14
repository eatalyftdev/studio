'use client';

import { useUser, useDoc, useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Settings, TrendingUp, Send, QrCode, ArrowDownToLine, PlusCircle, ChevronDown, Banknote, Receipt } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Input } from '@/components/ui/input';
import Image from 'next/image';
import { Order } from '@/lib/types';


type AgentProfile = {
  walletBalance: number;
};

const TransactionRow = ({ tx }: { tx: Order }) => {
    return (
        <div className="group flex flex-col gap-3 bg-card-dark rounded-xl p-4 border border-white/5 active:scale-[0.98] transition-transform">
            <div className="flex justify-between items-start">
                <div className="flex gap-3">
                    <div className="size-10 rounded-lg bg-[#492222] flex items-center justify-center shrink-0 text-primary">
                        <Receipt />
                    </div>
                    <div>
                        <h4 className="font-bold text-base leading-tight capitalize">{tx.orderType} Delivery</h4>
                        <p className="text-xs text-gray-400 mt-0.5">Order #{tx.orderId.substring(0, 6)} • {format(tx.createdAt.toDate(), 'p')}</p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="font-bold text-primary text-lg leading-tight">+₣ {tx.totalAmount.toFixed(2)}</p>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full mt-1 ${tx.status === 'delivered' ? 'bg-green-500/10 text-green-500' : 'bg-destructive/10 text-destructive'}`}>
                        {tx.status}
                    </span>
                </div>
            </div>
        </div>
    );
};


const quickActions = [
    { label: 'Payout', icon: Send, href: '/agent/payouts' },
    { label: 'Top Up', icon: ArrowDownToLine, href: '#' },
    { label: 'Scan', icon: QrCode, href: '/agent/scan' },
]


export default function AgentWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const agentRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `agents/${user.uid}`);
  }, [firestore, user]);
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `agents/${user.uid}/orders`), orderBy('createdAt', 'desc'), limit(5));
  }, [firestore, user]);

  const { data: agentProfile, isLoading: isProfileLoading } = useDoc<AgentProfile>(agentRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Order>(transactionsQuery);

  if (isUserLoading || isProfileLoading || areTransactionsLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  const filteredTransactions = transactions?.filter(tx => tx.id !== '_init') || [];

  return (
    <div className="flex min-h-screen flex-col bg-background-dark text-white">
      <header className="sticky top-0 z-40 flex items-center justify-between p-4 pb-2 bg-background-dark/90 backdrop-blur-md">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <h2 className="text-lg font-bold leading-tight tracking-tight flex-1 text-center">My Wallet</h2>
          <Button variant="ghost" size="icon" className="rounded-full">
            <Settings />
          </Button>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-24">
        <div className="relative flex flex-col items-center pt-6 pb-8 px-4">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/20 rounded-full blur-[80px] -z-10 pointer-events-none"></div>
            <span className="text-muted-foreground text-sm font-medium tracking-wide mb-1">Available Balance</span>
            <h1 className="tracking-tighter text-[42px] font-extrabold leading-tight">₣{agentProfile?.walletBalance?.toFixed(2) ?? '0.00'}</h1>
            <div className="flex items-center gap-2 mt-2 bg-green-500/10 px-3 py-1 rounded-full">
                <TrendingUp className="text-green-400 h-4 w-4" />
                <span className="text-green-400 text-xs font-bold">+5.1% this week</span>
            </div>
        </div>

        <div className="px-6 mb-8">
            <div className="grid grid-cols-3 gap-4">
                {quickActions.map(action => (
                    <Link href={action.href} key={action.label} className="group flex flex-col items-center gap-3">
                        <div className="size-14 rounded-2xl bg-card-dark flex items-center justify-center shadow-sm group-active:scale-95 transition-all border border-white/10">
                            <action.icon className="text-primary h-7 w-7" />
                        </div>
                        <span className="text-muted-foreground text-sm font-medium">{action.label}</span>
                    </Link>
                ))}
            </div>
        </div>
        
        <div className="h-px bg-white/5 w-full mb-6"></div>

        <section className="px-5">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">Recent Earnings</h3>
                <Link href="/agent/history" className="text-primary text-sm font-semibold">See All</Link>
            </div>
            <div className="space-y-4">
                 {filteredTransactions.length > 0 ? (
                    filteredTransactions.map(tx => <TransactionRow key={tx.id} tx={tx} />)
                 ) : (
                    <p className="text-center text-muted-foreground py-8">No recent jobs found.</p>
                 )}
            </div>
        </section>
      </main>
    </div>
  );
}
