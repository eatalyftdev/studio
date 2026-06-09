'use client';

/**
 * @fileOverview Universal Mission Settlement Gateway.
 * High-fidelity public portal for customers to fulfill outstanding mission fares.
 * Synchronized with MeSomb Railway Gateway.
 */

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, onSnapshot, serverTimestamp, collection, addDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { 
    ArrowLeft, 
    Wallet, 
    Zap, 
    ShieldCheck, 
    Smartphone, 
    Loader2, 
    ArrowRight, 
    Car, 
    Package, 
    Utensils, 
    Star,
    CheckCircle2
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { initiateRailwayPayment, PAYMENT_ERROR_MESSAGES } from '@/lib/payment';
import { validateSettleForm, mapServerError } from '@/lib/payment-validation';

function SettleContent() {
    const params = useParams();
    const router = useRouter();
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    const missionType = params.type as string;
    const missionId = params.id as string;

    const [missionData, setMissionData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isProcessing, setIsProcessing] = useState(false);
    const [momoNumber, setMomoNumber] = useState('');
    const [momoService, setMomoService] = useState<'MTN' | 'ORANGE'>('MTN');
    const [paymentStatus, setPaymentStatus] = useState<'idle' | 'waiting_ussd' | 'success'>('idle');
    const [momoError, setMomoError] = useState('');

    useEffect(() => {
        if (!firestore || !missionId || !missionType) return;

        const collectionName = missionType === 'food' ? 'food_orders' : (missionType === 'ride' ? 'rides' : 'parcels');
        const unsub = onSnapshot(doc(firestore, collectionName, missionId), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                setMissionData(data);
                if (data.paymentStatus === 'paid') setPaymentStatus('success');
                setIsLoading(false);
            } else {
                setIsLoading(false);
                toast({ variant: 'destructive', title: "Manifest Not Found" });
            }
        });

        return () => unsub();
    }, [firestore, missionId, missionType, toast]);

    useEffect(() => {
        if (user?.phoneNumber && !momoNumber) setMomoNumber(user.phoneNumber);
    }, [user, momoNumber]);

    const handleSettle = async () => {
        if (!user || !firestore || !missionData) return;

        // ── Client-side validation ──
        const amount = Number(missionData.fare || missionData.price || missionData.totalAmount || 0);
        const validation = validateSettleForm({ momoNumber, amount });
        if (!validation.valid) {
            setMomoError(validation.errors.momoNumber ?? validation.summary ?? 'Please check your details.');
            return;
        }
        setMomoError('');

        setIsProcessing(true);
        setPaymentStatus('waiting_ussd');

        try {
            const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
                userId: user.uid,
                amount,
                type: "SETTLEMENT",
                status: "PENDING",
                details: `${missionType.toUpperCase()} Mission Settlement`,
                missionMetadata: { type: missionType, id: missionId },
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });

            await initiateRailwayPayment({
                paymentRequestId: requestRef.id,
                userId: user.uid,
                amount,
                phoneNumber: momoNumber,
                service: momoService,
                serviceType: missionType,
                missionId: missionId
            });

            const unsub = onSnapshot(requestRef, (snap) => {
                const state = snap.data();
                if (state?.status === 'SUCCESS') {
                    setPaymentStatus('success');
                    toast({ title: "Settlement Synchronized", description: "Mission has been fully authorized." });
                    unsub();
                } else if (state?.status === 'FAILED') {
                    setPaymentStatus('idle');
                    setIsProcessing(false);
                    toast({ variant: 'destructive', title: "Settlement Failed", description: state.failureReason || "Gateway rejected the prompt." });
                    unsub();
                }
            });

        } catch (e: any) {
            const msg = mapServerError(e?.code) ?? PAYMENT_ERROR_MESSAGES.NETWORK_ERROR;
            toast({ variant: 'destructive', title: "Payment failed", description: msg });
            setPaymentStatus('idle');
            setIsProcessing(false);
        }
    };

    if (isLoading || isUserLoading) return <LoadingSpinner />;
    if (!missionData) return null;

    const amount = Number(missionData.fare || missionData.price || missionData.totalAmount || 0);

    return (
        <div className="min-h-screen bg-background text-foreground font-display flex flex-col animate-in fade-in duration-1000">
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 pt-12 pb-4 flex items-center">
                <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
                    <ArrowLeft size={20} />
                </Button>
                <div className="flex flex-col ml-4">
                    <h1 className="text-sm font-black uppercase tracking-tighter">Settle Mission</h1>
                    <span className="text-[10px] font-bold text-primary uppercase tracking-widest opacity-70">Secure Settlement Node</span>
                </div>
            </header>
            <div className="flex-1 flex flex-col items-center justify-center p-6">
            <div className="w-full max-w-md space-y-8">
                
                {paymentStatus === 'success' ? (
                    <div className="bg-card rounded-[3rem] p-10 border-2 border-green-500 shadow-2xl text-center space-y-8 animate-in zoom-in-95 duration-700">
                        <div className="relative mx-auto w-fit">
                            <div className="absolute inset-0 bg-green-500/20 rounded-full blur-3xl animate-pulse"></div>
                            <div className="relative size-24 rounded-[2rem] bg-green-500/10 flex items-center justify-center text-green-600 border border-green-500/20">
                                <CheckCircle2 size={56} strokeWidth={2.5} />
                            </div>
                        </div>
                        <div className="space-y-3">
                            <h2 className="text-3xl font-black uppercase tracking-tighter">Settlement Complete</h2>
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                                Your mission manifest is now fully authorized and synchronized with the grid.
                            </p>
                        </div>
                        <Button className="w-full h-16 rounded-2xl font-black uppercase tracking-widest text-xs" onClick={() => router.push('/user/dashboard')}>
                            Return to Hub
                        </Button>
                    </div>
                ) : (
                    <>
                        <div className="text-center space-y-3">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black uppercase tracking-widest mb-2">
                                <ShieldCheck size={12} /> Secure Settlement Node
                            </div>
                            <h1 className="text-4xl font-black uppercase tracking-tighter leading-none">Complete <br/> Your Mission</h1>
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest opacity-60">Authorize pending fare for mission #{missionId.substring(0,8)}</p>
                        </div>

                        <div className="bg-card rounded-[3rem] p-8 border border-border/50 shadow-2xl space-y-8 relative overflow-hidden group">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                            
                            <div className="flex justify-between items-center bg-secondary/30 p-6 rounded-[2rem] border border-border/50 shadow-inner">
                                <div>
                                    <span className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-60 block">Outstanding</span>
                                    <h2 className="text-4xl font-black tracking-tighter text-foreground mt-1">₣ {amount.toLocaleString()}</h2>
                                </div>
                                <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                                    {missionType === 'ride' ? <Car size={28} /> : (missionType === 'food' ? <Utensils size={28} /> : <Package size={28} />)}
                                </div>
                            </div>

                            {paymentStatus === 'waiting_ussd' ? (
                                <div className="py-10 text-center space-y-6 animate-in fade-in duration-700">
                                    <div className="size-20 rounded-[1.5rem] bg-secondary flex items-center justify-center text-primary mx-auto animate-bounce">
                                        <Smartphone size={40} />
                                    </div>
                                    <div className="space-y-2">
                                        <h3 className="font-black text-lg uppercase tracking-tighter">Handshake Active</h3>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase leading-relaxed px-10">
                                            Please authorize the USSD prompt on your handset to synchronize the payment.
                                        </p>
                                    </div>
                                    <Loader2 className="animate-spin size-6 mx-auto text-primary opacity-40" />
                                </div>
                            ) : (
                                <div className="space-y-8">
                                    <div className="grid grid-cols-2 gap-4">
                                        <button 
                                            onClick={() => setMomoService('MTN')}
                                            className={cn(
                                                "flex flex-col items-center gap-3 p-5 rounded-2xl border-2 transition-all duration-500",
                                                momoService === 'MTN' ? "bg-primary/5 border-primary shadow-lg" : "bg-secondary/30 border-transparent opacity-40"
                                            )}
                                        >
                                            <Image src="/logos/mtn.svg" alt="MTN" width={32} height={32} />
                                            <span className="text-[10px] font-black uppercase tracking-widest">MTN MOMO</span>
                                        </button>
                                        <button 
                                            onClick={() => setMomoService('ORANGE')}
                                            className={cn(
                                                "flex flex-col items-center gap-3 p-5 rounded-2xl border-2 transition-all duration-500",
                                                momoService === 'ORANGE' ? "bg-primary/5 border-primary shadow-lg" : "bg-secondary/30 border-transparent opacity-40"
                                            )}
                                        >
                                            <Image src="/logos/orange.svg" alt="Orange" width={32} height={32} />
                                            <span className="text-[10px] font-black uppercase tracking-widest">ORANGE MONEY</span>
                                        </button>
                                    </div>

                                    <div className="space-y-3">
                                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Payment Handset Number</Label>
                                        <div className="relative group">
                                            <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                            <Input 
                                                className={cn("h-16 pl-12 rounded-2xl bg-secondary/50 border-none font-black text-2xl tracking-[0.3em] shadow-inner focus:ring-1 focus:ring-primary/20", momoError && "ring-2 ring-destructive/60")}
                                                placeholder="6XX XXX XXX" 
                                                value={momoNumber} 
                                                onChange={(e) => { setMomoNumber(e.target.value); if (momoError) setMomoError(''); }} 
                                            />
                                        </div>
                                        {momoError && (
                                            <p className="text-[11px] font-bold text-destructive px-1 animate-in slide-in-from-top-1 duration-200">{momoError}</p>
                                        )}
                                    </div>

                                    <Button 
                                        onClick={handleSettle}
                                        disabled={isProcessing || !momoNumber}
                                        className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-xs uppercase tracking-[0.2em] shadow-2xl shadow-primary/40 flex items-center justify-between px-8 transition-all active:scale-[0.98] group relative overflow-hidden"
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                                        <span className="relative z-10">{isProcessing ? 'Syncing...' : 'Authorize Settle'}</span>
                                        <ArrowRight size={20} className="relative z-10 group-hover:translate-x-1 transition-transform" />
                                    </Button>
                                </div>
                            )}
                        </div>

                        <div className="flex flex-col items-center gap-4 text-center opacity-40 grayscale group">
                            <ShieldCheck size={24} className="group-hover:text-primary transition-colors duration-700" />
                            <p className="text-[9px] font-black uppercase tracking-[0.4em] leading-relaxed px-10">
                                Protected by EataPay • Protocol AM-04
                            </p>
                        </div>
                    </>
                )}
            </div>
            </div>
        </div>
    );
}

export default function PublicSettlementPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <SettleContent />
        </Suspense>
    );
}
