'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit, addDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Settings, TrendingUp, Send, QrCode, ArrowDownToLine, PlusCircle, Wallet, CheckCircle2, Clock, XCircle, Star, Sparkles, Receipt, Bell, ShieldCheck, ArrowUpRight, ArrowDownLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { Input } from '@/components/ui/input';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import BottomNav from '@/components/bottom-nav';
import { Badge } from '@/components/ui/badge';

type Transaction = {
    id: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit' | 'redemption';
    status: 'pending' | 'completed' | 'failed';
    transactionDate: any;
    details?: string;
    serviceType?: string;
    method?: string;
};

const topUpSchema = z.object({
    amount: z.coerce.number().min(100, "Minimum top-up is ₣100."),
    phoneNumber: z.string().min(9, "Please enter a valid 9-digit phone number."),
    service: z.enum(['MTN', 'ORANGE'], { required_error: "Please select a payment service."})
});

type TopUpFormValue = z.infer<typeof topUpSchema>;

const StatusBadge = ({ status }: { status: Transaction['status'] }) => {
    const config = {
        completed: { color: "text-green-500 border-green-500/20 bg-green-500/5", icon: CheckCircle2 },
        pending: { color: "text-orange-500 border-orange-500/20 bg-orange-500/5", icon: Clock },
        failed: { color: "text-destructive border-destructive/20 bg-destructive/5", icon: XCircle },
    };
    const { color, icon: Icon } = config[status] || config.pending;

    return (
        <Badge variant="outline" className={cn("h-5 text-[8px] font-black uppercase tracking-widest px-1.5 gap-1 border", color)}>
            <Icon size={10} />
            {status}
        </Badge>
    );
};

export default function WalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isProcessing, setIsProcessing] = useState(false);
  const { activities } = useUserNotifications(user?.uid);
  const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

  useEffect(() => {
    const stored = localStorage.getItem('user_last_read_notif') || '0';
    setLastReadTimestamp(parseInt(stored));
  }, []);

  const hasUnread = useMemo(() => {
    return activities.some(a => a.timestamp.getTime() > lastReadTimestamp);
  }, [activities, lastReadTimestamp]);

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'transactions'), where('userId', '==', user.uid), orderBy('transactionDate', 'desc'), limit(10));
  }, [firestore, user]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<any>(walletRef);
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
    if (!user || !firestore) return;
    setIsProcessing(true);
    try {
        // 1. Create a Payment Request Document (Client has create permission)
        const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
            userId: user.uid,
            amount: data.amount,
            type: "TOPUP",
            status: "PENDING",
            reference: `EATA_${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
            details: "Manual Wallet Top-Up",
            createdAt: serverTimestamp()
        });

        // 2. Call the Next.js API to trigger MeSomb
        const response = await fetch('/api/payments/initiate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                paymentRequestId: requestRef.id,
                phoneNumber: data.phoneNumber,
                service: data.service
            })
        });

        const result = await response.json();

        if (response.ok) {
            toast({
                title: 'USSD Initialized',
                description: `Check your phone to authorize the ₣${data.amount} payment.`,
            });
            
            // Listen for the status change on the payment request node
            const unsubscribe = onSnapshot(requestRef, (snap) => {
                const pData = snap.data();
                if (pData?.status === 'SUCCESS') {
                    toast({ title: "Success", description: "Your balance has been updated." });
                    unsubscribe();
                } else if (pData?.status === 'FAILED') {
                    toast({ variant: 'destructive', title: "Payment Failed", description: pData.failureReason });
                    unsubscribe();
                }
            });
        } else {
            throw new Error(result.error || "Gateway connection failed.");
        }

    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: error.message });
    } finally {
        setIsProcessing(false);
    }
  };

  if (isUserLoading || isWalletLoading) return <LoadingSpinner />;

  return (
    <div className="flex min-h-screen flex-col bg-background max-w-md mx-auto w-full border-x shadow-2xl">
      <header className="sticky top-0 z-40 flex items-center justify-between p-4 pb-2 bg-background/90 backdrop-blur-md border-b border-border/50">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <h2 className="text-lg font-black uppercase tracking-tighter flex-1 text-center">EATALYFT Pay</h2>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="icon" className="rounded-full relative">
                <Link href="/notifications">
                    <Bell className="size-5" />
                    {hasUnread && <span className="absolute top-2 right-2 size-2 bg-primary rounded-full border-2 border-background animate-pulse"></span>}
                </Link>
            </Button>
          </div>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-32">
        <div className="relative flex flex-col items-center pt-8 pb-10 px-4">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/10 rounded-full blur-[80px] -z-10 pointer-events-none"></div>
            <span className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.3em] mb-2 opacity-60">Settlement Pool</span>
            <h1 className="tracking-tighter text-5xl font-black leading-tight text-primary">₣{walletData?.balance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}</h1>
        </div>

        <section className="px-5 mb-10">
            <div className="flex items-center justify-between mb-4 px-1">
                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">Digital Top-Up</h3>
            </div>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="bg-card rounded-3xl p-6 shadow-xl border border-border/50 space-y-5">
                    <FormField control={form.control} name="amount" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Amount (₣)</FormLabel>
                            <FormControl>
                                <Input className="w-full bg-secondary/50 border-none rounded-2xl py-4 h-14 font-black text-2xl focus:ring-1 focus:ring-primary shadow-inner" type="number" {...field}/>
                            </FormControl>
                            <FormMessage />
                         </FormItem>
                    )} />
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Payment Number</FormLabel>
                            <FormControl>
                                <Input className="w-full bg-secondary/50 border-none rounded-2xl py-4 h-14 font-bold text-base focus:ring-1 focus:ring-primary shadow-inner" type="tel" {...field} />
                            </FormControl>
                            <FormMessage />
                         </FormItem>
                    )} />
                     <FormField control={form.control} name="service" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Service Provider</FormLabel>
                            <FormControl>
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-2 gap-3">
                                    <Label className={cn("flex items-center gap-3 p-4 rounded-2xl border-2 bg-secondary/30 has-[:checked]:border-primary has-[:checked]:bg-primary/5 cursor-pointer transition-all", field.value === 'MTN' ? "border-primary bg-primary/5" : "border-transparent")}>
                                         <RadioGroupItem value="MTN" />
                                         <Image src="/logos/mtn.svg" alt="MTN" width={24} height={24} />
                                         <span className="font-black text-xs uppercase tracking-widest">MTN</span>
                                    </Label>
                                    <Label className={cn("flex items-center gap-3 p-4 rounded-2xl border-2 bg-secondary/30 has-[:checked]:border-primary has-[:checked]:bg-primary/5 cursor-pointer transition-all", field.value === 'ORANGE' ? "border-primary bg-primary/5" : "border-transparent")}>
                                         <RadioGroupItem value="ORANGE" />
                                         <Image src="/logos/orange.svg" alt="Orange" width={24} height={24} />
                                          <span className="font-black text-xs uppercase tracking-widest">Orange</span>
                                    </Label>
                                </RadioGroup>
                            </FormControl>
                            <FormMessage />
                         </FormItem>
                    )} />
                    <Button type="submit" disabled={isProcessing} className="w-full mt-6 h-16 rounded-2xl text-base font-black uppercase tracking-[0.2em] gap-3 group shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                        <PlusCircle className="h-6 w-6 group-hover:rotate-90 transition-transform" />
                        {isProcessing ? 'SYNCHRONIZING...' : 'AUTHORIZE USSD'}
                    </Button>
                </form>
            </Form>
        </section>

        <section className="px-5 pb-10">
            <h3 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground mb-6 ml-1">Ledger History</h3>
            <div className="bg-card rounded-[2rem] border border-border/50 shadow-sm overflow-hidden divide-y divide-border/50">
                 {transactions?.filter(t => t.id !== '_init').map(tx => (
                     <TransactionRow key={tx.id} tx={tx} />
                 ))}
                 {!areTransactionsLoading && transactions?.filter(t => t.id !== '_init').length === 0 && (
                    <div className="text-center py-16 flex flex-col items-center gap-3 opacity-30">
                        <Receipt size={32} />
                        <p className="text-[10px] font-black uppercase tracking-[0.3em]">No activity recorded</p>
                    </div>
                 )}
            </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

function TransactionRow({ tx }: { tx: Transaction }) {
    const isCredit = tx.type === 'credit' || tx.type === 'redemption';
    const formatDate = (date: any) => {
        if (!date) return 'N/A';
        const d = date.toDate ? date.toDate() : (date.seconds ? new Date(date.seconds * 1000) : new Date(date));
        return format(d, 'MMM d, p');
    };

    return (
        <div className="flex items-center justify-between p-4 hover:bg-secondary/20 transition-colors">
            <div className="flex items-center gap-4">
                <div className={cn(
                    "size-10 rounded-xl flex items-center justify-center border",
                    isCredit ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-red-500/10 text-red-500 border-red-500/20"
                )}>
                    {isCredit ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                </div>
                <div className="flex flex-col">
                    <span className="font-black text-xs uppercase tracking-tight">{tx.serviceType || tx.type}</span>
                    <span className="text-[9px] font-bold text-muted-foreground uppercase">{formatDate(tx.transactionDate)}</span>
                </div>
            </div>
            <div className="text-right">
                <p className={cn("font-black text-sm", isCredit ? "text-green-500" : "text-foreground")}>
                    {isCredit ? '+' : '-'}₣{tx.amount.toLocaleString()}
                </p>
                <StatusBadge status={tx.status} />
            </div>
        </div>
    );
}
