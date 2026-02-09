'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
    ArrowLeft, 
    Wallet, 
    Sparkles, 
    Receipt, 
    ShieldCheck, 
    Smartphone, 
    Loader2, 
    ArrowRight, 
    Tag,
    SmartphoneNfc,
    Activity,
    Star,
    Truck,
    Car,
    Bus,
    Utensils,
    X
} from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { doc, onSnapshot, writeBatch, serverTimestamp, increment, collection } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { validatePromoAction } from '@/ai/flows/promo-flow';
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
  const { toast } = useToast();
  const { cart, cartTotal, clearCart } = useCart();

  const [serviceType, setServiceType] = useState('');
  const [baseFare, setBaseFare] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'waiting_ussd' | 'finalizing'>('idle');
  
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'momo'>('wallet');
  const [momoNumber, setMomoNumber] = useState('');
  const [momoService, setMomoService] = useState<'MTN' | 'ORANGE'>('MTN');

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const configRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return {
          loyalty: doc(firestore, 'system/settings/loyalty', 'config'),
          parcel: doc(firestore, 'system/settings/parcels', 'config'),
          tax: doc(firestore, 'system/settings/tax', 'config')
      }
  }, [firestore]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<UserWallet>(walletRef);
  const { data: loyaltyConfig } = useDoc<LoyaltyConfig>(configRef?.loyalty);
  const { data: taxConfig } = useDoc<TaxConfig>(configRef?.tax);
  const { data: parcelConfig } = useDoc<any>(configRef?.parcel);

  useEffect(() => {
    if (user?.phoneNumber) setMomoNumber(user.phoneNumber);
  }, [user]);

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

  const handleApplyPromo = async () => {
    if (!promoCode || !user) return;
    setIsValidatingPromo(true);
    
    const serviceMap: Record<string, string> = {
        'Ride': 'Rides',
        'Food': 'Food',
        'Parcel': 'Parcels',
        'Bus': 'Bus'
    };
    
    const normalizedType = serviceMap[serviceType] || 'Rides';
    
    try {
        const result = await validatePromoAction({
            code: promoCode,
            userId: user.uid,
            serviceType: normalizedType,
            orderAmount: subtotal
        });

        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!", description: `Savings: ₣${result.discountAmount?.toLocaleString()}` });
        } else {
            toast({ variant: 'destructive', title: "Voucher Error", description: result.error });
        }
    } catch (error: any) {
        toast({ variant: 'destructive', title: "Validation Node Failure" });
    } finally {
        setIsValidatingPromo(false);
    }
  };

  const handleProcessTotal = async () => {
      if (!user || !firestore) return;
      setIsProcessing(true);

      const missionId = searchParams.get('rideId') || searchParams.get('parcelId') || searchParams.get('tripId') || `FOOD_${Date.now()}`;
      
      const sanitizedCart = serviceType === 'Food' 
        ? cart.map(item => ({
            id: item.id,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            vendorId: item.vendorId
          }))
        : null;

      const metadata = {
          seats: searchParams.get('seats')?.split(','),
          tripId: searchParams.get('tripId') || undefined,
          vendorId: searchParams.get('vendorId') || undefined,
          cart: sanitizedCart,
          promoId: appliedPromo?.promo?.id || undefined,
          discount: discount
      };

      if (paymentMethod === 'wallet') {
          setPaymentStatus('finalizing');
          
          try {
              const batch = writeBatch(firestore);
              const wRef = doc(firestore, 'wallets', user.uid);
              const userRef = doc(firestore, 'users', user.uid);
              const txRef = doc(collection(firestore, 'users', user.uid, 'transactions'));

              // 1. Deduct Balance & Reward Pts
              const pointsAccrued = Math.floor(totalAmount * 0.1); 
              batch.update(wRef, { 
                  balance: increment(-totalAmount),
                  points: increment(pointsAccrued),
                  updatedAt: serverTimestamp() 
              });
              batch.update(userRef, { 
                  'wallet.balance': increment(-totalAmount),
                  'wallet.points': increment(pointsAccrued)
              });

              // 2. Record Transaction Ledger
              batch.set(txRef, {
                  id: txRef.id,
                  userId: user.uid,
                  amount: totalAmount,
                  type: 'payment',
                  status: 'completed',
                  method: 'wallet',
                  serviceType,
                  details: `${serviceType} Settlement`,
                  transactionDate: serverTimestamp(),
                  missionId,
                  promoId: metadata.promoId || null,
                  discount: metadata.discount || 0,
                  loyaltyEarned: pointsAccrued
              });

              // 3. Handle Promo Usage
              if (metadata.promoId) {
                  const promoRef = doc(firestore, 'promo_codes', metadata.promoId);
                  batch.update(promoRef, { usedCount: increment(1) });

                  const usageRef = doc(firestore, 'promo_usage', `${metadata.promoId}_${user.uid}`);
                  batch.set(usageRef, {
                      promoId: metadata.promoId,
                      userId: user.uid,
                      usedCount: increment(1),
                      lastUsedAt: serverTimestamp()
                  }, { merge: true });
              }

              // 4. Activate Mission Node
              if (serviceType === 'Ride') {
                  const rideRef = doc(firestore, 'rides', missionId);
                  batch.update(rideRef, { 
                      status: 'searching', 
                      paymentStatus: 'paid', 
                      paymentMethod: 'wallet',
                      publicToDrivers: true 
                  });
              } else if (serviceType === 'Parcel') {
                  const parcelRef = doc(firestore, 'parcels', missionId);
                  batch.update(parcelRef, { 
                      status: 'requested', 
                      paymentStatus: 'paid', 
                      paymentMethod: 'wallet',
                      publicToAgents: true 
                  });
              } else if (serviceType === 'Bus') {
                  const bookingRef = doc(firestore, 'bus', missionId);
                  batch.update(bookingRef, { status: 'confirmed' });
                  
                  if (metadata.tripId && metadata.seats) {
                      const tripRef = doc(firestore, 'trips', metadata.tripId);
                      batch.update(tripRef, {
                          occupancy: increment(metadata.seats.length),
                          bookedSeats: metadata.seats.map(s => String(s)) // Use string IDs
                      });
                  }
              } else if (serviceType === 'Food') {
                  const orderRef = doc(firestore, 'food_orders', missionId);
                  batch.set(orderRef, {
                      id: missionId,
                      userId: user.uid,
                      vendorId: metadata.vendorId,
                      totalAmount: totalAmount,
                      status: 'pending',
                      orderDate: serverTimestamp(),
                      items: metadata.cart || [],
                      paymentMethod: 'wallet',
                      paymentStatus: 'paid'
                  });
              }

              await batch.commit();
              
              // 5. Trigger Background Tasks (Assignments)
              if (serviceType === 'Ride') assignRideToNearestDriver({ rideId: missionId }).catch(console.error);
              if (serviceType === 'Parcel') autoAssignParcel({ parcelId: missionId }).catch(console.error);

              toast({ title: "Settlement Confirmed" });
              if (serviceType === 'Food') clearCart();
              
              if (serviceType === 'Bus') router.push(`/bus/success/${missionId}`);
              else if (serviceType === 'Ride') router.push(`/ride/${missionId}`);
              else if (serviceType === 'Parcel') router.push(`/parcel/${missionId}`);
              else router.push('/dashboard');

          } catch (error: any) {
              toast({ variant: 'destructive', title: "Settlement Failed", description: error.message });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      } else {
          // MeSomb (Admin SDK strictly for USSD handling)
          setPaymentStatus('waiting_ussd');
          const result = await processPayment({
              userId: user.uid,
              payer: momoNumber,
              amount: totalAmount,
              service: momoService,
              serviceType,
              details: `${serviceType} Mission Settlement`,
              metadata: {
                  ...metadata,
                  rideId: serviceType === 'Ride' ? missionId : undefined,
                  parcelId: serviceType === 'Parcel' ? missionId : undefined,
                  orderId: serviceType === 'Food' ? missionId : undefined,
                  tripId: serviceType === 'Bus' ? (metadata.tripId || missionId) : undefined,
              }
          });

          if (result.success && result.transactionId) {
              const txRef = doc(firestore, 'transactions', result.transactionId);
              const unsubscribe = onSnapshot(txRef, (snap) => {
                  if (snap.exists() && snap.data().status === 'completed') {
                      toast({ title: "Payment Verified" });
                      if (serviceType === 'Food') clearCart();
                      unsubscribe();
                      
                      if (serviceType === 'Bus') router.push(`/bus/success/${missionId}`);
                      else if (serviceType === 'Ride') router.push(`/ride/${missionId}`);
                      else if (serviceType === 'Parcel') router.push(`/parcel/${missionId}`);
                      else router.push('/dashboard');
                  } else if (snap.exists() && snap.data().status === 'failed') {
                      setPaymentStatus('idle');
                      setIsProcessing(false);
                      unsubscribe();
                      toast({ variant: 'destructive', title: 'Payment Failed' });
                  }
              }, (err) => {
                  console.debug("Handshake: Monitoring cluster...");
              });
          } else {
              toast({ variant: 'destructive', title: "Gateway Error", description: result.error });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      }
  };

  const getServiceIcon = () => {
      switch(serviceType) {
          case 'Ride': return <Car size={20} />;
          case 'Food': return <Utensils size={20} />;
          case 'Parcel': return <Truck size={20} />;
          case 'Bus': return <Bus size={20} />;
          default: return <Activity size={20} />;
      }
  };

  if (isWalletLoading) return <LoadingSpinner />;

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
        <Badge variant="outline" className="h-10 px-4 rounded-xl border-green-500/20 text-green-500 font-black uppercase tracking-widest text-[10px] bg-green-500/5 animate-pulse">
            Secure Node
        </Badge>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-6 md:p-10 lg:p-12">
        {paymentStatus !== 'idle' ? (
            <div className="max-w-md mx-auto py-20 text-center animate-in zoom-in-95 duration-700">
                <div className="relative mb-10 mx-auto w-fit">
                    <div className="absolute inset-0 bg-primary/20 rounded-full blur-[60px] animate-pulse"></div>
                    <div className="relative size-32 rounded-[2.5rem] bg-secondary flex items-center justify-center border border-primary/20 shadow-2xl">
                        {paymentStatus === 'waiting_ussd' ? <Smartphone className="size-14 text-primary animate-bounce" /> : <Loader2 className="size-14 text-primary animate-spin" />}
                    </div>
                </div>
                <h2 className="text-3xl font-black uppercase tracking-tighter">
                    {paymentStatus === 'waiting_ussd' ? 'Handshake Active' : 'Commiting Mission'}
                </h2>
                <p className="text-sm text-muted-foreground font-bold uppercase tracking-widest mt-4 max-w-[280px] mx-auto leading-relaxed opacity-60">
                    {paymentStatus === 'waiting_ussd' ? 'Authorize the USSD prompt on your primary handset.' : 'Finalizing mission manifests...'}
                </p>
            </div>
        ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                <div className="lg:col-span-7 space-y-12 animate-in fade-in slide-in-from-left-4 duration-1000">
                    <section className="flex flex-col items-center justify-center py-10 md:py-16 bg-secondary/30 rounded-[3rem] border border-border/50 shadow-inner relative overflow-hidden group">
                        <div className="absolute -right-10 -top-10 size-48 bg-primary/5 rounded-full blur-[80px]"></div>
                        <span className="text-[10px] font-black text-muted-foreground mb-3 uppercase tracking-[0.4em] opacity-60">Final Total</span>
                        <h1 className="text-6xl md:text-7xl font-black tracking-tighter text-foreground">₣{totalAmount.toLocaleString()}</h1>
                        <div className="mt-6 flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 shadow-sm">
                            <Sparkles className="size-4 text-amber-500" />
                            <span className="text-[10px] font-black text-amber-600 uppercase tracking-[0.2em]">Accrual: +{Math.floor(totalAmount * 0.1)} Pts</span>
                        </div>
                    </section>

                    <section className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Payment Protocol</h3>
                        <RadioGroup value={paymentMethod} onValueChange={(val: any) => setPaymentMethod(val)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Label className={cn(
                                "flex flex-col items-start gap-6 p-8 rounded-[2.5rem] border-2 transition-all duration-500 cursor-pointer group relative overflow-hidden",
                                paymentMethod === 'wallet' ? "border-primary bg-primary/5" : "border-border/50 bg-card hover:bg-secondary/50",
                                !hasBalance && "opacity-40"
                            )}>
                                <div className="flex justify-between items-start w-full relative z-10">
                                    <div className={cn("size-12 rounded-2xl flex items-center justify-center transition-all duration-500", paymentMethod === 'wallet' ? "bg-primary text-white" : "bg-secondary")}>
                                        <Wallet size={24} />
                                    </div>
                                    <RadioGroupItem value="wallet" disabled={!hasBalance} />
                                </div>
                                <div className="space-y-1 relative z-10">
                                    <span className="text-lg font-black uppercase tracking-tighter text-foreground">EataPay Wallet</span>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Balance: ₣{walletData?.balance?.toLocaleString() || '0.00'}</p>
                                </div>
                            </Label>

                            <Label className={cn(
                                "flex flex-col items-start gap-6 p-8 rounded-[2.5rem] border-2 transition-all duration-500 cursor-pointer group relative overflow-hidden",
                                paymentMethod === 'momo' ? "border-primary bg-primary/5" : "border-border/50 bg-card hover:bg-secondary/50"
                            )}>
                                <div className="flex justify-between items-start w-full relative z-10">
                                    <div className={cn("size-12 rounded-2xl flex items-center justify-center transition-all duration-500", paymentMethod === 'momo' ? "bg-primary text-white" : "bg-secondary")}>
                                        <SmartphoneNfc size={24} />
                                    </div>
                                    <RadioGroupItem value="momo" />
                                </div>
                                <div className="space-y-1 relative z-10">
                                    <span className="text-lg font-black uppercase tracking-tighter text-foreground">Direct MoMo</span>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Mobile Money Gateway</p>
                                </div>
                            </Label>
                        </RadioGroup>

                        {paymentMethod === 'momo' && (
                            <div className="mt-8 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-8 animate-in slide-in-from-top-4 duration-700">
                                <div className="grid grid-cols-2 gap-4">
                                    <Label className={cn("flex items-center justify-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all font-black text-xs uppercase tracking-widest", momoService === 'MTN' ? "border-primary bg-background" : "border-border/50 opacity-60")}>
                                        <input type="radio" className="sr-only" checked={momoService === 'MTN'} onChange={() => setMomoService('MTN')} />
                                        <Image src="/logos/mtn.svg" alt="MTN" width={28} height={28} /> MTN
                                    </Label>
                                    <Label className={cn("flex items-center justify-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all font-black text-xs uppercase tracking-widest", momoService === 'ORANGE' ? "border-primary bg-background" : "border-border/50 opacity-60")}>
                                        <input type="radio" className="sr-only" checked={momoService === 'ORANGE'} onChange={() => setMomoService('ORANGE')} />
                                        <Image src="/logos/orange.svg" alt="Orange" width={28} height={28} /> Orange
                                    </Label>
                                </div>
                                <div className="space-y-3">
                                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Payment Terminal Number</Label>
                                    <div className="relative group">
                                        <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                        <Input className="h-16 pl-12 rounded-2xl bg-background border-border/50 font-black text-2xl tracking-[0.3em]" placeholder="6XX XXX XXX" value={momoNumber} onChange={(e) => setMomoNumber(e.target.value)} />
                                    </div>
                                </div>
                            </div>
                        )}
                    </section>

                    <section className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Voucher Interface</h3>
                        <div className="bg-card rounded-[2.5rem] p-2 border border-border/50 shadow-sm flex gap-3">
                            <div className="relative flex-1">
                                <Tag className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                                <Input className="pl-14 h-14 bg-secondary/50 border-none rounded-2xl font-black uppercase tracking-[0.3em] text-xs" placeholder="ENTER CAMPAIGN CODE" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} disabled={!!appliedPromo}/>
                            </div>
                            {appliedPromo ? (
                                <button onClick={() => { setAppliedPromo(null); setPromoCode(''); }} className="size-14 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center border border-destructive/20 transition-all hover:bg-destructive hover:text-white">
                                    <X size={20} />
                                </button>
                            ) : (
                                <Button className="h-14 px-10 rounded-2xl font-black uppercase tracking-widest text-[10px]" onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo}>
                                    {isValidatingPromo ? '...' : 'Verify'}
                                </Button>
                            )}
                        </div>
                    </section>
                </div>

                <div className="lg:col-span-5 space-y-8">
                    <div className="sticky top-28 space-y-8">
                        <section className="space-y-6">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Audit Summary</h3>
                            <div className="rounded-[3rem] bg-card p-10 space-y-8 border border-border/50 shadow-2xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                                <div className="space-y-6">
                                    <div className="flex justify-between items-center text-sm">
                                        <div className="flex items-center gap-3">
                                            <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground">{getServiceIcon()}</div>
                                            <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">{serviceType} Base Fare</span>
                                        </div>
                                        <span className="font-black">₣{subtotal.toLocaleString()}</span>
                                    </div>
                                    {deliveryFee > 0 && (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground"><Truck size={16}/></div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Logistic Surcharge</span>
                                            </div>
                                            <span className="font-black">₣{deliveryFee.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {platformTax > 0 && (
                                        <div className="flex justify-between items-center text-sm">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-secondary flex items-center justify-center text-muted-foreground"><ShieldCheck size={16}/></div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Platform Fee ({taxConfig?.rate}%)</span>
                                            </div>
                                            <span className="font-black">₣{platformTax.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {discount > 0 && (
                                        <div className="flex justify-between items-center text-sm text-green-500">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-green-500/10 flex items-center justify-center"><Tag size={16}/></div>
                                                <span className="text-[10px] font-black uppercase tracking-widest">Voucher Discount</span>
                                            </div>
                                            <span className="font-black">-₣{discount.toLocaleString()}</span>
                                        </div>
                                    )}
                                    <div className="h-px bg-border/50 border-dashed"></div>
                                    <div className="flex justify-between items-end">
                                        <div className="flex flex-col">
                                            <span className="text-primary font-black uppercase tracking-[0.2em] text-[10px]">Final Settlement</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">Fully Authorized</span>
                                        </div>
                                        <span className="text-4xl font-black text-foreground tracking-tighter">₣{totalAmount.toLocaleString()}</span>
                                    </div>
                                </div>

                                <Button 
                                    onClick={handleProcessTotal} 
                                    disabled={isProcessing || totalAmount <= 0}
                                    className="w-full h-20 bg-primary hover:bg-red-600 text-white font-black rounded-3xl flex items-center justify-between px-8 shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group"
                                >
                                    <div className="flex flex-col items-start">
                                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isProcessing ? "Finalizing" : "Authorize"}</span>
                                        <span className="text-lg uppercase tracking-[0.2em]">{paymentMethod === 'wallet' ? "Use Wallet" : "M-Money Sync"}</span>
                                    </div>
                                    <ArrowRight size={24} className="group-hover:translate-x-1 transition-transform" />
                                </Button>
                                
                                <div className="flex items-center justify-center gap-3 opacity-40">
                                    <ShieldCheck size={16} className="text-primary" />
                                    <span className="text-[9px] font-black uppercase tracking-[0.4em]">End-to-End Encryption Node</span>
                                </div>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        )}
      </main>
      <BottomNav />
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
