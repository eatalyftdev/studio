'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { getSubscriptionPlansAction } from '@/app/admin/admin-actions';
import { doc, collection, addDoc, updateDoc, getDoc, setDoc, increment, serverTimestamp, Timestamp } from 'firebase/firestore';
import {
    Car, CheckCircle2, Clock, Ticket, Loader2, AlertTriangle, Star, Zap, ShieldCheck, RefreshCw, XCircle, ArrowLeft,
} from 'lucide-react';
import { format, addDays } from 'date-fns';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import BottomNav from '@/components/bottom-nav';

type Plan = {
    id: string;
    name: string;
    description: string;
    price: number;
    ridesPerMonth: number;
    durationDays: number;
    features: string[];
    isActive: boolean;
    badge?: string;
};

const PLAN_ICONS = [Ticket, Zap, ShieldCheck, Star];

export default function SubscriptionsPage() {
    const { toast } = useToast();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();

    const [plans, setPlans] = useState<Plan[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [buying, setBuying] = useState<string | null>(null);

    const walletRef = useMemoFirebase(
        () => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null,
        [firestore, user],
    );
    const subRef = useMemoFirebase(
        () => (firestore && user) ? doc(firestore, 'ride_subscriptions', user.uid) : null,
        [firestore, user],
    );

    const { data: walletData } = useDoc<any>(walletRef);
    const { data: currentSub } = useDoc<any>(subRef);

    const walletBalance: number = walletData?.balance || 0;

    const loadPlans = useCallback(async () => {
        setIsLoading(true);
        const res = await getSubscriptionPlansAction();
        if (res.success) setPlans((res.plans as Plan[]).filter(p => p.isActive));
        setIsLoading(false);
    }, []);

    useEffect(() => { loadPlans(); }, [loadPlans]);

    const handleSubscribe = async (plan: Plan) => {
        if (!user || !firestore) return;
        if (walletBalance < plan.price) {
            toast({
                variant: 'destructive',
                title: 'Insufficient wallet balance',
                description: `You need ₣${plan.price.toLocaleString()} but only have ₣${walletBalance.toLocaleString()}. Please top up your wallet.`,
            });
            return;
        }
        const isActive = currentSub?.status === 'active';
        const endDateMs = currentSub?.endDate?.seconds ? currentSub.endDate.seconds * 1000 : null;
        const isExpired = endDateMs && endDateMs < Date.now();
        if (isActive && !isExpired) {
            toast({ variant: 'destructive', title: 'Already subscribed', description: 'Cancel your current subscription before subscribing to a new plan.' });
            return;
        }

        setBuying(plan.id);
        try {
            const walletDocRef = doc(firestore, 'wallets', user.uid);
            const walletSnap = await getDoc(walletDocRef);
            const balance = walletSnap.data()?.balance || 0;

            if (balance < plan.price) {
                toast({ variant: 'destructive', title: 'Insufficient balance', description: 'Please top up your wallet.' });
                setBuying(null);
                return;
            }

            const startDate = Timestamp.now();
            const endDate = Timestamp.fromDate(addDays(new Date(), plan.durationDays));

            await Promise.all([
                setDoc(doc(firestore, 'ride_subscriptions', user.uid), {
                    userId: user.uid,
                    userEmail: user.email,
                    userName: user.displayName || user.email,
                    planId: plan.id,
                    planName: plan.name,
                    status: 'active',
                    startDate,
                    endDate,
                    ridesRemaining: plan.ridesPerMonth,
                    totalRides: plan.ridesPerMonth,
                    pricePaid: plan.price,
                    createdAt: startDate,
                    updatedAt: startDate,
                }),
                updateDoc(walletDocRef, { balance: increment(-plan.price) }),
                addDoc(collection(firestore, 'users', user.uid, 'transactions'), {
                    userId: user.uid,
                    amount: -plan.price,
                    type: 'subscription',
                    status: 'completed',
                    details: `Subscribed to ${plan.name}`,
                    serviceType: 'subscription',
                    planId: plan.id,
                    planName: plan.name,
                    transactionDate: startDate,
                }),
            ]);

            toast({
                title: 'Subscription activated!',
                description: `You now have ${plan.ridesPerMonth === -1 ? 'unlimited' : plan.ridesPerMonth} rides until ${format(addDays(new Date(), plan.durationDays), 'dd MMM yyyy')}.`,
            });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Failed to subscribe', description: err.message });
        }
        setBuying(null);
    };

    const handleCancel = async () => {
        if (!user || !firestore || !currentSub) return;
        try {
            await updateDoc(doc(firestore, 'ride_subscriptions', user.uid), {
                status: 'cancelled',
                updatedAt: serverTimestamp(),
            });
            toast({ title: 'Subscription cancelled' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        }
    };

    const isActive = currentSub?.status === 'active';
    const endDateMs = currentSub?.endDate?.seconds ? currentSub.endDate.seconds * 1000 : null;
    const isExpired = endDateMs && endDateMs < Date.now();
    const hasActiveSub = isActive && !isExpired;

    if (isUserLoading) return null;

    return (
        <div className="flex min-h-screen flex-col bg-background">
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-md px-6 py-4 flex items-center justify-between border-b border-border/50">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">EataLyft Ride Pass</span>
                        <h1 className="text-xl font-black uppercase tracking-tighter leading-none text-foreground">Subscriptions</h1>
                    </div>
                </div>
                <Button variant="ghost" size="icon" onClick={loadPlans}>
                    <RefreshCw className="size-4" />
                </Button>
            </header>

            <main className="max-w-2xl mx-auto w-full p-6 pb-40 space-y-6 animate-in fade-in duration-500">

                {/* Wallet Balance */}
                <Card className="border-none shadow-sm bg-gradient-to-br from-primary/5 to-primary/10 overflow-hidden">
                    <CardContent className="p-4 flex items-center gap-4">
                        <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                            <Ticket className="size-6 text-primary" />
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-primary uppercase tracking-widest">Wallet Balance</p>
                            <p className="text-2xl font-black text-foreground">₣{walletBalance.toLocaleString()}</p>
                            <p className="text-xs text-muted-foreground">Used to purchase subscriptions</p>
                        </div>
                    </CardContent>
                </Card>

                {/* Current Subscription */}
                {currentSub && (
                    <Card className={cn('border-none shadow-sm overflow-hidden', hasActiveSub ? 'bg-gradient-to-br from-green-500/5 to-green-500/10' : 'bg-secondary/30')}>
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-base font-black uppercase tracking-tight">Current Subscription</CardTitle>
                                <Badge variant="outline" className={cn('text-[9px] font-black uppercase', hasActiveSub ? 'text-green-500 bg-green-500/10 border-green-500/20' : 'text-muted-foreground')}>
                                    {hasActiveSub ? <><CheckCircle2 className="size-3 mr-1" />Active</> : isExpired ? <><Clock className="size-3 mr-1" />Expired</> : <><XCircle className="size-3 mr-1" />Cancelled</>}
                                </Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <div className="flex items-center gap-3 p-3 rounded-xl bg-background/60">
                                <Car className="size-5 text-primary shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="font-black text-sm">{currentSub.planName}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {currentSub.ridesRemaining === -1 ? 'Unlimited rides' : `${currentSub.ridesRemaining} of ${currentSub.totalRides === -1 ? '∞' : currentSub.totalRides} rides remaining`}
                                    </p>
                                </div>
                                {endDateMs && (
                                    <div className="text-right shrink-0">
                                        <p className="text-[10px] font-black text-muted-foreground uppercase">Expires</p>
                                        <p className="text-xs font-bold">{format(new Date(endDateMs), 'dd MMM yyyy')}</p>
                                    </div>
                                )}
                            </div>
                            {currentSub.totalRides !== -1 && currentSub.totalRides > 0 && (
                                <div className="space-y-1">
                                    <div className="flex justify-between text-[10px] font-bold text-muted-foreground">
                                        <span>RIDES USED</span>
                                        <span>{currentSub.totalRides - currentSub.ridesRemaining} / {currentSub.totalRides}</span>
                                    </div>
                                    <div className="h-2 bg-secondary rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-primary rounded-full transition-all"
                                            style={{ width: `${Math.min(100, ((currentSub.totalRides - currentSub.ridesRemaining) / currentSub.totalRides) * 100)}%` }}
                                        />
                                    </div>
                                </div>
                            )}
                            {hasActiveSub && (
                                <Button variant="outline" size="sm" className="w-full text-destructive border-destructive/30 hover:bg-destructive/5" onClick={handleCancel}>
                                    <XCircle className="size-4 mr-2" /> Cancel Subscription
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                )}

                {/* Plans */}
                <div>
                    <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest mb-4">Available Plans</p>
                    {isLoading ? (
                        <div className="flex items-center justify-center h-40">
                            <Loader2 className="size-8 animate-spin text-primary" />
                        </div>
                    ) : plans.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-40 text-center text-muted-foreground">
                            <Ticket className="size-10 opacity-20 mb-2" />
                            <p className="text-sm font-bold">No plans available yet</p>
                            <p className="text-xs mt-1">Check back soon for subscription offers</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {plans.map((plan, i) => {
                                const Icon = PLAN_ICONS[i % PLAN_ICONS.length];
                                const isCurrentPlan = currentSub?.planId === plan.id && hasActiveSub;
                                const canAfford = walletBalance >= plan.price;
                                return (
                                    <Card key={plan.id} className={cn('border-none shadow-sm bg-card overflow-hidden transition-all', isCurrentPlan && 'ring-2 ring-primary')}>
                                        <CardContent className="p-5 space-y-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="size-11 rounded-xl bg-primary/10 flex items-center justify-center">
                                                        <Icon className="size-5 text-primary" />
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <h3 className="font-black text-base">{plan.name}</h3>
                                                            {plan.badge && <Badge className="bg-primary text-white text-[9px] font-black uppercase">{plan.badge}</Badge>}
                                                            {isCurrentPlan && <Badge className="bg-green-500 text-white text-[9px] font-black">Current</Badge>}
                                                        </div>
                                                        <p className="text-xs text-muted-foreground">{plan.description}</p>
                                                    </div>
                                                </div>
                                                <div className="text-right shrink-0">
                                                    <p className="text-xl font-black text-foreground">₣{plan.price.toLocaleString()}</p>
                                                    <p className="text-[10px] text-muted-foreground">{plan.durationDays} days</p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/10">
                                                <Car className="size-4 text-primary shrink-0" />
                                                <p className="text-sm font-black">{plan.ridesPerMonth === -1 ? 'Unlimited rides' : `${plan.ridesPerMonth} rides`} per month</p>
                                            </div>

                                            {plan.features.length > 0 && (
                                                <ul className="space-y-1.5">
                                                    {plan.features.map((f, fi) => (
                                                        <li key={fi} className="flex items-center gap-2 text-xs text-muted-foreground">
                                                            <CheckCircle2 className="size-3.5 text-green-500 shrink-0" /> {f}
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}

                                            {!canAfford && !isCurrentPlan && (
                                                <div className="flex items-center gap-2 p-2 rounded-lg bg-orange-500/10 text-orange-600">
                                                    <AlertTriangle className="size-4 shrink-0" />
                                                    <p className="text-xs font-bold">Need ₣{(plan.price - walletBalance).toLocaleString()} more in wallet</p>
                                                </div>
                                            )}

                                            <Button
                                                className="w-full"
                                                disabled={buying === plan.id || isCurrentPlan}
                                                onClick={() => handleSubscribe(plan)}
                                                variant={isCurrentPlan ? 'outline' : 'default'}
                                            >
                                                {buying === plan.id ? (
                                                    <><Loader2 className="size-4 mr-2 animate-spin" /> Processing...</>
                                                ) : isCurrentPlan ? (
                                                    <><CheckCircle2 className="size-4 mr-2" /> Subscribed</>
                                                ) : (
                                                    <><Ticket className="size-4 mr-2" /> Subscribe for ₣{plan.price.toLocaleString()}</>
                                                )}
                                            </Button>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </div>
            </main>
            <BottomNav />
        </div>
    );
}
