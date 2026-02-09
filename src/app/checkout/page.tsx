'use client';

import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
    ArrowLeft, 
    Wallet, 
    Check, 
    X, 
    Sparkles, 
    Receipt, 
    ShieldCheck, 
    Smartphone, 
    Loader2, 
    CheckCircle2, 
    ArrowRight, 
    Tag,
    SmartphoneNfc,
    CreditCard
} from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { doc, collection, writeBatch, serverTimestamp, increment, getDoc, arrayUnion, onSnapshot } from 'firebase/firestore';
import { getDatabase, ref, set } from 'firebase/database';
import { useToast } from '@/hooks/use-toast';
import { Suspense } from 'react';
import { validatePromoCode } from '@/lib/promo-engine';
import LoadingSpinner from '@/components/loading-spinner';
import { useCart } from '@/context/cart-context';
import { processPayment } from '@/ai/flows/payment-flow';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

type UserWallet = {
    balance: number;
    points: number;
};

type LoyaltyConfig = {
    accrualRate: number;
    redemptionRate: number;
    pointsName: string;
};

type TaxConfig = {
    enabled: boolean;
    rate: number;
};

export function CheckoutFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const { toast } = useToast();
  const { cart, cartTotal, clearCart } = useCart();

  const [serviceType, setServiceType] = useState('');
  const [baseFare, setBaseFare] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'waiting_ussd' | 'verifying' | 'finalizing'>('idle');
  
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'momo'>('wallet');
  const [momoNumber, setMomoNumber] = useState(user?.phoneNumber || '');
  const [momoService, setMomoService] = useState<'MTN' | 'ORANGE'>('MTN');

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const loyaltyConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/loyalty', 'config');
  }, [firestore]);

  const parcelConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/parcels', 'config');
  }, [firestore]);

  const taxConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/tax', 'config');
  }, [firestore]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<UserWallet>(walletRef);
  const { data: loyaltyConfig, isLoading: isLoyaltyLoading } = useDoc<LoyaltyConfig>(loyaltyConfigRef);
  const { data: taxConfig, isLoading: isTaxLoading } = useDoc<TaxConfig>(taxConfigRef);
  const { data: parcelConfig } = useDoc<any>(parcelConfigRef);

  useEffect(() => {
    const type = searchParams.get('type');
    const fare = searchParams.get('fare');

    if (type) {
        setServiceType(type);
        if (type === 'Food') {
            setBaseFare(cartTotal);
        } else if (fare) {
            setBaseFare(parseFloat(fare));
        }
    }
  }, [searchParams, cartTotal]);

  const subtotal = serviceType === 'Food' ? cartTotal : baseFare;
  
  const deliveryFee = useMemo(() => {
      if (serviceType !== 'Food') return 0;
      if (!parcelConfig?.weightTiers?.length) return 500;
      return parcelConfig.weightTiers[0].baseFare;
  }, [serviceType, parcelConfig]);

  const platformTax = useMemo(() => {
      if (!taxConfig?.enabled || !taxConfig?.rate) return 0;
      return subtotal * (taxConfig.rate / 100);
  }, [subtotal, taxConfig]);

  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const totalAmount = Math.max(0, subtotal + platformTax + deliveryFee - discount);

  const hasBalance = (walletData?.balance ?? 0) >= totalAmount;

  // Auto-selection logic based on balance
  useEffect(() => {
      if (!isWalletLoading && walletData) {
          if (hasBalance) {
              setPaymentMethod('wallet');
          } else {
              setPaymentMethod('momo');
          }
      }
  }, [hasBalance, isWalletLoading, walletData]);

  const handleApplyPromo = async () => {
    if (!promoCode || !firestore || !user) return;
    setIsValidatingPromo(true);
    const normalizedType = serviceType === 'Bus' ? 'Bus' : (serviceType === 'Food' ? 'Food' : 'Rides');
    try {
        const result = await validatePromoCode(firestore, promoCode, user.uid, normalizedType, subtotal);
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!", description: `You saved ₣${result.discountAmount?.toLocaleString()}` });
        } else {
            toast({ variant: 'destructive', title: "Promo Rejected", description: result.error });
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: "Validation Error", description: error.message });
    } finally {
        setIsValidatingPromo(false);
    }
  };

  const finalizeMissionRegistration = async () => {
    if (!user || !firestore || !firebaseApp) return;
    
    const batch = writeBatch(firestore);
    const accrualRate = loyaltyConfig?.accrualRate || 1;
    const starPoints = Math.floor(totalAmount * accrualRate);

    const transactionRef = doc(collection(firestore, 'users', user.uid, 'transactions'));
    batch.set(transactionRef, {
        id: transactionRef.id,
        userId: user.uid,
        amount: totalAmount,
        type: 'payment',
        status: 'completed',
        serviceType: serviceType || 'Service',
        details: `Mission Settlement via ${paymentMethod === 'wallet' ? 'Wallet' : 'Direct MoMo'}`,
        transactionDate: serverTimestamp(),
        promoApplied: appliedPromo ? appliedPromo.promo.code : null,
        discount: discount,
        loyaltyEarned: starPoints,
        taxPaid: platformTax,
        taxRate: taxConfig?.enabled ? taxConfig.rate : 0
    });

    if (walletRef) {
        batch.update(walletRef, { 
            points: increment(starPoints),
            updatedAt: serverTimestamp() 
        });
    }

    let redirectUrl = '/dashboard';

    if (serviceType === 'Food') {
        const vendorId = searchParams.get('vendorId') || (cart.length > 0 ? cart[0].vendorId : null);
        if (vendorId) {
            const orderRef = doc(collection(firestore, 'food_orders'));
            const orderData = {
                id: orderRef.id,
                userId: user.uid,
                vendorId: vendorId,
                items: cart.map(item => ({ id: item.id, name: item.name, price: item.price, quantity: item.quantity })),
                totalAmount: totalAmount,
                status: 'pending',
                orderDate: serverTimestamp(),
                deliveryAddress: 'Eatalyft Hub Node',
                customerName: user.displayName || 'Guest Passenger',
            };
            batch.set(orderRef, orderData);
            const rtdb = getDatabase(firebaseApp);
            await set(ref(rtdb, `pending_orders/${vendorId}/${orderRef.id}`), { ...orderData, orderDate: Date.now() });
            clearCart();
            redirectUrl = '/dashboard';
        }
    } else if (serviceType === 'Bus') {
        const tripId = searchParams.get('tripId');
        const seats = searchParams.get('seats')?.split(',') || [];
        if (tripId && seats.length > 0) {
            const bookingRef = doc(collection(firestore, 'bus'));
            const tripRef = doc(firestore, 'trips', tripId);
            const tripSnap = await getDoc(tripRef);
            const tripData = tripSnap.data();
            batch.set(bookingRef, {
                id: bookingRef.id,
                userId: user.uid,
                customerName: user.displayName || 'Guest Passenger',
                tripId,
                busId: tripData?.busNumber || 'TBD',
                from: tripData?.origin || 'Unknown',
                to: tripData?.destination || 'Unknown',
                busClass: tripData?.busClass || 'classic',
                seatNumber: seats.join(', '),
                price: totalAmount,
                status: 'booked',
                departureDate: tripData?.departureAt || serverTimestamp(),
                createdAt: serverTimestamp(),
            });
            batch.update(tripRef, {
                occupancy: increment(seats.length),
                bookedSeats: arrayUnion(...seats),
                updatedAt: serverTimestamp()
            });
            redirectUrl = `/bus/success/${bookingRef.id}`;
        }
    } else if (serviceType === 'Ride') {
        const rideId = searchParams.get('rideId');
        if (rideId) {
            const rideRef = doc(firestore, 'rides', rideId);
            batch.update(rideRef, { status: 'searching', updatedAt: serverTimestamp() });
            redirectUrl = `/ride/${rideId}`;
        }
    } else if (serviceType === 'Parcel') {
        const parcelId = searchParams.get('parcelId');
        if (parcelId) {
            const parcelRef = doc(firestore, 'parcels', parcelId);
            batch.update(parcelRef, { status: 'requested', updatedAt: serverTimestamp() });
            redirectUrl = `/parcel/${parcelId}`;
        }
    }

    if (appliedPromo) {
        const promoRef = doc(firestore, 'promo_codes', appliedPromo.promo.id);
        batch.update(promoRef, { usedCount: increment(1) });
        const usageRef = doc(firestore, 'promo_usage', `${appliedPromo.promo.id}_${user.uid}`);
        batch.set(usageRef, { 
            promoId: appliedPromo.promo.id, 
            userId: user.uid, 
            usedCount: increment(1), 
            lastUsedAt: serverTimestamp() 
        }, { merge: true });
    }

    try {
        await batch.commit();
        router.push(redirectUrl);
    } catch (err: any) {
        toast({ variant: 'destructive', title: 'Mission Sync Failure', description: err.message });
    }
  };

  const handleWalletPayment = async () => {
    if (!user || !firestore || !walletRef || !hasBalance) return;
    setIsProcessing(true);
    setPaymentStatus('finalizing');
    try {
        const batch = writeBatch(firestore);
        batch.update(walletRef, { balance: increment(-totalAmount), updatedAt: serverTimestamp() });
        await batch.commit();
        await finalizeMissionRegistration();
        toast({ title: "Settlement Confirmed", description: "Payment deducted from wallet." });
    } catch (error: any) {
        toast({ title: "Payment Failed", description: error.message, variant: 'destructive' });
        setPaymentStatus('idle');
    } finally {
        setIsProcessing(false);
    }
  };

  const handleDirectMeSombPay = async () => {
    if (!user || !firestore || !momoNumber) return;
    setIsProcessing(true);
    setPaymentStatus('waiting_ussd');
    try {
        const result = await processPayment({
            userId: user.uid,
            payer: momoNumber,
            amount: totalAmount,
            service: momoService
        });
        if (result.success && result.transactionId) {
            toast({ title: "USSD Prompt Dispatched", description: "Please approve the payment on your phone." });
            const txRef = doc(firestore, 'transactions', result.transactionId);
            const unsubscribe = onSnapshot(txRef, (snap) => {
                if (snap.exists()) {
                    const data = snap.data();
                    if (data?.status === 'completed') {
                        setPaymentStatus('finalizing');
                        unsubscribe();
                        finalizeMissionRegistration();
                    } else if (data?.status === 'failed') {
                        setPaymentStatus('idle');
                        setIsProcessing(false);
                        unsubscribe();
                        toast({ variant: 'destructive', title: 'Payment Failed', description: 'Transaction declined.' });
                    }
                }
            });
        } else {
            throw new Error(result.error || "Gateway initialization failed.");
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: "Sync Failed", description: error.message });
        setPaymentStatus('idle');
        setIsProcessing(false);
    }
  };

  const handleProcessTotal = () => {
      if (paymentMethod === 'wallet') {
          handleWalletPayment();
      } else {
          handleDirectMeSombPay();
      }
  };

  if (isUserLoading || isWalletLoading || isLoyaltyLoading || isTaxLoading) return <LoadingSpinner />;
  if (!user) { router.push('/login'); return null; }

  return (
     <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-background font-display max-w-md mx-auto border-x shadow-2xl animate-in fade-in duration-700">
      <header className="flex items-center justify-between p-4 sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b">
        <Button variant="ghost" size="icon" className="rounded-full h-10 w-10 bg-secondary/50" onClick={() => router.back()}>
          <ArrowLeft size={20} />
        </Button>
        <h2 className="text-sm font-black uppercase tracking-[0.3em]">Settlement</h2>
        <div className="size-10" />
      </header>

      <main className="flex-1 pb-40 px-6">
        {paymentStatus !== 'idle' ? (
            <div className="flex flex-col items-center justify-center py-20 text-center animate-in zoom-in-95 duration-700">
                <div className="relative mb-8">
                    <div className="absolute inset-0 bg-primary/20 rounded-full blur-2xl animate-pulse"></div>
                    <div className="relative size-24 rounded-[2rem] bg-secondary flex items-center justify-center border border-primary/20 shadow-2xl">
                        {paymentStatus === 'waiting_ussd' ? <Smartphone className="size-10 text-primary animate-bounce" /> : <Loader2 className="size-10 text-primary animate-spin" />}
                    </div>
                </div>
                <h2 className="text-2xl font-black uppercase tracking-tighter">
                    {paymentStatus === 'waiting_ussd' ? 'USSD Sync Active' : 'Finalizing Mission'}
                </h2>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest mt-2 max-w-[200px] leading-relaxed">
                    {paymentStatus === 'waiting_ussd' 
                        ? 'Check your handset to authorize the ₣' + totalAmount.toLocaleString() + ' transaction.' 
                        : 'Synchronizing manifest with the hub...'}
                </p>
            </div>
        ) : (
            <>
                <section className="flex flex-col items-center justify-center py-10 text-center">
                    <span className="text-[10px] font-black text-muted-foreground mb-2 uppercase tracking-[0.3em] opacity-60">Final Settlement</span>
                    <h1 className="text-5xl font-black tracking-tighter text-primary">₣{totalAmount.toLocaleString()}</h1>
                    <div className="mt-4 flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 shadow-sm">
                        <Sparkles className="size-3 text-amber-500 animate-pulse" />
                        <span className="text-[10px] font-black text-amber-600 uppercase tracking-widest">Rewards Node: +{Math.floor(totalAmount * (loyaltyConfig?.accrualRate || 1))} Pts</span>
                    </div>
                </section>

                <section className="mb-10">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1 mb-4">Payment Protocol</h3>
                    <RadioGroup value={paymentMethod} onValueChange={(val: any) => setPaymentMethod(val)} className="grid grid-cols-1 gap-3">
                        <Label className={cn(
                            "flex items-center justify-between p-5 rounded-3xl border-2 transition-all cursor-pointer group",
                            paymentMethod === 'wallet' ? "border-primary bg-primary/5 shadow-xl shadow-primary/5" : "border-border/50 bg-card opacity-60 grayscale-[0.5]",
                            !hasBalance && "opacity-40"
                        )}>
                            <div className="flex items-center gap-4">
                                <RadioGroupItem value="wallet" disabled={!hasBalance} />
                                <div className={cn("size-10 rounded-2xl flex items-center justify-center transition-colors", paymentMethod === 'wallet' ? "bg-primary text-white" : "bg-secondary")}>
                                    <Wallet size={20} />
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-sm font-black uppercase tracking-tighter">EataPay Wallet</span>
                                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Balance: ₣{walletData?.balance?.toLocaleString() || '0.00'}</span>
                                </div>
                            </div>
                            {!hasBalance && <Badge variant="outline" className="text-[8px] font-black uppercase border-destructive text-destructive">Low Funds</Badge>}
                        </Label>

                        <Label className={cn(
                            "flex items-center justify-between p-5 rounded-3xl border-2 transition-all cursor-pointer group",
                            paymentMethod === 'momo' ? "border-primary bg-primary/5 shadow-xl shadow-primary/5" : "border-border/50 bg-card opacity-60 grayscale-[0.5]"
                        )}>
                            <div className="flex items-center gap-4">
                                <RadioGroupItem value="momo" />
                                <div className={cn("size-10 rounded-2xl flex items-center justify-center transition-colors", paymentMethod === 'momo' ? "bg-primary text-white" : "bg-secondary")}>
                                    <SmartphoneNfc size={20} />
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-sm font-black uppercase tracking-tighter">Direct Mobile Money</span>
                                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">MTN MoMo / Orange Money</span>
                                </div>
                            </div>
                        </Label>
                    </RadioGroup>

                    {paymentMethod === 'momo' && (
                        <div className="mt-6 space-y-4 animate-in slide-in-from-top-2 duration-500">
                            <div className="grid grid-cols-2 gap-3">
                                <Label className={cn("flex items-center gap-3 p-4 rounded-2xl border-2 cursor-pointer transition-all", momoService === 'MTN' ? "border-primary bg-primary/5" : "border-border/50 bg-secondary/30 opacity-60")}>
                                    <input type="radio" className="sr-only" checked={momoService === 'MTN'} onChange={() => setMomoService('MTN')} />
                                    <Image src="/logos/mtn.svg" alt="MTN" width={24} height={24} />
                                    <span className="font-black text-xs uppercase tracking-widest">MTN</span>
                                </Label>
                                <Label className={cn("flex items-center gap-3 p-4 rounded-2xl border-2 cursor-pointer transition-all", momoService === 'ORANGE' ? "border-primary bg-primary/5" : "border-border/50 bg-secondary/30 opacity-60")}>
                                    <input type="radio" className="sr-only" checked={momoService === 'ORANGE'} onChange={() => setMomoService('ORANGE')} />
                                    <Image src="/logos/orange.svg" alt="Orange" width={24} height={24} />
                                    <span className="font-black text-xs uppercase tracking-widest">Orange</span>
                                </Label>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Payer Account Number</Label>
                                <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-black text-xl tracking-[0.2em] shadow-inner focus:ring-1 focus:ring-primary" placeholder="6XX XXX XXX" value={momoNumber} onChange={(e) => setMomoNumber(e.target.value)} />
                            </div>
                        </div>
                    )}
                </section>

                <section className="mb-10">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4 ml-1">Audit Summary</h3>
                    <div className="rounded-[2.5rem] bg-card p-6 space-y-4 border border-border/50 shadow-sm relative overflow-hidden">
                        <div className="flex justify-between items-center text-sm">
                            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{serviceType} Subtotal</span>
                            <span className="font-black text-foreground">₣{subtotal.toLocaleString()}</span>
                        </div>
                        {deliveryFee > 0 && (
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Logistics Fare</span>
                                <span className="font-black text-foreground">₣{deliveryFee.toLocaleString()}</span>
                            </div>
                        )}
                        {taxConfig?.enabled && (
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Platform Tax ({taxConfig.rate}%)</span>
                                <span className="font-black text-foreground">₣{platformTax.toLocaleString()}</span>
                            </div>
                        )}
                        {appliedPromo && (
                            <div className="flex justify-between items-center text-green-500 font-black">
                                <span className="text-[10px] uppercase tracking-widest">Voucher Applied</span>
                                <span>-₣{discount.toLocaleString()}</span>
                            </div>
                        )}
                        <div className="h-px bg-border/50 my-4 border-dashed"></div>
                        <div className="flex justify-between items-end px-1">
                            <span className="text-xs font-black uppercase tracking-[0.2em] text-primary">Total Settlement</span>
                            <span className="text-3xl font-black text-primary tracking-tighter text-right leading-none">₣{totalAmount.toLocaleString()}</span>
                        </div>
                    </div>
                </section>

                <section className="mb-10">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1 mb-4">Voucher Interface</h3>
                    <div className="flex gap-3">
                        <div className="relative flex-1 group">
                            <Tag className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input className="pl-11 h-14 rounded-2xl bg-secondary/50 border-none font-black uppercase tracking-widest text-xs" placeholder="CAMPAIGN CODE" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} disabled={!!appliedPromo || isValidatingPromo}/>
                        </div>
                        {appliedPromo ? (
                            <Button variant="destructive" size="icon" className="h-14 w-14 rounded-2xl" onClick={() => { setAppliedPromo(null); setPromoCode(''); }}><X /></Button>
                        ) : (
                            <Button className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px]" onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo}>{isValidatingPromo ? '...' : 'Verify'}</Button>
                        )}
                    </div>
                </section>
            </>
        )}
      </main>

       <footer className="fixed bottom-0 left-0 right-0 z-50 p-6 bg-background/90 backdrop-blur-xl border-t border-border/50 shadow-2xl">
            <div className="max-w-md mx-auto space-y-6">
                <Button 
                    onClick={handleProcessTotal} 
                    disabled={isProcessing || totalAmount <= 0 || (paymentMethod === 'momo' && !momoNumber)}
                    className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl flex items-center justify-between px-8 shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group overflow-hidden"
                >
                    <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
                    <div className="flex flex-col items-start relative z-10">
                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isProcessing ? "Synchronizing" : "Authorize"}</span>
                        <span className="text-lg font-black uppercase tracking-[0.2em]">{paymentMethod === 'wallet' ? "Confirm Wallet" : "MoMo Pay Sync"}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                        <ArrowRight size={20} />
                    </div>
                </Button>
            </div>
       </footer>
    </div>
  );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <CheckoutFlow />
        </Suspense>
    )
}
