'use client';

/**
 * @fileOverview Universal Payout Request Terminal.
 * High-fidelity, role-adaptive withdrawal node for all ecosystem partners.
 * Redesigned with Horizon 2.0 premium styling and percentage-based fee logic.
 */

import React, { useState, useMemo, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, collection, serverTimestamp, addDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
    Wallet, 
    Building, 
    Smartphone, 
    CheckCircle2, 
    ArrowRight, 
    ChevronLeft,
    History,
    ShieldCheck,
    Zap,
    CircleDollarSign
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
    payoutFeePercent: number;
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

    // Apply the dynamic percentage fee only to external methods
    const platformFeePercent = financeSettings?.payoutFeePercent ?? 2.5;
    const platformFeeAmount = useMemo(() => {
        if (!selectedMethodConfig.hasFee) return 0;
        const rawAmount = parseFloat(amount || '0');
        return Math.round(rawAmount * (platformFeePercent / 100));
    }, [selectedMethodConfig, platformFeePercent, amount]);

    const netAmount = Math.max(0, parseFloat(amount || '0') - platformFeeAmount);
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
                fee: platformFeeAmount,
                feePercent: platformFeePercent,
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
        <div className="min-h-screen bg-background text-foreground font-display selection:bg-primary selection:text-white transition-colors duration-700">
            {/* Professional Header Hub */}
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4">
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                            <ChevronLeft size={24} className="text-primary" />
                        </Button>
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Financial Node</span>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Settlement Request</h1>
                        </div>
                    </div>
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
                        <ShieldCheck size={14} className="mr-2 animate-pulse" /> Protocol AM-04
                    </Badge>
                </div>
            </header>

            <main className="max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12 space-y-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                    
                    {/* Finance Ledger Column */}
                    <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                        
                        {/* Liquidity Overview */}
                        <section className="p-10 rounded-[3rem] bg-gradient-to-br from-[#1c2434] via-primary to-red-900 text-white shadow-2xl relative overflow-hidden group">
                            <div className="absolute -right-10 -top-10 size-64 bg-white/10 rounded-full blur-[80px] group-hover:scale-110 transition-transform duration-1000"></div>
                            
                            <div className="relative z-10 space-y-1">
                                <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Available Liquidity</p>
                                <div className="flex items-baseline gap-3">
                                    <span className="text-white/60 text-2xl font-black">₣</span>
                                    <h2 className="text-6xl md:text-7xl font-black tracking-tighter leading-none">
                                        {balance.toLocaleString()}
                                    </h2>
                                </div>
                                <div className="pt-8 flex flex-wrap gap-3">
                                    <Badge className="bg-white/20 text-white border-none font-black text-[9px] uppercase tracking-widest px-3 py-1 backdrop-blur-md">
                                        <ShieldCheck size={10} className="mr-1.5" /> Verified Provider Node
                                    </Badge>
                                    <Badge variant="outline" className="border-white/20 text-white font-black text-[9px] uppercase tracking-widest px-3 py-1">
                                        <Clock size={10} className="mr-1.5" /> Fast Settlement Active
                                    </Badge>
                                </div>
                            </div>
                        </section>

                        {/* Request Terminal */}
                        <section className="space-y-8">
                            <div className="space-y-4">
                                <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Settlement Magnitude</Label>
                                <div className="relative group">
                                    <div className="absolute inset-y-0 left-8 flex items-center pointer-events-none">
                                        <span className="text-3xl font-black text-primary">₣</span>
                                    </div>
                                    <input 
                                        className="w-full bg-secondary/30 border-2 border-border/50 focus:border-primary/50 rounded-[2.5rem] py-10 pl-16 pr-28 text-5xl font-black tracking-tighter transition-all outline-none shadow-inner" 
                                        type="number"
                                        value={amount}
                                        onChange={(e) => setAmount(e.target.value)}
                                    />
                                    <button 
                                        onClick={handleMax}
                                        className="absolute right-6 top-1/2 -translate-y-1/2 h-14 px-8 bg-primary/10 text-primary text-[10px] font-black uppercase tracking-[0.2em] rounded-2xl hover:bg-primary hover:text-white transition-all active:scale-90 shadow-sm"
                                    >
                                        MAX LOAD
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-6">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Transmission Protocol</h3>
                                <RadioGroup value={method} onValueChange={setMethod} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    {PAYOUT_METHODS.map((m) => {
                                        const Icon = m.icon;
                                        const isActive = method === m.id;
                                        const feeDisplay = m.hasFee ? `${platformFeePercent}%` : 'FREE';
                                        return (
                                            <Label key={m.id} className={cn(
                                                "relative flex flex-col items-center text-center gap-4 p-8 rounded-[2.5rem] border-2 transition-all duration-500 cursor-pointer overflow-hidden group active:scale-[0.98]",
                                                isActive ? "border-primary bg-primary/5 shadow-2xl shadow-primary/5" : "border-border/50 bg-card hover:border-primary/20 shadow-sm"
                                            )}>
                                                <RadioGroupItem value={m.id} className="sr-only" />
                                                <div className={cn(
                                                    "size-14 rounded-2xl flex items-center justify-center transition-all duration-500 shadow-sm",
                                                    isActive ? "bg-primary text-white" : "bg-secondary text-muted-foreground"
                                                )}>
                                                    <Icon size={28} />
                                                </div>
                                                <div className="flex flex-col items-center">
                                                    <h3 className="font-black text-sm uppercase tracking-tighter leading-none">{m.name}</h3>
                                                    <Badge variant="outline" className={cn(
                                                        "mt-3 text-[8px] font-black uppercase tracking-widest border-none px-2 h-5",
                                                        m.hasFee ? "bg-primary/10 text-primary" : "bg-green-500/10 text-green-500"
                                                    )}>
                                                        {feeDisplay} SYNC
                                                    </Badge>
                                                </div>
                                                {isActive && (
                                                    <div className="absolute top-4 right-4">
                                                        <CheckCircle2 size={18} className="text-primary animate-in zoom-in duration-300" />
                                                    </div>
                                                )}
                                                <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                            </Label>
                                        )
                                    })}
                                </RadioGroup>

                                {method !== 'eatapay' && (
                                    <div className="space-y-4 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 shadow-inner animate-in slide-in-from-top-4 duration-700">
                                        <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-1">
                                            {method === 'bank' ? 'Account Node Identifier' : 'Mobile Money Proxy'}
                                        </Label>
                                        <div className="relative group">
                                            <Input 
                                                className="h-16 bg-background border-border/50 rounded-2xl font-black text-lg px-6 focus-visible:ring-primary/20 shadow-sm"
                                                placeholder={method === 'bank' ? "IBAN / Account Number" : "6XX XXX XXX"}
                                                value={methodDetails}
                                                onChange={(e) => setMethodDetails(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>

                    {/* Right Pane: Summary & Audit */}
                    <div className="lg:col-span-5 space-y-8 lg:sticky lg:top-28 animate-in fade-in slide-in-from-right-4 duration-1000 delay-200">
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Manifest Audit</h3>
                            <div className="rounded-[3rem] bg-card p-10 space-y-8 border border-border/50 shadow-2xl relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                                
                                <div className="space-y-6">
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Gross Withdrawal</span>
                                        <span className="font-black text-foreground">₣ {(parseFloat(amount) || 0).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Protocol Fee ({platformFeePercent}%)</span>
                                            <Zap size={10} className="text-primary animate-pulse" />
                                        </div>
                                        <span className="font-black text-primary">₣ {platformFeeAmount.toLocaleString()}</span>
                                    </div>
                                    <div className="h-px bg-border/50 border-dashed"></div>
                                    <div className="flex justify-between items-end">
                                        <div className="flex flex-col">
                                            <span className="text-primary font-black uppercase tracking-[0.2em] text-[10px]">Net Settlement</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">Verified Payout</span>
                                        </div>
                                        <span className="text-4xl font-black text-foreground tracking-tighter leading-none">₣ {netAmount.toLocaleString()}</span>
                                    </div>
                                </div>

                                <Button 
                                    onClick={handleRequest}
                                    disabled={isSubmitting || parseFloat(amount) <= 0}
                                    className="w-full h-20 bg-primary hover:bg-red-600 text-white font-black rounded-3xl text-sm uppercase tracking-[0.3em] shadow-2xl shadow-primary/40 flex items-center justify-between px-8 transition-all active:scale-[0.98] group relative overflow-hidden"
                                >
                                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                    <span className="relative z-10">{isSubmitting ? 'SYNCHRONIZING...' : 'AUTHORIZE PAYOUT'}</span>
                                    <ArrowRight size={24} className="relative z-10 group-hover:translate-x-1 transition-transform" />
                                </Button>
                                
                                <div className="flex items-center justify-center gap-3 opacity-20">
                                    <ShieldCheck size={16} className="text-primary" />
                                    <span className="text-[9px] font-black uppercase tracking-[0.4em]">Node Cluster Sync Active</span>
                                </div>
                            </div>
                        </section>

                        <div className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
                            <div className="size-14 rounded-2xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm group hover:border-primary/20 transition-all">
                                <History size={28} className="text-muted-foreground group-hover:text-primary transition-colors" />
                            </div>
                            <div className="space-y-2">
                                <h4 className="text-sm font-black uppercase tracking-tighter">Settlement Ledger</h4>
                                <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                                    Payouts are processed via the primary financial hub. Audit logs are end-to-end encrypted.
                                </p>
                            </div>
                            <Button variant="outline" className="w-full h-12 rounded-xl border-border bg-transparent font-black uppercase tracking-widest text-[9px] hover:bg-secondary" asChild>
                                <Link href="/profile/history">View Audit Ledger</Link>
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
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
