
'use client';

import React, { useEffect } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { DollarSign, Banknote, Receipt, ArrowRight } from 'lucide-react';
import { format } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

type VendorProfile = {
  walletBalance: number;
};

type Transaction = {
    id: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit' | 'payout';
    status: 'pending' | 'completed' | 'failed';
    transactionDate: { toDate: () => Date };
    serviceType: string;
    details?: string;
};

const TransactionRow = ({ tx }: { tx: Transaction }) => {
    const isCredit = tx.type === 'credit';
    return (
        <div className="flex items-center justify-between py-3 border-b last:border-b-0">
            <div className="flex items-center gap-4">
                <div className={`size-10 rounded-lg flex items-center justify-center ${isCredit ? 'bg-green-500/10 text-green-500' : 'bg-destructive/10 text-destructive'}`}>
                    {tx.type === 'payout' ? <Banknote/> : <Receipt />}
                </div>
                <div>
                    <h4 className="font-bold text-sm">{tx.details || `${tx.type} - ${tx.serviceType}`}</h4>
                    <p className="text-muted-foreground text-xs mt-0.5">
                        {tx.transactionDate ? format(tx.transactionDate.toDate(), 'PPP, p') : 'Just now'}
                    </p>
                </div>
            </div>
            <span className={`font-bold text-sm ${isCredit ? 'text-green-500' : ''}`}>
                {isCredit ? '+' : '-'}₣{tx.amount.toFixed(2)}
            </span>
        </div>
    )
}

export default function VendorWalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/vendor/login');
    }
  }, [user, isUserLoading, router]);

  const vendorRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `vendors/${user.uid}`);
  }, [firestore, user]);
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `vendors/${user.uid}/transactions`), orderBy('transactionDate', 'desc'));
  }, [firestore, user]);

  const { data: vendorProfile, isLoading: isProfileLoading } = useDoc<VendorProfile>(vendorRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  if (isUserLoading || isProfileLoading || areTransactionsLoading || !user) {
    return <LoadingSpinner />;
  }

  const filteredTransactions = transactions?.filter(tx => tx.id !== '_init') || [];

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <h2 className="text-3xl font-bold tracking-tight">My Wallet</h2>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Current Balance</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
            <div className="text-4xl font-bold">₣{vendorProfile?.walletBalance?.toFixed(2) ?? '0.00'}</div>
            <p className="text-xs text-muted-foreground">This is your current account balance.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>Request Payout</CardTitle>
            <CardDescription>Transfer funds from your wallet to your linked bank account.</CardDescription>
        </CardHeader>
         <CardContent>
            <Button onClick={() => router.push('/vendor/payouts')}>
                Go to Payouts <ArrowRight className="ml-2 h-4 w-4"/>
            </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
            <CardTitle>Transaction History</CardTitle>
            <CardDescription>A complete record of all movements in your wallet.</CardDescription>
        </CardHeader>
        <CardContent>
             {filteredTransactions.length > 0 ? (
                <div className="space-y-2">
                    {filteredTransactions.map(tx => <TransactionRow key={tx.id} tx={tx} />)}
                </div>
            ) : (
                <p className="text-center text-muted-foreground py-8">No transactions yet.</p>
            )}
        </CardContent>
      </Card>

    </div>
  );
}
