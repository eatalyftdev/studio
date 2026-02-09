
'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit, where, writeBatch, serverTimestamp, increment, onSnapshot } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Settings, TrendingUp, Send, QrCode, ArrowDownToLine, PlusCircle, Car, Utensils, Wallet, User, CheckCircle2, Clock, XCircle, Star, Sparkles, Receipt, Bell, ShieldCheck, ArrowUpRight, ArrowDownLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { format, isToday } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Order } from '@/lib/types';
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
import { processPayment } from '@/ai/flows/payment-flow';
import { cn } from '@/lib/utils';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import BottomNav from '@/components/bottom-nav';
import { Badge } from '@/components/ui/badge';

type UserProfile = {
  wallet: {
    balance: number;
    points: number;
  };
  displayName?: string;
  photoURL?: string;
  phoneNumber?: string;
};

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

type LoyaltyConfig = {
    accrualRate: number;
    redemptionRate: number;
    minRedemption: number;
    pointsName: string;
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

const TransactionRow = ({ tx }: { tx: Transaction }) => {
    const getIcon = () => {
        if (tx.method === 'admin') return <ShieldCheck className="size-5" />;
        if (tx.type === 'debit' || tx.type === 'payment') return <ArrowUpRight className="size-5" />;
        return <ArrowDownLeft className="size-5" />;
    };

    const formatDate = (date: any) => {
        if (!date) return 'N/A';
        const d = date.toDate ? date.toDate() : (date.seconds ? new Date(date.seconds * 1000) : new Date(date));
        return isNaN(d.getTime()) ? 'N/A' : format(d, 'MMM d, p');
    };

    return (
        <div className="flex items-center justify-between p-4 border-b border-border/50 hover:bg-secondary/20 transition-colors last:border-b-0 group">
            <div className="flex items-center gap-4">
                <div className={cn(
                    "size-10 rounded-xl flex items-center justify-center border transition-transform group-hover:scale-110",
                    tx.method === 'admin' ? "bg-amber-500/10 text-amber-500 border-amber-500/20" :
                    (tx.type === 'debit' || tx.type === 'payment') ? "bg-red-500/10 text-red-500 border-red-500/20" : "bg-green-500/10 text-green-500 border-green-500/20"
                )}>
                    {getIcon()}
                </div>
                <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-3">
                        <p className="font-black text-xs uppercase tracking-tight text-foreground truncate max-w-[120px]">
                            {tx.serviceType || tx.type}
                        </p>
                        <StatusBadge status={tx.status} />
                    </div>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60 truncate max-w-[150px]">
                        {tx.details || (tx.type === 'debit' ? 'Payment Settlement' : 'Wallet Credit')}
                    </p>
                    <p className="text-[9px] font-medium text-muted-foreground uppercase tracking-tighter mt-0.5 opacity-40">
                        {formatDate(tx.transactionDate)} • Ref: {tx.id.substring(0,8).toUpperCase()}
                    </p>
                </div>
            </div>
            <div className="flex items-center gap-4">
                <div className="text-right">
                    <p className={cn("font-black text-base leading-none", (tx.type === 'credit' || tx.type === 'redemption') ? 'text-green-500' : 'text-foreground')}>
                        {(tx.type === 'credit' || tx.type === 'redemption') ? '+' : '-'}₣{tx.amount.toLocaleString()}
                    </p>
                    <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-50">{tx.method || 'Platform'}</p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
        </div>
    );
};

export default function WalletPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRedeeming, setIsRedeeming] = useState(false);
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

  const loyaltyConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/loyalty', 'config');
  }, [firestore]);

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'users', user.uid, 'transactions'), orderBy('transactionDate', 'desc'), limit(10));
  }, [firestore, user]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<UserProfile['wallet']>(walletRef);
  const { data: loyaltyConfig, isLoading: isLoyaltyLoading } = useDoc<LoyaltyConfig>(loyaltyConfigRef);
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
        const result = await processPayment({
            userId: user.uid,
            payer: data.phoneNumber,
            amount: data.amount,
            service: data.service,
            serviceType: 'Wallet Top-Up',
            details: `Manual Wallet Top-Up via ${data.service}`
        });

        if (result.success && result.transactionId) {
            toast({
                title: 'Top-Up Initiated',
                description: `Check your phone to approve the ₣${data.amount} transaction.`,
            });
            form.reset({ amount: 0, phoneNumber: user.phoneNumber || '', service: 'MTN' });

            // CRITICAL: Silent handshake listener for real-time balance sync
            const txRef = doc(firestore, 'transactions', result.transactionId);
            const unsubscribe = onSnapshot(txRef, 
                (snap) => {
                    if (snap.exists()) {
                        const txData = snap.data();
                        if (txData?.status === 'completed') {
                            toast({ title: "Balance Synchronized", description: "Your wallet has been credited successfully." });
                            unsubscribe();
                        } else if (txData?.status === 'failed') {
                            unsubscribe();
                        }
                    }
                },
                (error) => {
                    // Handshake handler: catch and ignore permission errors during initial wait
                    console.debug("FCM: Top-up handshake wait...");
                }
            );
        } else {
             toast({
                title: 'Top-Up Failed',
                description: result.error || 'Gateway error.',
                variant: 'destructive',
            });
        }

    } catch (error: any) {
        toast({
            title: 'Error',
            description: error.message || 'Payment processing failed.',
            variant: 'destructive',
        });
    } finally {
        setIsProcessing(false);
    }
  };

  const handleRedeemStars = async () => {
    if (!user || !firestore || !walletData || !loyaltyConfig) return;
    
    const { redemptionRate, minRedemption, pointsName } = loyaltyConfig;
    
    if (walletData.points < minRedemption) {
        toast({ 
            variant: "destructive", 
            title: "Threshold Not Met", 
            description: `You need at least ${minRedemption} ${pointsName} to convert.` 
        });
        return;
    }
    
    setIsRedeeming(true);
    const starBalance = walletData.points;
    const moneyValue = Math.floor(starBalance / redemptionRate); 
    const starsToDeduct = moneyValue * redemptionRate;

    if (moneyValue <= 0) {
        toast({ variant: "destructive", title: "Conversion Too Small", description: `You need more ${pointsName} for at least 1₣.` });
        setIsRedeeming(false);
        return;
    }

    const batch = writeBatch(firestore);
    const userRef = doc(firestore, 'users', user.uid);
    const wRef = doc(firestore, 'wallets', user.uid);
    const txRef = doc(collection(firestore, 'users', user.uid, 'transactions'));

    try {
        batch.update(wRef, {
            balance: increment(moneyValue),
            points: increment(-starsToDeduct),
            updatedAt: serverTimestamp()
        });

        batch.update(userRef, {
            'wallet.balance': increment(moneyValue),
            'wallet.points': increment(-starsToDeduct)
        });

        batch.set(txRef, {
            id: txRef.id,
            userId: user.uid,
            amount: moneyValue,
            type: 'redemption',
            status: 'completed',
            details: `${pointsName} Redemption (${starsToDeduct} ${pointsName})`,
            transactionDate: serverTimestamp(),
        });

        await batch.commit();
        toast({
            title: "Redemption Successful",
            description: `Converted ${starsToDeduct} ${pointsName} to ₣${moneyValue}.`,
        });
    } catch (error: any) {
        toast({
            variant: "destructive",
            title: "Redemption Failed",
            description: error.message
        });
    } finally {
        setIsRedeeming(false);
    }
  };


  if (isUserLoading || isWalletLoading || isLoyaltyLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  const redRate = loyaltyConfig?.redemptionRate || 100;
  const pName = loyaltyConfig?.pointsName || 'Stars';

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 flex items-center justify-between p-4 pb-2 bg-background/90 backdrop-blur-md border-b border-border/50">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <h2 className="text-lg font-black uppercase tracking-tighter flex-1 text-center">EATALYFT Pay</h2>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="icon" className="rounded-full relative">
                <Link href="/notifications">
                    <Bell className="size-5" />
                    {hasUnread && (
                        <span className="absolute top-2 right-2 size-2 bg-primary rounded-full border-2 border-background animate-pulse"></span>
                    )}
                </Link>
            </Button>
            <Button variant="ghost" size="icon" className="rounded-full">
                <Settings className="size-5" />
            </Button>
          </div>
      </header>

      <main className="flex-1 overflow-y-auto no-scrollbar pb-32">
        <div className="relative flex flex-col items-center pt-8 pb-10 px-4">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-primary/10 rounded-full blur-[80px] -z-10 pointer-events-none"></div>
            <span className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.3em] mb-2 opacity-60">Available Balance</span>
            <h1 className="tracking-tighter text-5xl font-black leading-tight text-primary">₣{walletData?.balance?.toFixed(2) ?? '0.00'}</h1>
            <div className="flex items-center gap-2 mt-4 bg-green-500/10 px-3 py-1 rounded-full border border-green-500/20">
                <TrendingUp className="text-green-500 h-3.5 w-3.5" />
                <span className="text-green-500 text-[10px] font-black uppercase tracking-widest">+2.5% this week</span>
            </div>
        </div>

        {/* Loyalty Stars Section */}
        <section className="px-5 mb-8">
            <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-3xl p-6 shadow-xl shadow-amber-500/20 relative overflow-hidden group">
                <div className="absolute -right-4 -top-4 opacity-20 group-hover:scale-110 transition-transform duration-700">
                    <Sparkles size={120} className="text-white" />
                </div>
                <div className="relative z-10">
                    <div className="flex items-center gap-2 mb-4">
                        <div className="p-2 rounded-xl bg-white/20 backdrop-blur-sm">
                            <Star className="text-white fill-current size-5" />
                        </div>
                        <h3 className="text-white font-black uppercase tracking-widest text-xs">Loyalty Rewards</h3>
                    </div>
                    <div className="flex justify-between items-end">
                        <div>
                            <p className="text-white/80 text-[10px] font-bold uppercase tracking-[0.2em]">{pName} Balance</p>
                            <h4 className="text-white text-4xl font-black tracking-tighter">{walletData?.points?.toLocaleString() || 0}</h4>
                        </div>
                        <Button 
                            onClick={handleRedeemStars}
                            disabled={isRedeeming || (walletData?.points || 0) < (loyaltyConfig?.minRedemption || 100)}
                            className="bg-white text-orange-600 hover:bg-white/90 font-black uppercase tracking-widest text-[10px] h-10 px-6 rounded-xl shadow-lg"
                        >
                            {isRedeeming ? '...' : 'Redeem Now'}
                        </Button>
                    </div>
                    <div className="mt-4 pt-4 border-t border-white/10 flex justify-between items-center">
                        <p className="text-white/60 text-[9px] font-bold uppercase tracking-widest">Ratio: {redRate} {pName} = ₣1</p>
                        <p className="text-white font-black text-[10px] uppercase tracking-widest">
                            Value: ₣{Math.floor((walletData?.points || 0) / redRate).toLocaleString()}
                        </p>
                    </div>
                </div>
            </div>
        </section>

        <section className="px-5 mb-8">
            <div className="grid grid-cols-3 gap-4">
                <button className="group flex flex-col items-center gap-3">
                    <div className="size-14 rounded-2xl bg-card flex items-center justify-center shadow-md group-active:scale-95 transition-all border border-border/50 hover:border-primary/30">
                        <Send className="text-primary h-6 w-6 group-hover:scale-110 transition-transform" />
                    </div>
                    <span className="text-muted-foreground text-[10px] font-black uppercase tracking-widest">Send</span>
                </button>
                <button className="group flex flex-col items-center gap-3">
                    <div className="size-14 rounded-2xl bg-card flex items-center justify-center shadow-md group-active:scale-95 transition-all border border-border/50 hover:border-primary/30">
                        <ArrowDownToLine className="text-primary h-6 w-6 group-hover:scale-110 transition-transform" />
                    </div>
                    <span className="text-muted-foreground text-[10px] font-black uppercase tracking-widest">Request</span>
                </button>
                <button className="group flex flex-col items-center gap-3">
                    <div className="size-14 rounded-2xl bg-card flex items-center justify-center shadow-md group-active:scale-95 transition-all border border-border/50 hover:border-primary/30">
                        <QrCode className="text-primary h-6 w-6 group-hover:scale-110 transition-transform" />
                    </div>
                    <span className="text-muted-foreground text-[10px] font-black uppercase tracking-widest">Scan</span>
                </button>
            </div>
        </section>
        
        <div className="h-px bg-border/50 w-full mb-8"></div>

        <section className="px-5 mb-10">
            <div className="flex items-center justify-between mb-4 px-1">
                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">Express Top-Up</h3>
            </div>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="bg-card rounded-3xl p-6 shadow-xl border border-border/50 space-y-5">
                    <FormField control={form.control} name="amount" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Amount (₣)</FormLabel>
                            <FormControl>
                                <Input className="w-full bg-secondary/50 border-none rounded-2xl py-4 h-14 font-black text-2xl focus:ring-1 focus:ring-primary shadow-inner" type="number" {...field}/>
                            </FormControl>
                            <FormMessage className="text-[10px] font-bold" />
                         </FormItem>
                    )} />
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">MoMo / Orange Number</FormLabel>
                            <FormControl>
                                <Input className="w-full bg-secondary/50 border-none rounded-2xl py-4 h-14 font-bold text-base focus:ring-1 focus:ring-primary shadow-inner" type="tel" {...field} />
                            </FormControl>
                            <FormMessage className="text-[10px] font-bold" />
                         </FormItem>
                    )} />
                     <FormField control={form.control} name="service" render={({ field }) => (
                         <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Provider</FormLabel>
                            <FormControl>
                                <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-2 gap-3">
                                    <Label className="flex items-center gap-3 p-4 rounded-2xl border-2 bg-secondary/30 has-[:checked]:border-primary has-[:checked]:bg-primary/5 cursor-pointer transition-all">
                                         <RadioGroupItem value="MTN" />
                                         <Image src="/logos/mtn.svg" alt="MTN" width={24} height={24} />
                                         <span className="font-black text-xs uppercase tracking-widest">MTN</span>
                                    </Label>
                                    <Label className="flex items-center gap-3 p-4 rounded-2xl border-2 bg-secondary/30 has-[:checked]:border-primary has-[:checked]:bg-primary/5 cursor-pointer transition-all">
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
                        {isProcessing ? 'AUTHORIZING...' : 'INITIATE TOP-UP'}
                    </Button>
                </form>
            </Form>
        </section>

        <section className="px-5 pb-10">
            <div className="flex items-center justify-between mb-6 px-1">
                <h3 className="text-sm font-black uppercase tracking-[0.2em] text-muted-foreground">Financial Ledger</h3>
                <Link href="/profile/history" className="text-[10px] font-black text-primary uppercase tracking-widest hover:underline">Full Audit</Link>
            </div>
            <div className="bg-card rounded-[2rem] border border-border/50 shadow-sm overflow-hidden divide-y divide-border/50">
                 {areTransactionsLoading && (
                    <div className="p-8 text-center">
                        <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground animate-pulse">Synchronizing Ledger...</p>
                    </div>
                 )}
                 {transactions && transactions.filter(t => t.id !== '_init').map(tx => (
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
