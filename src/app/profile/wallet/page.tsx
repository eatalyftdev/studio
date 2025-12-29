
'use client';

import React, { useState } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit, where } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Settings, TrendingUp, Send, QrCode, ArrowDownToLine, PlusCircle, ChevronDown, Car, Utensils, Wallet, User } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import BottomNav from '@/components/bottom-nav';
import { Input } from '@/components/ui/input';
import Image from 'next/image';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { processPayment } from '@/ai/flows/payment-flow';


type UserProfile = {
  wallet: {
    balance: number;
  };
  displayName?: string;
  photoURL?: string;
  phoneNumber?: string;
};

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
];

const topUpSchema = z.object({
    amount: z.coerce.number().min(100, "Minimum top-up is ₣100."),
    phoneNumber: z.string().min(9, "Please enter a valid 9-digit phone number."),
    service: z.enum(['MTN', 'ORANGE'], { required_error: "Please select a payment service."})
});

type TopUpFormValue = z.infer<typeof topUpSchema>;

export default function WalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isProcessing, setIsProcessing] = useState(false);

  // Using the new /wallets/{uid} path
  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    // Query the global transactions collection for this user's transactions
    return query(collection(firestore, 'transactions'), where('userId', '==', user.uid), orderBy('transactionDate', 'desc'), limit(4));
  }, [firestore, user]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<UserProfile['wallet']>(walletRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  const form = useForm<TopUpFormValue>({
    resolver: zodResolver(topUpSchema),
    defaultValues: {
        amount: 5000,
        phoneNumber: user?.phoneNumber || '',
        service: 'MTN'
    }
  });

  const onSubmit = async (data: TopUpFormValue) => {
    if (!user) return;
    setIsProcessing(true);
    try {
        const result = await processPayment({
            userId: user.uid,
            payer: data.phoneNumber,
            amount: data.amount,
            service: data.service,
        });

        if (result.success) {
            toast({
                title: 'Top-Up Initiated',
                description: `Please approve the payment of ₣${data.amount} on your phone.`,
            });
            form.reset();
        } else {
             toast({
                title: 'Top-Up Failed',
                description: result.error || 'An unknown error occurred.',
                variant: 'destructive',
            });
        }

    } catch (error: any) {
        toast({
            title: 'Error',
            description: error.message || 'Could not process payment.',
            variant: 'destructive',
        });
    } finally {
        setIsProcessing(false);
    }
  };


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
                <h3 className="text-lg font-bold">Top Up with MeSomb</h3>
            </div>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="bg-card rounded-2xl p-5 shadow-sm border border-border space-y-4">
                    <FormField control={form.control} name="amount" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-xs uppercase font-bold text-muted-foreground">Amount</FormLabel>
                            <FormControl>
                                <Input className="w-full bg-secondary border-none rounded-xl py-3 pt-2 pb-2 px-3 font-bold text-lg focus:ring-1 focus:ring-primary h-auto" type="number" {...field}/>
                            </FormControl>
                            <FormMessage />
                         </FormItem>
                    )} />
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-xs uppercase font-bold text-muted-foreground">Phone Number</FormLabel>
                            <FormControl>
                                <Input className="w-full bg-secondary border-none rounded-xl py-3 px-3 font-medium text-base focus:ring-1 focus:ring-primary h-auto" type="tel" {...field} />
                            </FormControl>
                            <FormMessage />
                         </FormItem>
                    )} />
                     <FormField control={form.control} name="service" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-xs uppercase font-bold text-muted-foreground">Provider</FormLabel>
                            <FormControl>
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-2 gap-3">
                                    <Label className="flex items-center gap-3 p-3 rounded-xl border-2 bg-secondary has-[:checked]:border-primary cursor-pointer">
                                         <RadioGroupItem value="MTN" />
                                         <Image src="/logos/mtn.svg" alt="MTN" width={24} height={24} />
                                         <span className="font-bold">MTN</span>
                                    </Label>
                                    <Label className="flex items-center gap-3 p-3 rounded-xl border-2 bg-secondary has-[:checked]:border-primary cursor-pointer">
                                         <RadioGroupItem value="ORANGE" />
                                         <Image src="/logos/orange.svg" alt="Orange" width={24} height={24} />
                                          <span className="font-bold">Orange</span>
                                    </Label>
                                </RadioGroup>
                            </FormControl>
                            <FormMessage />
                         </FormItem>
                    )} />
                    <Button type="submit" disabled={isProcessing} className="w-full mt-5 h-auto py-4 rounded-xl text-base font-bold gap-2 group shadow-lg shadow-primary/20">
                        <PlusCircle className="h-5 w-5" />
                        {isProcessing ? 'Processing...' : 'Confirm Top Up'}
                    </Button>
                </form>
            </Form>
        </section>

        <section className="px-5">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold">Recent Activity</h3>
                <Link href="/profile/history" className="text-primary text-sm font-semibold">See All</Link>
            </div>
            <div className="space-y-4">
                 {areTransactionsLoading && <p className="text-center text-muted-foreground py-4">Loading transactions...</p>}
                 {transactions && transactions.map(tx => (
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
