'use client';

import React, { useMemo, useState } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, HelpCircle, TrendingUp, Wallet, ArrowRight, Star, Bolt, Receipt, Car, Utensils, User } from 'lucide-react';
import Link from 'next/link';
import { format, isToday } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Order } from '@/lib/types';
import { VerifiedBadge } from '@/components/ui/verified-badge';

type AgentProfile = {
  walletBalance: number;
  photoUrl?: string;
  displayName?: string;
  isVerified?: boolean;
};

type Payout = {
    id: string;
    amount: number;
    status: 'Completed' | 'Pending' | 'Failed';
};

const TransactionRow = ({ tx }: { tx: Order }) => {
    
    const getIcon = (type: string) => {
        if(type?.includes('bonus')) return <Bolt className="h-5 w-5"/>;
        if(type?.includes('tip')) return <Star className="h-5 w-5"/>;
        if (tx.orderType === 'food') return <Utensils className="h-5 w-5"/>;
        if (tx.orderType === 'parcel') return <Receipt className="h-5 w-5"/>;
        return <Wallet className="h-5 w-5"/>;
    }

    return (
        <div className="flex items-center justify-between p-4 rounded-xl bg-surface-dark border border-white/5">
            <div className="flex items-center gap-4">
                <div className="flex items-center justify-center size-10 rounded-full bg-white/5 text-gray-400">
                    {getIcon(tx.details?.type || 'delivery')}
                </div>
                <div className="flex flex-col">
                    <p className="font-bold text-sm capitalize">{tx.details?.title || `${tx.orderType} Delivery #${tx.id.substring(0,6)}`}</p>
                    <p className="text-xs text-gray-400">{tx.createdAt ? format(tx.createdAt.toDate(), 'PPP, p') : 'Just now'}</p>
                </div>
            </div>
            <p className="font-bold text-sm text-green-500">+ ₣ {tx.totalAmount.toFixed(2)}</p>
        </div>
    );
};

export default function AgentWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const agentRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `agents/${user.uid}`);
  }, [firestore, user]);

  const ordersQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    // Corrected: Querying top-level food_orders
    return query(collection(firestore, 'food_orders'), where('agentId', '==', user.uid), where('status', '==', 'delivered'), orderBy('orderDate', 'desc'));
  }, [user, firestore]);
  
  const parcelsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    // Corrected: Querying top-level parcels
    return query(collection(firestore, 'parcels'), where('agentId', '==', user.uid), where('status', '==', 'delivered'), orderBy('createdAt', 'desc'));
  }, [user, firestore]);

  const payoutsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    // Corrected: Querying top-level payout_requests
    return query(collection(firestore, 'payout_requests'), where('userId', '==', user.uid), orderBy('requestedAt', 'desc'));
  }, [user, firestore]);

  const { data: agentProfile, isLoading: isProfileLoading } = useDoc<AgentProfile>(agentRef);
  const { data: foodOrders, isLoading: areOrdersLoading } = useCollection<Order>(ordersQuery);
  const { data: parcelOrders, isLoading: areParcelsLoading } = useCollection<Order>(parcelsQuery);
  const { data: payouts, isLoading: arePayoutsLoading } = useCollection<any>(payoutsQuery);

  const { availableForPayout, todaysEarnings } = useMemo(() => {
    const validFoodOrders = foodOrders?.filter(o => o.id !== '_init') || [];
    const validParcelOrders = parcelOrders?.filter(p => p.id !== '_init') || [];

    const totalRevenue = 
      validFoodOrders.reduce((acc, order) => acc + order.totalAmount, 0) +
      validParcelOrders.reduce((acc, parcel) => acc + (parcel as any).price, 0);

    const paidOut = payouts?.filter(p => p.status === 'paid').reduce((acc, p) => acc + p.amount, 0) || 0;
    
    const todaysFood = validFoodOrders.filter(o => o.orderDate && isToday(o.orderDate.toDate()));
    const todaysParcels = validParcelOrders.filter(p => (p as any).createdAt && isToday((p as any).createdAt.toDate()));
    
    const earningsToday = 
        todaysFood.reduce((acc, order) => acc + order.totalAmount, 0) +
        todaysParcels.reduce((acc, parcel) => acc + (parcel as any).price, 0);

    return {
      availableForPayout: totalRevenue - paidOut,
      todaysEarnings: earningsToday,
    };
  }, [foodOrders, parcelOrders, payouts]);
  
  const recentTransactions = useMemo(() => {
    const combined = [
        ...(foodOrders || []).map(o => ({ ...o, totalAmount: o.totalAmount, createdAt: o.orderDate, orderType: 'food' as const })),
        ...(parcelOrders || []).map(p => ({ ...p, totalAmount: (p as any).price, createdAt: (p as any).createdAt, orderType: 'parcel' as const }))
    ];
    return combined.sort((a, b) => (b.createdAt?.toDate()?.getTime() || 0) - (a.createdAt?.toDate()?.getTime() || 0)).slice(0, 5);
  }, [foodOrders, parcelOrders]);


  if (isUserLoading || isProfileLoading || areOrdersLoading || areParcelsLoading || arePayoutsLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  return (
    <div className="relative flex h-full min-h-screen w-full max-w-md mx-auto flex-col overflow-hidden pb-20 bg-background-dark">
        <header className="sticky top-0 z-20 flex items-center bg-background-dark/80 backdrop-blur-md p-4 pb-2 justify-between border-b border-white/5">
            <Link href="/agent/profile" className="relative">
                <Avatar className="size-10 shrink-0 border-2 border-primary">
                    <AvatarImage src={agentProfile?.photoUrl || user.photoURL || ''} />
                    <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
                </Avatar>
                 {agentProfile?.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1"/>}
            </Link>
            <h2 className="text-lg font-bold leading-tight tracking-tight flex-1 text-center pl-2">My Wallet</h2>
            <div className="flex items-center justify-end gap-2">
                <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 rounded-full">
                    <HelpCircle />
                </Button>
            </div>
        </header>

        <main className="flex-1">
            <div className="flex flex-col items-center justify-center pt-8 pb-6 relative overflow-hidden">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-primary/20 rounded-full blur-[60px] pointer-events-none"></div>
                <p className="text-gray-400 text-sm font-medium leading-normal mb-1 flex items-center gap-2">
                    Available Balance
                </p>
                <h1 className="text-5xl font-bold leading-tight tracking-tighter mb-6 relative z-10">₣ {availableForPayout.toFixed(2)}</h1>
                <Button onClick={() => router.push('/agent/payouts')} className="group flex cursor-pointer items-center justify-center overflow-hidden rounded-xl h-12 px-8 bg-primary text-white text-base font-bold leading-normal tracking-wide shadow-lg shadow-primary/30 active:scale-95 transition-all duration-200 w-[200px]">
                    <span className="mr-2">Withdraw Funds</span>
                    <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5" />
                </Button>
            </div>

            <div className="px-4 pb-6">
                <div className="flex gap-3 overflow-x-auto hide-scrollbar pb-2">
                    <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-2xl p-4 bg-surface-dark border border-white/5 shadow-sm">
                        <div className="flex items-center gap-2 mb-2">
                            <div className="p-1.5 rounded-full bg-green-500/10 text-green-500">
                                <TrendingUp className="text-[18px] h-5 w-5"/>
                            </div>
                            <p className="text-gray-400 text-xs font-medium uppercase tracking-wider">Today</p>
                        </div>
                        <p className="text-2xl font-bold tracking-tight">₣ {todaysEarnings.toFixed(2)}</p>
                    </div>
                    <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-2xl p-4 bg-surface-dark border border-white/5 shadow-sm">
                         <div className="flex items-center gap-2 mb-2">
                            <div className="p-1.5 rounded-full bg-orange-500/10 text-orange-500">
                                <Wallet className="text-[18px] h-5 w-5" />
                            </div>
                            <p className="text-gray-400 text-xs font-medium uppercase tracking-wider">Pending</p>
                        </div>
                        <p className="text-2xl font-bold tracking-tight">₣ 0.00</p>
                    </div>
                     <div className="flex min-w-[140px] flex-1 flex-col gap-1 rounded-2xl p-4 bg-surface-dark border border-white/5 shadow-sm">
                         <div className="flex items-center gap-2 mb-2">
                            <div className="p-1.5 rounded-full bg-primary/10 text-primary">
                                <Star className="text-[18px] h-5 w-5"/>
                            </div>
                            <p className="text-gray-400 text-xs font-medium uppercase tracking-wider">Incentives</p>
                        </div>
                        <p className="text-2xl font-bold tracking-tight">₣ 0.00</p>
                    </div>
                </div>
            </div>

            <div className="flex flex-col flex-1 px-4">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold">Recent Activity</h3>
                    <Link href="/agent/payouts" className="text-primary text-sm font-semibold hover:underline">View All</Link>
                </div>
                <div className="flex flex-col gap-3">
                     {areOrdersLoading || areParcelsLoading ? (
                        <p className="text-center text-gray-400 py-4">Loading transactions...</p>
                     ) : recentTransactions.length > 0 ? (
                        recentTransactions.map(tx => <TransactionRow key={tx.id} tx={tx as any} />)
                     ) : (
                        <p className="text-center text-gray-400 py-8">No recent activity.</p>
                     )}
                </div>
            </div>
        </main>
    </div>
  );
}
