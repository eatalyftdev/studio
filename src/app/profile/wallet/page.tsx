
'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit, addDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Bell, Wallet, PlusCircle, Clock, CheckCircle2, XCircle, Star, Receipt, ArrowDownLeft, ArrowUpRight, Sparkles, Zap, ShieldCheck, Activity, Loader2, Smartphone } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { initiateRailwayPayment } from '@/lib/payment';

type Transaction = {
    id: string;
    userId: string;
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

  const hasUnread = useMemo(() => activities.some(a => a.timestamp.getTime() > lastReadTimestamp), [activities, lastReadTimestamp]);

  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
  const transactionsQuery = useMemoFirebase(() => (firestore && user) ? query(collection(firestore, 'users', user.uid, 'transactions'), orderBy('transactionDate', 'desc'), limit(15)) : null, [firestore, user]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<any>(walletRef);
  const { data: transactions, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);

  const form = useForm<TopUpFormValue>({
    resolver: zodResolver(topUpSchema),
    defaultValues: { amount: 5000, phoneNumber: user?.phoneNumber || '', service: 'MTN' }
  });

  const topUpAmount = form.watch('amount') || 0;
  const gatewayFee = Math.round(topUpAmount * 0.01);
  const totalPayable = topUpAmount + gatewayFee;

  const onSubmit = async (data: TopUpFormValue) => {
    if (!user || !firestore || isProcessing) return;
    setIsProcessing(true);
    try {
        const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
            userId: user.uid,
            amount: totalPayable, // Protocol: Charge total including fee
            netAmount: data.amount, // Credit the net amount
            gatewayFee: gatewayFee,
            type: "TOPUP",
            status: "PENDING",
            reference: `EATA_${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
            details: "Manual Wallet Top-Up",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });

        const response = await fetch('/api/payments/initiate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentRequestId: requestRef.id, phoneNumber: data.phoneNumber, service: data.service })
        });

        const result = await response.json();
        if (response.ok) {
            toast({ title: 'USSD Initialized', description: `Authorize the ₣${totalPayable.toLocaleString()} prompt on your handset.` });
            const unsub = onSnapshot(requestRef, (snap) => {
                const pData = snap.data();
                if (pData?.status === 'SUCCESS') {
                    toast({ title: "Settlement Confirmed" });
                    unsub();
                    setIsProcessing(false);
                } else if (pData?.status === 'FAILED') {
                    toast({ variant: 'destructive', title: "Payment Failed", description: pData.failureReason });
                    unsub();
                    setIsProcessing(false);
                }
            });
        } else {
            throw new Error(result.error);
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: 'Error', description: error.message });
        setIsProcessing(false);
    }
  };

  if (isUserLoading || isWalletLoading) return <LoadingSpinner />;

  return (
    <div className="flex min-h-screen flex-col bg-background font-display animate-in fade-in duration-1000">
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md px-6 py-4 flex items-center justify-between border-b border-border/50">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div>
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Financial Node</span>
                <h1 className="text-xl font-black uppercase tracking-tighter leading-none text-foreground">EATALYFT Pay</h1>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 transition-all border border-border/50">
                <Link href="/notifications">
                    <Bell className="size-5" />
                    {hasUnread && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full border-2 border-background animate-pulse"></span>}
                </Link>
            </Button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            
            <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                
                <section className="relative flex flex-col items-center justify-center py-12 md:py-20 bg-secondary/30 rounded-[3rem] border border-border/50 shadow-inner overflow-hidden group">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-primary/5 rounded-full blur-[100px] pointer-events-none"></div>
                    <span className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.4em] mb-3 opacity-60">Settlement Pool</span>
                    <h1 className="tracking-tighter text-6xl md:text-7xl font-black leading-tight text-foreground relative z-10">
                        <span className="text-3xl font-black mr-2 opacity-40">₣</span>
                        {walletData?.balance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}
                    </h1>
                    <div className="mt-8 flex items-center gap-3 px-5 py-2 rounded-full bg-green-500/10 border border-green-500/20 text-green-500 text-[10px] font-black uppercase tracking-widest animate-pulse">
                        <ShieldCheck size={14} /> Synchronized Core
                    </div>
                </section>

                <section className="relative overflow-hidden rounded-[2.5rem] bg-card border border-primary/20 shadow-2xl group transition-all duration-700 hover:shadow-primary/10">
                    <div className="absolute inset-0 bg-gradient-to-br from-[#1c2434] via-[#221010] to-black z-0"></div>
                    <div className="absolute -right-10 -top-10 size-64 bg-primary/10 rounded-full blur-[80px] group-hover:bg-primary/20 transition-colors duration-700"></div>
                    <div className="absolute -left-10 -bottom-10 size-48 bg-primary/5 rounded-full blur-[60px]"></div>

                    <div className="relative z-10 p-8 md:p-10 flex flex-col gap-10">
                        <div className="flex justify-between items-start">
                            <div className="flex flex-col gap-2">
                                <span className="text-white/40 text-[10px] font-black uppercase tracking-[0.3em]">Star Rewards Manifest</span>
                                <div className="flex items-center gap-4 mt-2">
                                    <div className="size-14 rounded-2xl bg-amber-500/20 flex items-center justify-center border border-amber-500/30 transition-transform group-hover:rotate-12 duration-700">
                                        <Star className="size-8 text-amber-500 fill-current" />
                                    </div>
                                    <h3 className="text-white text-5xl font-black tracking-tighter">
                                        {walletData?.points?.toLocaleString() || 0}
                                    </h3>
                                </div>
                            </div>
                            <Badge className="bg-primary/20 text-primary border-primary/30 text-[10px] font-black uppercase tracking-widest px-3 py-1">
                                <Sparkles className="size-2.5 mr-1 animate-pulse" /> Elite Accrual Active
                            </Badge>
                        </div>

                        <div className="flex flex-col sm:flex-row items-center gap-4">
                            <button className="w-full sm:flex-1 h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/30 group/btn flex items-center justify-center gap-2">
                                <Zap className="size-5 group-hover/btn:scale-110 transition-transform" />
                                Redeem Rewards
                            </button>
                            <div className="w-full sm:flex-1 p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md flex flex-col items-center justify-center text-center">
                                <span className="text-white/40 text-[8px] font-black uppercase tracking-[0.2em] mb-1">Conversion Node</span>
                                <p className="text-xs font-bold text-white uppercase tracking-widest">100 Stars = ₣1</p>
                            </div>
                        </div>
                    </div>
                    
                    <div className="relative z-10 bg-white/5 backdrop-blur-sm border-t border-white/5 py-2 px-6 flex justify-between items-center group-hover:bg-white/10 transition-colors">
                        <div className="flex items-center gap-3">
                            <Star size={14} className="text-amber-500" />
                            <span className="text-[10px] font-black text-white/60 uppercase tracking-[0.3em]">Horizon Loyalty Integration</span>
                        </div>
                        <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest flex items-center gap-2">
                            Audit Secure <ArrowUpRight size={14} />
                        </span>
                    </div>
                </section>

                <section className="space-y-6">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">EataPay Protocol</h3>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="bg-card rounded-[2.5rem] p-8 md:p-10 shadow-sm border border-border/50 space-y-8 relative overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <FormField control={form.control} name="amount" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Settlement Amount (₣)</FormLabel>
                                        <FormControl>
                                            <Input className="w-full bg-secondary/50 border-none rounded-2xl h-16 font-black text-3xl focus:ring-1 focus:ring-primary shadow-inner px-6" type="number" {...field}/>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Payment Terminal</FormLabel>
                                        <FormControl>
                                            <Input className="w-full bg-secondary/50 border-none rounded-2xl h-16 font-bold text-base focus:ring-1 focus:ring-primary shadow-inner px-6" type="tel" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <div className="p-6 rounded-2xl bg-secondary/30 border border-border/50 space-y-3">
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-[10px] font-black uppercase tracking-widest opacity-60">Base Top-Up</span>
                                    <span className="font-black">₣ {topUpAmount.toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between items-center text-sm text-primary">
                                    <span className="text-[10px] font-black uppercase tracking-widest">Gateway Surcharge (1%)</span>
                                    <span className="font-black">₣ {gatewayFee.toLocaleString()}</span>
                                </div>
                                <div className="h-px bg-border/50 border-dashed mt-2"></div>
                                <div className="flex justify-between items-end pt-2">
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Total Handshake</span>
                                    <span className="text-2xl font-black text-foreground">₣ {totalPayable.toLocaleString()}</span>
                                </div>
                            </div>

                            <FormField control={form.control} name="service" render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Gateway Node</FormLabel>
                                    <FormControl>
                                        <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-2 gap-4">
                                            <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all duration-500", field.value === 'MTN' ? "border-primary bg-primary/5 shadow-lg shadow-primary/5" : "border-border/50 bg-background hover:border-primary/20")}>
                                                <RadioGroupItem value="MTN" className="sr-only" />
                                                <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 p-1.5 shadow-sm">
                                                    <Image src="/logos/mtn.svg" alt="MTN" width={28} height={28} />
                                                </div>
                                                <span className="font-black text-xs uppercase tracking-widest">MTN MOMO</span>
                                            </Label>
                                            <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all duration-500", field.value === 'ORANGE' ? "border-primary bg-primary/5 shadow-lg shadow-primary/5" : "border-border/50 bg-background hover:border-primary/20")}>
                                                <RadioGroupItem value="ORANGE" className="sr-only" />
                                                <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 p-1.5 shadow-sm">
                                                    <Image src="/logos/orange.svg" alt="Orange" width={28} height={28} />
                                                </div>
                                                <span className="font-black text-xs uppercase tracking-widest">ORANGE MONEY</span>
                                            </Label>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )} />

                            <Button type="submit" disabled={isProcessing} className="w-full h-16 rounded-[1.5rem] text-sm font-black uppercase tracking-[0.2em] gap-4 group shadow-2xl shadow-primary/30 transition-all active:scale-[0.98] relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                {isProcessing ? <Loader2 className="animate-spin size-6" /> : <PlusCircle className="h-6 w-6 group-hover:rotate-90 transition-transform duration-500" />}
                                {isProcessing ? 'SYNCHRONIZING...' : 'INITIALIZE USSD PUSH'}
                            </Button>
                        </form>
                    </Form>
                </section>
            </div>

            <div className="lg:col-span-5 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">
                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Mission Ledger</h3>
                        <div className="size-10 rounded-2xl bg-secondary flex items-center justify-center text-primary border border-border/50 shadow-sm">
                            <Receipt size={20}/>
                        </div>
                    </div>
                    
                    <div className="bg-card rounded-[2.5rem] border border-border/50 shadow-sm overflow-hidden divide-y divide-border/50">
                        {transactions && transactions.filter(t => t.id !== '_init').length > 0 ? (
                            transactions.filter(t => t.id !== '_init').map(tx => (
                                <div 
                                    key={tx.id} 
                                    onClick={() => router.push(`/history/transaction/${tx.id}`)}
                                    className="flex items-center justify-between p-6 hover:bg-secondary/30 transition-all duration-500 group cursor-pointer active:bg-secondary/50"
                                >
                                    <div className="flex items-center gap-5">
                                        <div className={cn(
                                            "size-12 rounded-2xl flex items-center justify-center border transition-all duration-500 group-hover:scale-110",
                                            (tx.type === 'credit' || tx.type === 'redemption') ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-red-500/10 text-red-500 border-red-500/20"
                                        )}>
                                            {(tx.type === 'credit' || tx.type === 'redemption') ? <ArrowDownLeft size={24} /> : <ArrowUpRight size={24} />}
                                        </div>
                                        <div className="flex flex-col min-w-0">
                                            <span className="font-black text-sm uppercase tracking-tight text-foreground truncate max-w-[150px] group-hover:text-primary transition-colors">{tx.serviceType || tx.type}</span>
                                            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">
                                                {tx.transactionDate ? format(tx.transactionDate.toDate ? tx.transactionDate.toDate() : new Date(tx.transactionDate), 'MMM d, p') : 'Syncing...'}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="text-right flex flex-col items-end gap-2">
                                        <p className={cn("font-black text-lg tracking-tighter leading-none", (tx.type === 'credit' || tx.type === 'redemption') ? "text-green-500" : "text-foreground")}>
                                            {(tx.type === 'credit' || tx.type === 'redemption') ? '+' : '-'}₣{tx.amount.toLocaleString()}
                                        </p>
                                        <StatusBadge status={tx.status} />
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="p-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale">
                                <Receipt size={64} className="text-muted-foreground" />
                                <div className="space-y-2">
                                    <h3 className="text-xl font-black uppercase tracking-tighter">Ledger Empty</h3>
                                    <p className="text-[9px] font-bold uppercase tracking-widest">No recent financial nodes</p>
                                </div>
                            </div>
                        )}
                    </div>
                </section>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-40">System Node: EataPay Core AM-04</p>
                    <div className="flex items-center justify-center gap-6 opacity-30 grayscale">
                        <ShieldCheck size={20} />
                        <Activity size={20} />
                        <Zap size={20} />
                    </div>
                </div>
            </div>
        </div>
      </main>
      
      <BottomNav />
    </div>
  );
}
