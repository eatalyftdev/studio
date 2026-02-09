'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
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
    CreditCard,
    Shield,
    Activity,
    Info,
    ChevronRight,
    Star,
    Truck,
    Car,
    Bus
} from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { doc, collection, writeBatch, serverTimestamp, increment, getDoc, arrayUnion, onSnapshot, WriteBatch } from 'firebase/firestore';
import { getDatabase, ref, set } from 'firebase/database';
import { useToast } from '@/hooks/use-toast';
import { validatePromoCode } from '@/lib/promo-engine';
import LoadingSpinner from '@/components/loading-spinner';
import { useCart } from '@/context/cart-context';
import { processPayment } from '@/ai/flows/payment-flow';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import BottomNav from '@/components/bottom-nav';
import { assignRideToNearestDriver } from '@/ai/flows/new-ride-flow';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';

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

function CheckoutFlow() {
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

  const applyMissionSettlementToBatch = async (batch: WriteBatch) => {
    if (!user || !firestore || !firebaseApp) return '';
    
    const accrualRate = loyaltyConfig?.accrualRate || 1;
    const starPoints = Math.floor(totalAmount * accrualRate);

    // 1. Generate Order Reference (if Food)
    let generatedOrderId = '';
    if (serviceType === 'Food') {
        const orderRef = doc(collection(firestore, 'food_orders'));
        generatedOrderId = orderRef.id;
        const vendorId = searchParams.get('vendorId') || (cart.length > 0 ? cart[0].vendorId : null);
        
        if (vendorId) {
            const orderData = {
                id: generatedOrderId,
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
            
            // Push to Realtime DB for instant Vendor Alert (Done outside batch since RTDB)
            const rtdb = getDatabase(firebaseApp);
            set(ref(rtdb, `pending_orders/${vendorId}/${generatedOrderId}`), { ...orderData, orderDate: Date.now() });
        }
    }

    // 2. Record Transaction Ledger
    const transactionRef = doc(collection(firestore, 'users', user.uid, 'transactions'));
    batch.set(transactionRef, {
        id: transactionRef.id,
        userId: user.uid,
        amount: totalAmount,
        type: 'payment',
        status: 'completed',
        serviceType: serviceType || 'Service',
        details: `${serviceType} Mission Settlement`,
        transactionDate: serverTimestamp(),
        promoApplied: appliedPromo ? appliedPromo.promo.code : null,
        discount: discount,
        loyaltyEarned: starPoints,
        taxPaid: platformTax,
        taxRate: taxConfig?.enabled ? taxConfig.rate : 0,
        orderId: generatedOrderId || searchParams.get('rideId') || searchParams.get('parcelId') || null,
        method: paymentMethod
    });

    // 3. Update User Rewards Node
    if (walletRef) {
        batch.update(walletRef, { 
            points: increment(starPoints),
            updatedAt: serverTimestamp() 
        });
    }

    if (serviceType === 'Bus') {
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
            generatedOrderId = bookingRef.id;
        }
    } else if (serviceType === 'Ride') {
        const rideId = searchParams.get('rideId');
        if (rideId) {
            const rideRef = doc(firestore, 'rides', rideId);
            batch.update(rideRef, { 
                status: 'searching', 
                paymentStatus: 'paid',
                paymentMethod: 'wallet',
                publicToDrivers: true,
                updatedAt: serverTimestamp() 
            });
            
            // Sync to RTDB for drivers
            const rtdb = getDatabase(firebaseApp);
            const rideSnap = await getDoc(rideRef);
            if (rideSnap.exists()) {
                set(ref(rtdb, `pending_rides/${rideId}`), { ...rideSnap.data(), status: 'searching' });
            }
        }
    } else if (serviceType === 'Parcel') {
        const parcelId = searchParams.get('parcelId');
        if (parcelId) {
            const parcelRef = doc(firestore, 'parcels', parcelId);
            batch.update(parcelRef, { 
                status: 'requested', 
                paymentStatus: 'paid',
                paymentMethod: 'wallet',
                publicToAgents: true,
                updatedAt: serverTimestamp() 
            });

            // Sync to RTDB for agents
            const rtdb = getDatabase(firebaseApp);
            const parcelSnap = await getDoc(parcelRef);
            if (parcelSnap.exists()) {
                set(ref(rtdb, `pending_parcels/${parcelId}`), { ...parcelSnap.data(), status: 'requested' });
            }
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

    return generatedOrderId;
  };

  const handleWalletPayment = async () => {
    if (!user || !firestore || !walletRef || !hasBalance) return;
    setIsProcessing(true);
    setPaymentStatus('finalizing');
    try {
        const batch = writeBatch(firestore);
        
        // 1. Deduct balance
        batch.update(walletRef, { 
            balance: increment(-totalAmount), 
            updatedAt: serverTimestamp() 
        });
        
        // 2. Apply all mission registration nodes to this atomic batch
        const orderId = await applyMissionSettlementToBatch(batch);
        
        // 3. Commit ATOMICALLY
        await batch.commit();

        // 4. Trigger background assignment flows
        if (serviceType === 'Ride') {
            const rideId = searchParams.get('rideId');
            if (rideId) assignRideToNearestDriver({ rideId }).catch(console.error);
        } else if (serviceType === 'Parcel') {
            const parcelId = searchParams.get('parcelId');
            if (parcelId) autoAssignParcel({ parcelId }).catch(console.error);
        }

        // 5. Navigate to appropriate feedback node
        let redirectUrl = '/dashboard';
        if (serviceType === 'Bus' && orderId) redirectUrl = `/bus/success/${orderId}`;
        else if (serviceType === 'Ride') redirectUrl = `/ride/${searchParams.get('rideId')}`;
        else if (serviceType === 'Parcel') redirectUrl = `/parcel/${searchParams.get('parcelId')}`;
        
        if (serviceType === 'Food') clearCart();
        
        toast({ title: "Settlement Confirmed", description: "Mission intelligence synchronized." });
        router.push(redirectUrl);

    } catch (error: any) {
        toast({ title: "Settlement Failed", description: error.message, variant: 'destructive' });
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
            service: momoService,
            serviceType: serviceType || 'Mission Settlement',
            details: `${serviceType} Direct Settlement`
        });

        if (result.success && result.transactionId) {
            toast({ title: "USSD Prompt Dispatched", description: "Verify on your primary handset." });
            const txRef = doc(firestore, 'transactions', result.transactionId);
            
            const unsubscribe = onSnapshot(txRef, 
                async (snap) => {
                    if (snap.exists()) {
                        const data = snap.data();
                        if (data?.status === 'completed') {
                            setPaymentStatus('finalizing');
                            unsubscribe();
                            
                            // For MeSomb, we run the mission provisioning in a new batch
                            const batch = writeBatch(firestore);
                            const orderId = await applyMissionSettlementToBatch(batch);
                            await batch.commit();

                            if (serviceType === 'Ride') {
                                const rideId = searchParams.get('rideId');
                                if (rideId) assignRideToNearestDriver({ rideId }).catch(console.error);
                            } else if (serviceType === 'Parcel') {
                                const parcelId = searchParams.get('parcelId');
                                if (parcelId) autoAssignParcel({ parcelId }).catch(console.error);
                            }

                            let redirectUrl = '/dashboard';
                            if (serviceType === 'Bus' && orderId) redirectUrl = `/bus/success/${orderId}`;
                            else if (serviceType === 'Ride') redirectUrl = `/ride/${searchParams.get('rideId')}`;
                            else if (serviceType === 'Parcel') redirectUrl = `/parcel/${searchParams.get('parcelId')}`;
                            
                            if (serviceType === 'Food') clearCart();
                            router.push(redirectUrl);
                        } else if (data?.status === 'failed') {
                            setPaymentStatus('idle');
                            setIsProcessing(false);
                            unsubscribe();
                            toast({ variant: 'destructive', title: 'Payment Failed', description: 'Handshake rejected by network.' });
                        }
                    }
                },
                (error) => {
                    console.debug("FCM: Handshake wait...");
                }
            );
        } else {
            throw new Error(result.error || "Gateway failure.");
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

  const getServiceIcon = () => {
      switch(serviceType) {
          case 'Ride': return <Car size={20} />;
          case 'Food': return <Utensils size={20} />;
          case 'Parcel': return <Truck size={20} />;
          case 'Bus': return <Bus size={20} />;
          default: return <Activity size={20} />;
      }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background font-display selection:bg-primary selection:text-white">
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div>
                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Settlement Hub</span>
                <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Checkout</h1>
            </div>
        </div>
        <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/5 border border-green-500/20 text-green-500 text-[10px] font-black uppercase tracking-widest animate-pulse shadow-sm">
                <div className="size-2 bg-green-500 rounded-full"></div>
                Secure Node
            </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12">
        {paymentStatus !== 'idle' ? (
            <div className="max-w-md mx-auto py-20 text-center animate-in zoom-in-95 duration-700">
                <div className="relative mb-10 mx-auto w-fit">
                    <div className="absolute inset-0 bg-primary/20 rounded-full blur-[60px] animate-pulse"></div>
                    <div className="relative size-32 rounded-[2.5rem] bg-secondary flex items-center justify-center border border-primary/20 shadow-2xl">
                        {paymentStatus === 'waiting_ussd' ? (
                            <Smartphone className="size-14 text-primary animate-bounce" />
                        ) : (
                            <Loader2 className="size-14 text-primary animate-spin" />
                        )}
                    </div>
                </div>
                <h2 className="text-3xl font-black uppercase tracking-tighter">
                    {paymentStatus === 'waiting_ussd' ? 'USSD Sync Active' : 'Commiting Mission'}
                </h2>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-widest mt-4 max-w-[280px] mx-auto leading-relaxed opacity-60">
                    {paymentStatus === 'waiting_ussd' 
                        ? 'Authorize the ₣' + totalAmount.toLocaleString() + ' transaction on your primary handset.' 
                        : 'Finalizing mission manifests across the node cluster...'}
                </p>
                <div className="mt-12 flex justify-center gap-4 opacity-30 grayscale">
                    <ShieldCheck size={20} />
                    <Activity size={20} />
                    <CheckCircle2 size={20} />
                </div>
            </div>
        ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                
                {/* Left Section: Payment and Details */}
                <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                    
                    <section className="flex flex-col items-center justify-center py-10 md:py-16 bg-secondary/30 rounded-[3rem] border border-border/50 shadow-inner relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-48 bg-primary/5 rounded-full blur-[80px]"></div>
                        <span className="text-[10px] font-black text-muted-foreground mb-3 uppercase tracking-[0.4em] opacity-60 relative z-10">Balance Required</span>
                        <h1 className="text-6xl md:text-7xl font-black tracking-tighter text-primary relative z-10">₣{totalAmount.toLocaleString()}</h1>
                        <div className="mt-6 flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 shadow-sm relative z-10 group-hover:scale-105 transition-transform duration-500">
                            <Sparkles className="size-4 text-amber-500 animate-pulse" />
                            <span className="text-[10px] font-black text-amber-600 uppercase tracking-[0.2em]">Rewards Accrual: +{Math.floor(totalAmount * (loyaltyConfig?.accrualRate || 1))} Pts</span>
                        </div>
                    </section>

                    <section className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Payment Protocol</h3>
                        <RadioGroup value={paymentMethod} onValueChange={(val: any) => setPaymentMethod(val)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Label className={cn(
                                "flex flex-col items-start gap-6 p-8 rounded-[2.5rem] border-2 transition-all duration-500 cursor-pointer group relative overflow-hidden",
                                paymentMethod === 'wallet' ? "border-primary bg-primary/5 shadow-2xl shadow-primary/5" : "border-border/50 bg-card hover:bg-secondary/50",
                                !hasBalance && "opacity-40 cursor-not-allowed"
                            )}>
                                <div className="flex justify-between items-start w-full relative z-10">
                                    <div className={cn("size-12 rounded-2xl flex items-center justify-center transition-all duration-500", paymentMethod === 'wallet' ? "bg-primary text-white shadow-lg shadow-primary/30" : "bg-secondary")}>
                                        <Wallet size={24} />
                                    </div>
                                    <RadioGroupItem value="wallet" disabled={!hasBalance} className="mt-1" />
                                </div>
                                <div className="space-y-1 relative z-10">
                                    <span className="text-lg font-black uppercase tracking-tighter text-foreground">EataPay Wallet</span>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
                                        Current: ₣{walletData?.balance?.toLocaleString() || '0.00'}
                                    </p>
                                </div>
                                {!hasBalance && <Badge variant="outline" className="absolute top-8 right-8 text-[8px] font-black uppercase border-destructive text-destructive">Low Funds</Badge>}
                                <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </Label>

                            <Label className={cn(
                                "flex flex-col items-start gap-6 p-8 rounded-[2.5rem] border-2 transition-all duration-500 cursor-pointer group relative overflow-hidden",
                                paymentMethod === 'momo' ? "border-primary bg-primary/5 shadow-2xl shadow-primary/5" : "border-border/50 bg-card hover:bg-secondary/50"
                            )}>
                                <div className="flex justify-between items-start w-full relative z-10">
                                    <div className={cn("size-12 rounded-2xl flex items-center justify-center transition-all duration-500", paymentMethod === 'momo' ? "bg-primary text-white shadow-lg shadow-primary/30" : "bg-secondary")}>
                                        <SmartphoneNfc size={24} />
                                    </div>
                                    <RadioGroupItem value="momo" className="mt-1" />
                                </div>
                                <div className="space-y-1 relative z-10">
                                    <span className="text-lg font-black uppercase tracking-tighter text-foreground">Direct MoMo</span>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">MTN / Orange Money</p>
                                </div>
                                <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </Label>
                        </RadioGroup>

                        {paymentMethod === 'momo' && (
                            <div className="mt-8 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-8 animate-in slide-in-from-top-4 duration-700">
                                <div className="grid grid-cols-2 gap-4">
                                    <Label className={cn(
                                        "flex items-center justify-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all duration-500 font-black text-xs uppercase tracking-widest shadow-sm",
                                        momoService === 'MTN' ? "border-primary bg-background shadow-lg shadow-primary/5" : "border-border/50 bg-secondary/20 opacity-60 hover:opacity-100"
                                    )}>
                                        <input type="radio" className="sr-only" checked={momoService === 'MTN'} onChange={() => setMomoService('MTN')} />
                                        <Image src="/logos/mtn.svg" alt="MTN" width={28} height={28} />
                                        MTN
                                    </Label>
                                    <Label className={cn(
                                        "flex items-center justify-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all duration-500 font-black text-xs uppercase tracking-widest shadow-sm",
                                        momoService === 'ORANGE' ? "border-primary bg-background shadow-lg shadow-primary/5" : "border-border/50 bg-secondary/20 opacity-60 hover:opacity-100"
                                    )}>
                                        <input type="radio" className="sr-only" checked={momoService === 'ORANGE'} onChange={() => setMomoService('ORANGE')} />
                                        <Image src="/logos/orange.svg" alt="Orange" width={28} height={28} />
                                          <span className="font-black text-xs uppercase tracking-widest">Orange</span>
                                    </Label>
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Payer Terminal Number</Label>
                                    <div className="relative group">
                                        <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        <Input className="h-16 pl-12 rounded-2xl bg-background border-border/50 font-black text-2xl tracking-[0.3em] shadow-inner focus:ring-1 focus:ring-primary transition-all" placeholder="6XX XXX XXX" value={momoNumber} onChange={(e) => setMomoNumber(e.target.value)} />
                                    </div>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest ml-1 opacity-60 italic">USSD prompt will be sent to this mobile node.</p>
                                </div>
                            </div>
                        )}
                    </section>

                    <section className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Voucher Interface</h3>
                        <div className="bg-card rounded-[2.5rem] p-2 border border-border/50 shadow-sm flex gap-3 group focus-within:border-primary/30 transition-all duration-500">
                            <div className="relative flex-1 group/input">
                                <Tag className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within/input:text-primary transition-colors" />
                                <Input className="pl-14 h-14 bg-secondary/50 border-none rounded-2xl font-black uppercase tracking-[0.3em] text-xs focus-visible:ring-0" placeholder="ENTER CAMPAIGN CODE" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} disabled={!!appliedPromo || isValidatingPromo}/>
                            </div>
                            {appliedPromo ? (
                                <Button variant="destructive" size="icon" className="h-14 w-14 rounded-2xl shadow-lg shadow-destructive/20 active:scale-95" onClick={() => { setAppliedPromo(null); setPromoCode(''); }}><X /></Button>
                            ) : (
                                <Button className={cn("h-14 px-10 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20 active:scale-[0.98] transition-all", !promoCode && "opacity-50")} onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo}>
                                    {isValidatingPromo ? 'Syncing...' : 'Authorize'}
                                </Button>
                            )}
                        </div>
                    </section>
                </div>

                {/* Right Section: Audit Summary */}
                <div className="lg:col-span-5 space-y-8 animate-in fade-in slide-in-from-right-4 duration-1000">
                    <div className="sticky top-28 space-y-8">
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Mission Intelligence</h3>
                            <div className="rounded-[3rem] bg-card p-10 space-y-8 border border-border/50 shadow-2xl relative overflow-hidden group">
                                <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                                <div className="absolute -right-10 -bottom-10 size-48 bg-primary/5 rounded-full blur-[80px]"></div>
                                
                                <div className="space-y-6">
                                    <div className="flex justify-between items-center text-sm">
                                        <div className="flex items-center gap-3">
                                            <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground">{getServiceIcon()}</div>
                                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">{serviceType} Base Ledger</span>
                                        </div>
                                        <span className="font-black text-foreground">₣{subtotal.toLocaleString()}</span>
                                    </div>
                                    {deliveryFee > 0 && (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground"><Truck size={16}/></div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">E-send Fare Node</span>
                                            </div>
                                            <span className="font-black text-foreground">₣{deliveryFee.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {taxConfig?.enabled && (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-primary/5 flex items-center justify-center text-primary"><Receipt size={16}/></div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Platform Tax ({taxConfig.rate}%)</span>
                                            </div>
                                            <span className="font-black text-primary">₣{platformTax.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {appliedPromo && (
                                        <div className="flex justify-between items-center text-green-500 font-black animate-in zoom-in-95 duration-500">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-green-500/10 flex items-center justify-center"><Tag size={16}/></div>
                                                <span className="text-[10px] uppercase tracking-widest">Voucher Applied</span>
                                            </div>
                                            <span className="text-base tracking-tighter">-₣{discount.toLocaleString()}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="h-px bg-border/50 my-8 border-dashed"></div>
                                
                                <div className="flex justify-between items-end px-1 relative z-10">
                                    <div className="space-y-1">
                                        <span className="text-[10px] font-black uppercase tracking-tighter text-primary">Final Settlement</span>
                                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">Network Authorized</p>
                                    </div>
                                    <span className="text-5xl font-black text-foreground tracking-tighter leading-none">₣{totalAmount.toLocaleString()}</span>
                                </div>

                                <div className="pt-10 flex flex-col gap-4 relative z-10">
                                    <Button 
                                        onClick={handleProcessTotal} 
                                        disabled={isProcessing || totalAmount <= 0 || (paymentMethod === 'momo' && !momoNumber)}
                                        className="w-full h-20 bg-primary hover:bg-red-600 text-white font-black rounded-3xl flex items-center justify-between px-8 shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group overflow-hidden border border-white/10"
                                    >
                                        <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
                                        <div className="flex flex-col items-start relative z-10">
                                            <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isProcessing ? "Synchronizing Hub" : "Confirm Mission"}</span>
                                            <span className="text-lg uppercase tracking-[0.2em]">{paymentMethod === 'wallet' ? "Authorize Wallet" : "Initialize USSD Sync"}</span>
                                        </div>
                                        <div className="p-2.5 rounded-2xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                                            <ArrowRight size={24} />
                                        </div>
                                    </Button>
                                    
                                    <div className="flex items-center justify-center gap-3 py-2 opacity-40 grayscale group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-700">
                                        <ShieldCheck size={16} className="text-primary" />
                                        <span className="text-[9px] font-black uppercase tracking-[0.4em] text-muted-foreground">End-to-End Secure Nodes Active</span>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section className="p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 flex items-start gap-5 group hover:border-primary/20 transition-all duration-500">
                            <div className="size-12 rounded-2xl bg-background flex items-center justify-center border border-border/50 text-primary shrink-0 transition-transform group-hover:rotate-12">
                                <Info size={24} />
                            </div>
                            <div className="space-y-2">
                                <h4 className="text-sm font-black uppercase tracking-tighter text-foreground">Operational Note</h4>
                                <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest opacity-60">
                                    Settlements are processed via encrypted gateways. Funds are instantly synchronized with the mission cluster. 10% of fees contribute to the regional infrastructure pool.
                                </p>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        )}
      </main>

      <div className="lg:hidden">
        <BottomNav />
      </div>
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
