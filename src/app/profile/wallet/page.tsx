
'use client';

import { useUser, useDoc, useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Settings, TrendingUp, Send, QrCode, ArrowDownToLine, PlusCircle, ChevronDown, Car, Utensils, Wallet, User } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import BottomNav from '@/components/bottom-nav';
import { Input } from '@/components/ui/input';
import Image from 'next/image';

type UserProfile = {
  walletBalance?: number;
};

type WalletData = {
    balance: number;
}

type Transaction = {
    id: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit';
    status: string;
    transactionDate: any;
    details?: string;
    serviceType?: string;
};

const quickActions = [
    { label: 'Send', icon: Send },
    { label: 'Request', icon: ArrowDownToLine },
    { label: 'Scan', icon: QrCode },
]

const topUpAmounts = [1000, 5000, 10000];

export default function WalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `wallets/${user.uid}/transactions`), orderBy('timestamp', 'desc'), limit(4));
  }, [firestore, user]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  if (isUserLoading || isWalletLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  const getTransactionIcon = (tx: Transaction) => {
    if (tx.serviceType === 'ride') return <Car className="h-5 w-5" />;
    if (tx.serviceType === 'food') return <Utensils className="h-5 w-5"/>;
    if (tx.type === 'credit') return <Wallet className="h-5 w-5"/>;
    if (tx.type === 'debit') return <User className="h-5 w-5" />
    return <Wallet className="h-5 w-5" />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 flex items-center justify-between p-4 pb-2 bg-background/90 backdrop-blur-md">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <h2 className="text-lg font-bold leading-tight tracking-tight flex-1 text-center">EATALYFT Pay</h2>
          <Button variant="ghost" size="icon" className="rounded-full">
            <Settings />
          </Button>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-24">
        <div className="relative flex flex-col items-center pt-6 pb-8 px-4">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/20 rounded-full blur-[80px] -z-10 pointer-events-none"></div>
            <span className="text-muted-foreground text-sm font-medium tracking-wide mb-1">Total Balance</span>
            <h1 className="tracking-tighter text-[42px] font-extrabold leading-tight">₣{walletData?.balance?.toFixed(2) ?? '0.00'}</h1>
            <div className="flex items-center gap-2 mt-2 bg-green-500/10 px-3 py-1 rounded-full">
                <TrendingUp className="text-green-400 h-4 w-4" />
                <span className="text-green-400 text-xs font-bold">+2.5% this week</span>
            </div>
        </div>

        <div className="px-6 mb-8">
            <div className="grid grid-cols-3 gap-4">
                {quickActions.map(action => (
                    <button key={action.label} className="group flex flex-col items-center gap-3">
                        <div className="size-14 rounded-2xl bg-card flex items-center justify-center shadow-sm group-active:scale-95 transition-all border border-border">
                            <action.icon className="text-primary h-7 w-7" />
                        </div>
                        <span className="text-muted-foreground text-sm font-medium">{action.label}</span>
                    </button>
                ))}
            </div>
        </div>
        
        <div className="h-px bg-border w-full mb-6"></div>

        <section className="px-5 mb-8">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">Quick Top Up</h3>
                <button className="text-primary text-sm font-semibold">Auto-Reload</button>
            </div>
            <div className="bg-card rounded-2xl p-5 shadow-sm border border-border">
                <div className="flex gap-3 mb-5 overflow-x-auto no-scrollbar">
                    {topUpAmounts.map((amount, i) => (
                         <Button key={amount} variant={i === 1 ? 'default' : 'secondary'} className="flex-1 min-w-[70px] py-2.5 h-auto rounded-xl font-bold text-sm">
                            ₣{amount.toLocaleString()}
                         </Button>
                    ))}
                    <Button variant="secondary" className="flex-1 min-w-[70px] py-2.5 h-auto rounded-xl font-bold text-sm">Custom</Button>
                </div>

                <div className="space-y-3">
                    <div className="relative">
                        <label className="text-[10px] uppercase font-bold text-muted-foreground absolute top-2 left-3">Amount</label>
                        <Input className="w-full bg-secondary border-none rounded-xl py-3 pt-7 pb-2 px-3 font-bold text-lg focus:ring-1 focus:ring-primary h-auto" type="text" defaultValue="₣5,000.00"/>
                    </div>
                     <div className="flex items-center justify-between p-3 bg-secondary rounded-xl cursor-pointer hover:bg-muted transition-colors">
                        <div className="flex items-center gap-3">
                             <div className="bg-background w-10 h-7 rounded flex items-center justify-center border">
                                <Image src="/logos/visa.svg" alt="Visa" width={24} height={24} />
                            </div>
                            <span className="text-sm font-bold">Visa •••• 4242</span>
                        </div>
                        <ChevronDown className="text-muted-foreground" />
                    </div>
                </div>
                 <Button className="w-full mt-5 h-auto py-4 rounded-xl text-base font-bold gap-2 group shadow-lg shadow-primary/20">
                     <PlusCircle className="h-5 w-5" />
                    Confirm Top Up
                </Button>
            </div>
        </section>

        <section className="px-5">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">Recent Activity</h3>
                <Link href="/profile/history" className="text-primary text-sm font-semibold">See All</Link>
            </div>
            <div className="space-y-4">
                 {areTransactionsLoading && <p className="text-center text-muted-foreground py-4">Loading transactions...</p>}
                 {transactions && transactions.filter(tx => tx.id !== '_init').map(tx => (
                     <div key={tx.id} className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="size-12 rounded-full bg-card flex items-center justify-center text-foreground">
                                {getTransactionIcon(tx)}
                            </div>
                            <div>
                                <h4 className="font-bold text-sm">{tx.details || tx.type}</h4>
                                <p className="text-muted-foreground text-xs mt-0.5">
                                    {tx.transactionDate ? format(tx.transactionDate.toDate(), 'PPP, p') : 'Just now'}
                                </p>
                            </div>
                        </div>
                         <span className={`font-bold text-sm ${tx.type === 'credit' ? 'text-green-400' : 'text-primary'}`}>
                           {tx.type === 'credit' ? '+' : '-'}₣{tx.amount.toFixed(2)}
                         </span>
                    </div>
                 ))}
                 {!areTransactionsLoading && transactions?.length === 0 && <p className="text-center text-muted-foreground py-8">No recent transactions.</p>}
            </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
