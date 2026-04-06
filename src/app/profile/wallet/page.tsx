'use client';

import { apiClient } from '@/lib/api-client';
import React, { useState, useMemo, useEffect } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { doc, collection, query, orderBy, limit, addDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Bell, Wallet, PlusCircle, Clock, CheckCircle2, XCircle, Star, Receipt, ArrowDownLeft, ArrowUpRight, Sparkles, Zap, ShieldCheck, Activity, Loader2, Smartphone, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import Image from 'next/image';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import BottomNav from '@/components/bottom-nav';
import { Badge } from '@/components/ui/badge';
import { initiateRailwayPayment } from '@/lib/payment';
import TransactionLedger from '@/components/shared/transaction-ledger';
import { redeemStarsAction } from '@/app/admin/admin-actions';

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
  const [starsToRedeem, setStarsToRedeem] = useState<number>(500);
  const [isRedeeming, setIsRedeeming] = useState(false);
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

  const topUpAmount = Number(form.watch('amount')) || 0;
  const protocolFee = Math.ceil(topUpAmount * 0.02);
  const totalSettlement = topUpAmount + protocolFee;

  const onSubmit = async (data: TopUpFormValue) => {
    if (!user || !firestore || isProcessing) return;
    setIsProcessing(true);
    try {
        const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
            userId: user.uid,
            amount: data.amount, // Net amount to credit
            type: "TOPUP",
            status: "PENDING",
            details: "Automated Wallet Top-Up",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });

        const response = await apiClient('/api/payments/initiate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paymentRequestId: requestRef.id, phoneNumber: data.phoneNumber, service: data.service })
        });

        const result = await response.json();
        if (response.ok) {
            toast({ title: 'Protocol Initialized', description: `Authorize ₣${totalSettlement.toLocaleString()} on your handset.` });
            const unsub = onSnapshot(requestRef, (snap) => {
                const pData = snap.data();
                if (pData?.status === 'SUCCESS') {
                    toast({ title: "Hub Balance Updated" });
                    unsub();
                    setIsProcessing(false);
                } else if (pData?.status === 'FAILED') {
                    toast({ variant: 'destructive', title: "Sync Failed", description: pData.failureReason });
                    unsub();
                    setIsProcessing(false);
                }
            });
        } else throw new Error((result as { error?: string }).error);
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        setIsProcessing(false);
    }
  };

  const handleRedeemStars = async () => {
    if (!user) return;
    setIsRedeeming(true);
    const res = await redeemStarsAction(user.uid, starsToRedeem);
    if (res.success) {
        toast({ title: 'Stars redeemed!', description: `₣${(res as any).creditAmount?.toLocaleString()} credited to your wallet.` });
        setStarsToRedeem(500);
    } else {
        toast({ variant: 'destructive', title: 'Redemption failed', description: (res as any).error });
    }
    setIsRedeeming(false);
  };

  if (isUserLoading || isWalletLoading) return <LoadingSpinner />;
  if (!user) return null;

  return (
    <div className="flex min-h-screen flex-col bg-background font-display selection:bg-primary selection:text-white">
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md px-6 py-4 flex items-center justify-between border-b border-border/50">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div>
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataPay Node</span>
                <h1 className="text-xl font-black uppercase tracking-tighter leading-none text-foreground">My Wallet</h1>
            </div>
        </div>
        <Button asChild variant="ghost" size="icon" className="relative size-11 rounded-2xl bg-secondary/50 border border-border/50 shadow-sm">
            <Link href="/notifications">
                <Bell size={22} />
                {hasUnread && <span className="absolute top-2.5 right-2.5 size-2.5 bg-primary rounded-full border-2 border-background animate-pulse shadow-[0_0_8px_rgba(242,13,13,0.6)]"></span>}
            </Link>
        </Button>
      </header>

      <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 pb-40">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-7 space-y-12 animate-in fade-in duration-1000">
                <section className="relative flex flex-col items-center justify-center py-16 md:py-24 bg-secondary/30 rounded-[3rem] border border-border/50 shadow-inner overflow-hidden group">
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-primary/5 rounded-full blur-[100px] pointer-events-none"></div>
                    <span className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.4em] mb-3 opacity-60">Available Liquidity</span>
                    <h1 className="tracking-tighter text-6xl md:text-7xl font-black leading-tight text-foreground relative z-10">
                        <span className="text-3xl font-black mr-2 opacity-40">₣</span>
                        {walletData?.balance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}
                    </h1>
                    <div className="mt-8 flex items-center gap-3 px-5 py-2 rounded-full bg-green-500/10 border border-green-500/20 text-green-500 text-[10px] font-black uppercase tracking-widest">
                        <ShieldCheck size={14} /> AM-04 ENCRYPTED
                    </div>
                </section>

                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Settlement Handshake</h3>
                        <Badge variant="outline" className="text-[8px] font-black text-primary border-primary/20 bg-primary/5 px-2">2% FEE INCL.</Badge>
                    </div>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="bg-card rounded-[2.5rem] p-8 md:p-10 shadow-sm border border-border/50 space-y-8 relative overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary to-transparent opacity-20"></div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <FormField control={form.control} name="amount" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Credit Amount (₣)</FormLabel>
                                        <FormControl>
                                            <Input className="w-full bg-secondary/50 border-none rounded-2xl h-16 font-black text-3xl focus:ring-1 focus:ring-primary shadow-inner px-6" type="number" {...field}/>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mobile Money Proxy</FormLabel>
                                        <FormControl>
                                            <Input className="w-full bg-secondary/50 border-none rounded-2xl h-16 font-bold text-base focus:ring-1 focus:ring-primary shadow-inner px-6" type="tel" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <div className="p-6 rounded-2xl bg-secondary/30 border border-border/50 space-y-3">
                                <div className="flex justify-between items-center text-sm font-bold text-muted-foreground">
                                    <span className="text-[9px] uppercase tracking-widest">Base Hub Load</span>
                                    <span>₣ {topUpAmount.toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between items-center text-sm font-bold text-primary">
                                    <span className="text-[9px] uppercase tracking-widest">Protocol Surcharge (2%)</span>
                                    <span>₣ {protocolFee.toLocaleString()}</span>
                                </div>
                                <div className="h-px bg-border/50 border-dashed mt-2"></div>
                                <div className="flex justify-between items-end pt-2">
                                    <span className="text-[10px] font-black uppercase tracking-[0.2em]">Total USSD Finality</span>
                                    <span className="text-3xl font-black text-foreground">₣ {totalSettlement.toLocaleString()}</span>
                                </div>
                            </div>

                            <FormField control={form.control} name="service" render={({ field }) => (
                                <FormItem>
                                    <FormControl>
                                        <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="grid grid-cols-2 gap-4">
                                            <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all duration-500", field.value === 'MTN' ? "border-primary bg-primary/5 shadow-lg shadow-primary/5" : "border-border/50 bg-background hover:border-primary/20")}>
                                                <RadioGroupItem value="MTN" className="sr-only" />
                                                <Image src="/logos/mtn.svg" alt="MTN" width={28} height={28} />
                                                <span className="font-black text-xs uppercase tracking-widest">MTN MOMO</span>
                                            </Label>
                                            <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all duration-500", field.value === 'ORANGE' ? "border-primary bg-primary/5 shadow-lg shadow-primary/5" : "border-border/50 bg-background hover:border-primary/20")}>
                                                <RadioGroupItem value="ORANGE" className="sr-only" />
                                                <Image src="/logos/orange.svg" alt="Orange" width={28} height={28} />
                                                <span className="font-black text-xs uppercase tracking-widest">ORANGE MONEY</span>
                                            </Label>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )} />

                            <Button type="submit" disabled={isProcessing} className="w-full h-20 rounded-[1.5rem] text-sm font-black uppercase tracking-[0.2em] gap-4 group shadow-2xl shadow-primary/30 transition-all active:scale-[0.98] relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                {isProcessing ? <Loader2 className="animate-spin size-6" /> : <Zap size={6} className="group-hover:scale-110 transition-transform" />}
                                {isProcessing ? 'SYNCHRONIZING...' : 'INITIALIZE USSD PUSH'}
                            </Button>
                        </form>
                    </Form>
                </section>
            </div>

            <div className="lg:col-span-5 space-y-12 animate-in fade-in slide-in-from-right-4 duration-1000">

                {/* Stars Redemption */}
                <section className="space-y-6">
                    <div className="flex items-center gap-3 px-1">
                        <div className="size-9 rounded-xl bg-amber-500/10 flex items-center justify-center">
                            <Star className="size-4 text-amber-500" />
                        </div>
                        <div>
                            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Stars Redemption</h3>
                            <p className="text-[9px] text-muted-foreground opacity-60">Convert loyalty stars to wallet balance</p>
                        </div>
                    </div>
                    <div className="bg-card rounded-[2rem] p-6 border border-border/50 shadow-sm space-y-5 relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-0.5 bg-gradient-to-r from-transparent via-amber-500/50 to-transparent"></div>
                        <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10">
                            <div className="flex items-center gap-3">
                                <Star className="size-5 text-amber-500" />
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Stars Balance</p>
                                    <p className="text-xl font-black text-foreground">{(walletData?.stars ?? walletData?.points ?? 0).toLocaleString()}</p>
                                </div>
                            </div>
                            <Badge variant="outline" className="text-amber-500 border-amber-500/20 bg-amber-500/5 text-[9px] font-black uppercase">Redeemable</Badge>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Stars to Redeem</label>
                            <Input
                                type="number"
                                value={starsToRedeem}
                                onChange={e => setStarsToRedeem(Math.max(0, parseInt(e.target.value) || 0))}
                                className="bg-secondary/50 border-none rounded-2xl h-14 font-black text-2xl text-center focus:ring-1 focus:ring-amber-500 shadow-inner"
                                min={100}
                                step={100}
                            />
                            <div className="flex gap-2">
                                {[100, 500, 1000, 2000].map(v => (
                                    <button
                                        key={v}
                                        onClick={() => setStarsToRedeem(v)}
                                        className={cn(
                                            'flex-1 py-1.5 rounded-xl text-[10px] font-black uppercase border transition-all',
                                            starsToRedeem === v ? 'bg-amber-500 text-white border-amber-500' : 'bg-secondary/30 text-muted-foreground border-border/50 hover:border-amber-500/50'
                                        )}
                                    >{v}</button>
                                ))}
                            </div>
                        </div>
                        <div className="flex justify-between items-center text-sm px-1">
                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Est. Credit</span>
                            <span className="font-black text-foreground text-lg">≈ ₣{Math.floor(starsToRedeem / 100).toLocaleString()}</span>
                        </div>
                        <Button
                            onClick={handleRedeemStars}
                            disabled={isRedeeming || starsToRedeem < 100}
                            className="w-full h-14 rounded-2xl text-sm font-black uppercase tracking-widest gap-3 bg-amber-500 hover:bg-amber-600 text-white shadow-lg shadow-amber-500/30 transition-all active:scale-[0.98]"
                        >
                            {isRedeeming ? <Loader2 className="animate-spin size-5" /> : <Star size={16} />}
                            {isRedeeming ? 'Redeeming...' : `Redeem ${starsToRedeem.toLocaleString()} Stars`}
                        </Button>
                        <p className="text-[9px] text-muted-foreground text-center opacity-50 uppercase tracking-widest">100 stars = ₣1 · Minimum 100 stars</p>
                    </div>
                </section>

                <section className="space-y-6">
                    <div className="flex items-center justify-between px-1">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground">Mission Ledger</h3>
                        <Link href="/profile/history" className="text-[9px] font-black text-primary uppercase tracking-widest hover:underline flex items-center gap-1.5 group">Full Ledger <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform"/></Link>
                    </div>
                    
                    <TransactionLedger uid={user!.uid} showSearch={false} />
                </section>

                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] opacity-40">EataPay Core Node AM-04</p>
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
