'use client';

import { useUser, useDoc, useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import BottomNav from '@/components/bottom-nav';

type UserProfile = {
  walletBalance: number;
};

type Transaction = {
    id: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit';
    status: string;
    transactionDate: any;
    details?: string;
};

export default function WalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const userRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);
  
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/transactions`), orderBy('transactionDate', 'desc'));
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  if (isUserLoading || isProfileLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-secondary pb-24">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/profile">
              <ArrowLeft />
              <span className="sr-only">Back to Profile</span>
            </Link>
          </Button>
          <h1 className="text-lg font-bold ml-4">My Wallet</h1>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">
        <div className="container mx-auto max-w-2xl">
          <Card className="mb-6 bg-gradient-to-br from-primary to-primary/80 text-primary-foreground">
            <CardHeader>
              <CardDescription className="text-primary-foreground/80">Current Balance</CardDescription>
              <CardTitle className="text-5xl font-bold">
                ₣{userProfile?.walletBalance?.toFixed(2) ?? '0.00'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Button className="w-full bg-primary-foreground text-primary hover:bg-primary-foreground/90">
                <PlusCircle className="mr-2 h-5 w-5" />
                Add Money
              </Button>
            </CardContent>
          </Card>

          <h2 className="text-xl font-bold mb-4 font-headline">Transaction History</h2>
            <div className="space-y-4">
                {areTransactionsLoading && <p>Loading transactions...</p>}
                {transactions?.map((tx) => (
                    <Card key={tx.id} className="bg-background">
                        <CardContent className="p-4 flex justify-between items-center">
                           <div>
                            <p className="font-semibold capitalize">{tx.details || tx.type} - {tx.status}</p>
                            <p className="text-sm text-muted-foreground">
                                {tx.transactionDate ? format(tx.transactionDate.toDate(), 'PPP p') : ''}
                            </p>
                           </div>
                           <p className={`font-bold text-lg ${tx.type === 'credit' ? 'text-green-500' : 'text-red-500'}`}>
                            {tx.type === 'credit' ? '+' : '-'}₣{tx.amount.toFixed(2)}
                           </p>
                        </CardContent>
                    </Card>
                ))}
                {!areTransactionsLoading && transactions?.length === 0 && <p className="text-center text-muted-foreground mt-8">No transactions found.</p>}
            </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
