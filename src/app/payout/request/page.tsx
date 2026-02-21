'use client';

/**
 * @fileOverview Universal Payout Request Terminal.
 * High-fidelity, role-adaptive withdrawal node for all ecosystem partners.
 * Now synchronized with the global dynamic payout fee protocol.
 */

import React, { useState, useMemo, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, serverTimestamp, addDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
    ArrowLeft, 
    Wallet, 
    Building, 
    Smartphone, 
    CheckCircle2, 
    ArrowRight, 
    ChevronLeft,
    History,
    ShieldCheck,
    Zap,
    Circle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import Link from 'next/link';

type WalletData = {
    balance: number;
    points: number;
};

type FinanceConfig = {
    payoutFee: number;
};

const PAYOUT_METHODS = [
    { id: 'eatapay', name: 'EataPay Wallet', sub: 'Instant Transfer • No Fee', icon: Wallet, hasFee: false },
    { id: 'bank', name: 'Bank Transfer', sub: '2-3 Business Days', icon: Building, hasFee: true },
    { id: 'momo', name: 'Mobile Money (MoMo)', sub: 'Within 1 Hour', icon: Smartphone, hasFee: true },
];

function PayoutRequestContent() {
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    
    const [amount, setAmount] = useState<string>('0');
    const [method, setMethod] = useState('eatapay');
    const [methodDetails, setMethodDetails] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const walletRef = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        return doc(firestore, 'wallets', user.uid);
    }, [user, firestore]);

    const financeRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/finance', 'config');
    }, [firestore]);

    const { data: wallet, isLoading: isWalletLoading } = useDoc<WalletData>(walletRef);
    const { data: financeSettings, isLoading: isFinanceLoading } = useDoc<FinanceConfig>(financeRef);

    const selectedMethodConfig = useMemo(() => 
        PAYOUT_METHODS.find(m => m.id === method) || PAYOUT_METHODS[0]
    , [method]);

    // Apply the dynamic system fee only to external methods
    const platformFee = useMemo(() => {
        if (!selectedMethodConfig.hasFee) return 0;
        return financeSettings?.payoutFee ?? 150;
    }, [selectedMethodConfig, financeSettings]);

    const netAmount = Math.max(0, parseFloat(amount || '0') - platformFee);
    const balance = wallet?.balance || 0;

    const handleMax = () => setAmount(balance.toString());

    const handleRequest = async () => {
        const numAmount = parseFloat(amount);
        if (!user || !firestore || numAmount <= 0) return;
        
        if (numAmount > balance) {
            toast({ variant: 'destructive', title: 'Insufficient Funds', description: 'Request exceeds withdrawable balance.' });
            return;
        }

        if (method !== 'eatapay' && !methodDetails) {
            toast({ variant: 'destructive', title: 'Details Required', description: `Please enter your ${method} account information.` });
            return;
        }

        setIsSubmitting(true);
        try {
            const userSnap = await (await import('firebase/firestore')).getDoc(doc(firestore, 'users', user.uid));
            const role = userSnap.data()?.role || 'provider';

            const requestRef = collection(firestore, 'payout_requests');
            await addDoc(requestRef, {
                userId: user.uid,
                amount: numAmount,
                fee: platformFee,
                netAmount: netAmount,
                status: 'pending',
                role: role,
                method: method,
                methodDetails: method === 'eatapay' ? 'Internal Transfer' : methodDetails,
                requestedAt: serverTimestamp(),
            });

            toast({ title: 'Protocol Initialized', description: 'Your payout request is now in the administrative queue.' });
            router.back();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Request Failed', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isUserLoading || isWalletLoading || isFinanceLoading) return <LoadingSpinner />;

    return (
        <main className="w-full max-w-[430px] min-h-screen bg-background relative overflow-hidden flex flex-col mx-auto shadow-2xl animate-in fade-in duration-700">
            {/* Header */}
            <header className="pt-12 px-6 pb-6 sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/10 flex items-center justify-between">
                <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                    <ChevronLeft className="text-primary size-6" />
                </Button>
                <h1 className="text-lg font-black uppercase tracking-tighter">Payout Request</h1>
                <div className="size-10" />
            </header>

            <section className="flex-1 px-6 pb-32 space-y-10 pt-6">
                {/* Balance Card */}
                <div className="p-8 rounded-[2.5rem] bg-gradient-to-br from-primary to-[#b80a0a] shadow-2xl shadow-primary/20 relative overflow-hidden group">
                    <div className="absolute -right-4 -top-4 size-24 bg-white/10 rounded-full blur-2xl group-hover:scale-110 transition-transform duration-1000"></div>
                    <div className="absolute left-1/4 bottom-0 size-32 bg-black/10 rounded-full blur-3xl"></div>
                    
                    <div className="relative z-10 space-y-1">
                        <p className="text-white/40 text-[9px] font-black uppercase tracking-[0.4em]">Withdrawable Liquidity</p>
                        <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-light text-white/80">₣</span>
                            <span className="text-5xl font-black text-white tracking-tighter">{balance.toLocaleString()}</span>
                        </div>
                        <div className="pt-6 flex items-center gap-2">
                            <Badge className="bg-white/20 text-white border-none font-black text-[8px] uppercase tracking-widest px-3 py-1 backdrop-blur-md">
                                <ShieldCheck size={10} className="mr-1.5" /> Verified Provider Node
                            </Badge>
                        </div>
                    </div>
                </div>

                {/* Input Section */}
                <div className="space-y-4">
                    <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Settlement Amount</Label>
                    <div className="relative group">
                        <div className="absolute inset-y-0 left-6 flex items-center pointer-events-none">
                            <span className="text-2xl font-black text-primary">₣</span>
                        </div>
                        <input 
                            className="w-full bg-card border-2 border-border/50 focus:border-primary/50 rounded-3xl py-8 pl-14 pr-24 text-4xl font-black tracking-tighter transition-all outline-none shadow-inner" 
                            type="number"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                        />
                        <button 
                            onClick={handleMax}
                            className="absolute right-4 top-1/2 -translate-y-1/2 px-5 py-2.5 bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest rounded-2xl hover:bg-primary hover:text-white transition-all active:scale-90"
                        >
                            MAX
                        </button>
                    </div>
                </div>

                {/* Payout Methods */}
                <div className="space-y-6">
                    <div className="flex justify-between items-center px-1">
                        <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Select Protocol</Label>
                        <span className="text-[9px] text-primary font-black uppercase tracking-widest cursor-pointer hover:underline">+ Link Account</span>
                    </div>
                    
                    <RadioGroup value={method} onValueChange={setMethod} className="space-y-3">
                        {PAYOUT_METHODS.map((m) => {
                            const Icon = m.icon;
                            const isActive = method === m.id;
                            const methodFee = m.hasFee ? (financeSettings?.payoutFee || 150) : 0;
                            return (
                                <Label key={m.id} className={cn(
                                    "relative flex items-center p-5 rounded-[1.5rem] border-2 transition-all duration-500 cursor-pointer overflow-hidden group",
                                    isActive ? "border-primary bg-primary/5" : "border-border/50 bg-card hover:border-primary/20"
                                )}>
                                    <RadioGroupItem value={m.id} className="sr-only" />
                                    <div className={cn(
                                        "size-12 rounded-xl flex items-center justify-center mr-5 transition-all duration-500 shadow-sm",
                                        isActive ? "bg-primary text-white" : "bg-secondary text-muted-foreground"
                                    )}>
                                        <Icon size={24} />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="font-black text-sm uppercase tracking-tight">{m.name}</h3>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 mt-0.5">
                                            {m.sub} {m.hasFee && `• ₣${methodFee} Fee`}
                                        </p>
                                    </div>
                                    <div className={cn(
                                        "size-6 rounded-full border-2 flex items-center justify-center transition-all",
                                        isActive ? "border-primary bg-primary text-white shadow-lg" : "border-border/50"
                                    )}>
                                        {isActive && <CheckCircle2 size={14} strokeWidth={3} />}
                                    </div>
                                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                </Label>
                            )
                        })}
                    </RadioGroup>

                    {method !== 'eatapay' && (
                        <div className="space-y-3 animate-in slide-in-from-top-2 duration-500">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-1">
                                {method === 'bank' ? 'Account Node Details' : 'Mobile Money Proxy'}
                            </Label>
                            <Input 
                                className="h-14 bg-secondary/50 border-none rounded-2xl font-bold px-6 shadow-inner"
                                placeholder={method === 'bank' ? "IBAN / Account Number" : "6XX XXX XXX"}
                                value={methodDetails}
                                onChange={(e) => setMethodDetails(e.target.value)}
                            />
                        </div>
                    )}
                </div>

                {/* Transaction Summary */}
                <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-5 shadow-inner">
                    <div className="flex justify-between items-center">
                        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Gross Withdrawal</span>
                        <span className="font-black text-sm uppercase tracking-tighter">₣ {(parseFloat(amount) || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center">
                        <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Protocol Sync Fee</span>
                        <span className="font-black text-sm text-primary">₣ {platformFee.toLocaleString()}</span>
                    </div>
                    <div className="h-px bg-border/50 border-dashed"></div>
                    <div className="flex justify-between items-end">
                        <span className="font-black text-sm uppercase tracking-[0.2em] text-foreground">Net Settlement</span>
                        <span className="text-3xl font-black text-primary tracking-tighter leading-none">₣ {netAmount.toLocaleString()}</span>
                    </div>
                </div>

                <div className="text-center">
                    <Link href="/profile/history" className="inline-flex items-center gap-2 text-[10px] font-black text-muted-foreground uppercase tracking-widest hover:text-primary transition-colors py-2">
                        <History size={14} /> View Audit Ledger
                    </Link>
                </div>
            </section>

            <footer className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] p-8 bg-background/90 backdrop-blur-xl border-t border-border/50 z-[60] shadow-2xl">
                <Button 
                    onClick={handleRequest}
                    disabled={isSubmitting || parseFloat(amount) <= 0}
                    className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-full text-base uppercase tracking-[0.2em] shadow-2xl shadow-primary/40 flex items-center justify-center gap-4 transition-all active:scale-[0.98] group relative overflow-hidden"
                >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                    {isSubmitting ? 'Syncing...' : 'Initialize Payout'}
                    <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </Button>
                <p className="mt-6 text-[8px] font-black text-center text-muted-foreground uppercase tracking-[0.3em] px-4 leading-relaxed opacity-40">
                    Encrypted by EataPay. Node verification AM-04 active.
                </p>
            </footer>

            {/* Decorative Auras */}
            <div className="fixed -bottom-24 -left-24 size-64 bg-primary/5 rounded-full blur-[100px] pointer-events-none -z-10"></div>
            <div className="fixed top-1/2 -right-24 size-48 bg-primary/5 rounded-full blur-[80px] pointer-events-none -z-10"></div>
        </main>
    );
}

export default function PayoutRequestPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <PayoutRequestContent />
        </Suspense>
    );
}
