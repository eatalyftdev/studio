
'use client';

import React, { useMemo } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Settings, Wallet, Calendar, Banknote, Bolt, Percent, Car, User, Home } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Link from 'next/link';

type DriverWallet = {
    balance: number;
    lastPayout?: { toDate: () => Date };
};

type Transaction = {
    id: string;
    amount: number;
    type: 'credit' | 'debit' | 'bonus' | 'fee' | 'payout';
    details: string;
    createdAt: { toDate: () => Date };
};

const TransactionRow = ({ tx }: { tx: Transaction }) => {
    const getIcon = () => {
        switch(tx.type) {
            case 'credit': return <Car className="text-gray-300"/>;
            case 'bonus': return <Bolt className="text-yellow-400"/>;
            case 'fee': return <Percent className="text-red-400"/>;
            case 'payout': return <Banknote className="text-gray-300"/>;
            default: return <Wallet className="text-gray-300"/>;
        }
    };
    const isCredit = tx.type === 'credit' || tx.type === 'bonus';
    const amountColor = isCredit ? 'text-green-400' : 'text-red-400 opacity-80';

    return (
         <div className="flex items-center justify-between p-3 bg-surface-dark rounded-xl border border-white/5 active:scale-[0.99] transition-transform">
            <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-full bg-white/5 flex items-center justify-center`}>
                    {getIcon()}
                </div>
                <div className="flex flex-col">
                    <span className="font-bold text-base leading-tight capitalize">{tx.details}</span>
                    <span className="text-xs text-gray-500">{format(tx.createdAt.toDate(), "p")}</span>
                </div>
            </div>
            <span className={`font-bold ${amountColor}`}>{isCredit ? '+' : '-'}₣{tx.amount.toFixed(2)}</span>
        </div>
    )
};


const earningsData = [
    { day: 'Mon', earnings: 40 },
    { day: 'Tue', earnings: 65 },
    { day: 'Wed', earnings: 30 },
    { day: 'Thu', earnings: 85 },
    { day: 'Fri', earnings: 100 },
    { day: 'Sat', earnings: 20 },
    { day: 'Sun', earnings: 10 },
];

export default function DriverWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `wallets/${user.uid}`);
  }, [firestore, user]);
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    // Assuming transactions are stored in a subcollection under the driver
    return query(collection(firestore, `drivers/${user.uid}/transactions`), orderBy('createdAt', 'desc'), limit(4));
  }, [firestore, user]);

  const { data: wallet, isLoading: isWalletLoading } = useDoc<DriverWallet>(walletRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  if (isUserLoading || isWalletLoading || areTransactionsLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }
  
  const filteredTransactions = transactions?.filter(tx => tx.id !== '_init') || [];

  return (
    <div className="bg-background-dark text-white font-display antialiased overflow-x-hidden min-h-screen">
      {/* Top App Bar */}
      <header className="sticky top-0 z-50 bg-background-dark/95 backdrop-blur-sm transition-colors duration-300">
        <div className="flex items-center justify-between px-4 py-4">
          <h2 className="text-xl font-bold tracking-tight">My Wallet</h2>
          <button className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors">
            <Settings />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex flex-col w-full max-w-md mx-auto">
        {/* Balance Card */}
        <section className="flex flex-col items-center pt-4 pb-8 px-4 text-center">
          <div className="inline-flex items-center gap-2 mb-1 group cursor-pointer select-none">
            <span className="text-sm font-medium uppercase tracking-wider text-[#cb9090]">Total Balance</span>
          </div>
          <h1 className="text-[42px] font-bold leading-none tracking-tight mb-2">₣{wallet?.balance?.toFixed(2) || '0.00'}</h1>
          <p className="text-xs text-gray-400 bg-white/5 px-3 py-1 rounded-full">
            Last payout: 2h ago
          </p>
        </section>

        {/* Quick Actions */}
        <section className="px-4 space-y-3 mb-8">
          <Button className="w-full h-14 bg-primary hover:bg-red-600 active:bg-red-700 text-white text-lg font-bold rounded-xl shadow-lg shadow-primary/20 flex items-center justify-center gap-2 transition-all transform active:scale-[0.98]">
            <Wallet />
            <span>Instant Cashout</span>
          </Button>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" className="h-12 bg-[#492222] hover:bg-[#5a2a2a] text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors border-transparent">
              <Calendar className="text-[20px]" />
              Weekly Payout
            </Button>
            <Button variant="secondary" className="h-12 bg-[#492222] hover:bg-[#5a2a2a] text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors border-transparent">
              <Banknote className="text-[20px]" />
              Bank Settings
            </Button>
          </div>
        </section>

        {/* Earnings Analytics Widget */}
        <section className="px-4 mb-6">
            <div className="bg-surface-dark p-5 rounded-2xl shadow-sm border border-white/5">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-lg">Weekly Analytics</h3>
                    <span className="text-xs font-medium text-green-500 bg-green-500/10 px-2 py-1 rounded">+12% vs last wk</span>
                </div>
                <div className="flex items-end justify-between h-32 gap-2">
                    {earningsData.map(({ day, earnings }, index) => (
                        <div key={day} className="flex flex-col items-center gap-2 flex-1 group">
                            <div className={cn("w-full rounded-t-sm transition-all relative overflow-hidden", day === 'Fri' ? 'bg-primary shadow-[0_0_15px_rgba(242,13,13,0.4)]' : 'bg-white/10 group-hover:bg-primary/50')} style={{ height: `${earnings}%` }}></div>
                            <span className={cn("text-[10px] font-mono", day === 'Fri' ? 'font-bold text-primary' : 'text-gray-400')}>{day}</span>
                        </div>
                    ))}
                </div>
            </div>
        </section>

        {/* Recent Activity List */}
        <section className="px-4 flex-1">
            <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-lg">Recent Activity</h3>
                <button className="text-sm text-primary font-semibold">See All</button>
            </div>
            <div className="flex flex-col space-y-4">
                {filteredTransactions.length > 0 ? (
                    filteredTransactions.map(tx => <TransactionRow key={tx.id} tx={tx} />)
                ) : (
                    <p className="text-center text-gray-500 py-8">No recent transactions.</p>
                )}
            </div>
        </section>
        <div className="py-8 text-center">
            <a className="text-sm text-gray-400 hover:text-primary transition-colors underline decoration-dotted" href="#">Need help with a payment?</a>
        </div>
      </main>

      {/* Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#1a0c0c] border-t border-white/5 h-[84px] px-6 pb-4 pt-2 flex items-center justify-around z-50">
        <Link className="flex flex-col items-center gap-1 w-16 group text-gray-400 hover:text-white transition-colors" href="/driver/dashboard">
          <Home className="group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-medium">Home</span>
        </Link>
        <Link className="flex flex-col items-center gap-1 w-16 group text-primary relative" href="/driver/wallet">
          <div className="absolute -top-10 bg-primary/20 w-12 h-12 rounded-full blur-xl"></div>
          <Wallet className="fill-current" />
          <span className="text-[10px] font-bold">Wallet</span>
        </Link>
        <Link className="flex flex-col items-center gap-1 w-16 group text-gray-400 hover:text-white transition-colors" href="#">
          <Car className="group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-medium">Trips</span>
        </Link>
        <Link className="flex flex-col items-center gap-1 w-16 group text-gray-400 hover:text-white transition-colors" href="#">
          <User className="group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-medium">Profile</span>
        </Link>
      </nav>
      {/* Invisible spacer for bottom nav */}
      <div className="h-[84px]"></div>
    </div>
  );
}
