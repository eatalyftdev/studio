
'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useUser, useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { 
    ArrowLeft, Wallet, Sparkles, Receipt, ShieldCheck, Smartphone, Loader2, ArrowRight, Tag,
    SmartphoneNfc, Activity, Star, Truck, Car, Bus, Utensils, X, CircleDollarSign, Wrench, Baby, BedDouble, ShieldAlert
} from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { onSnapshot, serverTimestamp, collection, addDoc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { validatePromoAction } from '@/ai/flows/promo-flow';
import { useCart } from '@/context/cart-context';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import BottomNav from '@/components/bottom-nav';
import { autoAssignParcel } from '@/ai/flows/auto-assign-flow';
import { processWalletPayment } from '@/ai/flows/payment-flow';
import { initiateRailwayPayment } from '@/lib/payment';

const paymentMethods = [
    { id: 'wallet', name: 'EataPay', icon: Wallet, sub: 'Digital Balance' },
    { id: 'momo', name: 'MoMo Pay', icon: SmartphoneNfc, sub: 'Mobile Money' },
    { id: 'cash', name: 'Cash / COD', icon: CircleDollarSign, sub: 'Direct Settlement' },
];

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

  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'momo' | 'cash'>('wallet');
  const [momoNumber, setMomoNumber] = useState('');
  const [momoService, setMomoService] = useState<'MTN' | 'ORANGE'>('MTN');

  const walletRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'wallets', user.uid);
  }, [firestore, user]);

  const configRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return {
          tax: doc(firestore, 'system/settings/tax', 'config'),
          parcel: doc(firestore, 'system/settings/parcels', 'config')
      }
  }, [firestore]);

  const { data: walletData, isLoading: isWalletLoading } = useDoc<{balance: number}>(walletRef);
  const { data: taxConfig } = useDoc<{enabled: boolean, rate: number}>(configRef?.tax);
  const { data: parcelConfig } = useDoc<any>(configRef?.parcel);

  useEffect(() => {
    if (user?.phoneNumber) setMomoNumber(user.phoneNumber);
  }, [user]);

  useEffect(() => {
    const type = searchParams.get('type');
    const fare = searchParams.get('fare');
    if (type) {
        setServiceType(type);
        if (type === 'Food') setBaseFare(cartTotal);
        else if (fare) setBaseFare(parseFloat(fare));
    }
  }, [searchParams, cartTotal]);

  const subtotal = serviceType === 'Food' ? cartTotal : baseFare;
  const deliveryFee = serviceType === 'Food' && parcelConfig?.weightTiers?.length ? parcelConfig.weightTiers[0].baseFare : 0;
  const platformTax = taxConfig?.enabled ? subtotal * (taxConfig.rate / 100) : 0;
  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  
  // Base amount before gateway fees
  const missionTotal = Math.max(0, subtotal + platformTax + deliveryFee - discount);
  
  // PROTOCOL: 1% Gateway Fee for MoMo transactions
  const gatewayFee = paymentMethod === 'momo' ? Math.round(missionTotal * 0.01) : 0;
  const finalPayable = missionTotal + gatewayFee;

  const hasBalance = (walletData?.balance ?? 0) >= missionTotal;

  const handleApplyPromo = async () => {
    if (!promoCode || !user || isValidatingPromo) return;
    if (!serviceType) {
        toast({ variant: 'destructive', title: "Syncing Vertical", description: "Please wait for mission context to load." });
        return;
    }
    setIsValidatingPromo(true);
    try {
        const result = await validatePromoAction({
            code: promoCode,
            userId: user.uid,
            serviceType: serviceType,
            orderAmount: subtotal
        });
        if (result.isValid) {
            setAppliedPromo(result);
            toast({ title: "Promo Applied!" });
        } else {
            toast({ variant: 'destructive', title: "Voucher Error", description: result.error });
        }
    } catch (error) {
        toast({ variant: 'destructive', title: "Validation node offline." });
    } finally {
        setIsValidatingPromo(false);
    }
  };

  const handleProcessTotal = async () => {
      if (!user || !firestore || isProcessing) return;
      setIsProcessing(true);

      let missionId = searchParams.get('rideId') || searchParams.get('parcelId') || searchParams.get('tripId') || searchParams.get('bookingId');
      
      const commonData = {
          subtotal: subtotal,
          taxAmount: platformTax,
          taxRate: taxConfig?.rate || 0,
          deliveryFee: deliveryFee,
          discountAmount: discount,
          totalAmount: missionTotal, // Amount credited to system
          paymentMethod: paymentMethod,
          paymentStatus: 'pending',
          updatedAt: serverTimestamp()
      };

      // 1. MANIFEST INITIALIZATION PROTOCOL
      try {
          if (serviceType === 'Food' && !missionId) {
              const vendorId = searchParams.get('vendorId');
              const orderRef = await addDoc(collection(firestore, 'food_orders'), {
                  ...commonData,
                  userId: user.uid,
                  vendorId: vendorId,
                  items: cart.map(i => ({ name: i.name, quantity: i.quantity, price: i.price })),
                  status: 'pending',
                  orderDate: serverTimestamp()
              });
              missionId = orderRef.id;
          } else if (serviceType === 'Bus' && !missionId) {
              const tripId = searchParams.get('tripId');
              const seats = searchParams.get('seats')?.split(',') || [];
              const bookingRef = await addDoc(collection(firestore, 'bus'), {
                  ...commonData,
                  userId: user.uid,
                  tripId: tripId,
                  seatNumbers: seats,
                  price: missionTotal,
                  status: 'booked',
                  createdAt: serverTimestamp()
              });
              missionId = bookingRef.id;
          } else if (serviceType === 'Handyman' && !missionId) {
              const jobRef = await addDoc(collection(firestore, 'handyman_jobs'), {
                  ...commonData,
                  userId: user.uid,
                  handymanId: searchParams.get('proId'),
                  category: searchParams.get('category'),
                  description: searchParams.get('desc'),
                  address: searchParams.get('addr'),
                  scheduledAt: new Date(searchParams.get('date') || Date.now()),
                  status: 'requested',
                  estimatedCost: missionTotal,
                  createdAt: serverTimestamp()
              });
              missionId = jobRef.id;
          } else if (serviceType === 'Nanny' && !missionId) {
              const jobRef = await addDoc(collection(firestore, 'nanny_jobs'), {
                  ...commonData,
                  userId: user.uid,
                  nannyId: searchParams.get('proId'),
                  serviceType: searchParams.get('category'),
                  address: searchParams.get('addr'),
                  scheduledAt: new Date(searchParams.get('date') || Date.now()),
                  status: 'requested',
                  totalCost: missionTotal,
                  createdAt: serverTimestamp()
              });
              missionId = jobRef.id;
          } else if (serviceType === 'Hotel' && !missionId) {
              const bookingRef = await addDoc(collection(firestore, 'hotel_bookings'), {
                  ...commonData,
                  userId: user.uid,
                  hotelId: searchParams.get('hotelId'),
                  hotelName: searchParams.get('name'),
                  status: 'booked',
                  createdAt: serverTimestamp()
              });
              missionId = bookingRef.id;
          }
      } catch (e: any) {
          toast({ variant: 'destructive', title: "Manifest Sync Failure", description: e.message });
          setIsProcessing(false);
          return;
      }

      if (!missionId) missionId = `UNLINKED_${Date.now()}`;
      const missionMetadata = { type: serviceType, id: missionId };

      // 2. SETTLEMENT PROTOCOL EXECUTION
      if (paymentMethod === 'wallet') {
          setPaymentStatus('finalizing');
          try {
              const result = await processWalletPayment({
                  userId: user.uid,
                  amount: missionTotal,
                  serviceType,
                  missionMetadata,
                  promoDetails: appliedPromo ? { id: appliedPromo.promo.id, discount: appliedPromo.discountAmount } : undefined,
                  taxAmount: platformTax
              });

              if (result.success) {
                  finalizeMissionRedirection(missionId);
                  toast({ title: "Settlement Confirmed" });
              } else throw new Error(result.error);
          } catch (error: any) {
              toast({ variant: 'destructive', title: "Wallet Error", description: error.message });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      } else if (paymentMethod === 'momo') {
          setPaymentStatus('waiting_ussd');
          try {
              const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
                  userId: user.uid,
                  amount: finalPayable, // Total charged including fee
                  netAmount: missionTotal, // Amount credited to mission
                  gatewayFee: gatewayFee, // 1% fee recorded
                  type: "SERVICE",
                  status: "PENDING",
                  details: `${serviceType} Mission Settlement`,
                  missionMetadata,
                  promoId: appliedPromo?.promo?.id || null,
                  discountAmount: discount,
                  taxAmount: platformTax,
                  taxRate: taxConfig?.rate || 0,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp()
              });

              await initiateRailwayPayment({
                  paymentRequestId: requestRef.id,
                  userId: user.uid,
                  amount: finalPayable,
                  phoneNumber: momoNumber,
                  service: momoService,
                  serviceType: serviceType,
                  missionId: missionId
              });

              const unsub = onSnapshot(requestRef, (snap) => {
                  const state = snap.data();
                  if (state?.status === 'SUCCESS') {
                      unsub();
                      finalizeMissionRedirection(missionId!);
                  } else if (state?.status === 'FAILED') {
                      toast({ variant: 'destructive', title: "Settlement Failed", description: state.failureReason || "Gateway rejected the prompt." });
                      setPaymentStatus('idle');
                      setIsProcessing(false);
                      unsub();
                  }
              });
          } catch (e: any) {
              toast({ variant: 'destructive', title: "Network Error", description: e.message });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      } else {
          // CASH / COD PROTOCOL
          setPaymentStatus('finalizing');
          try {
              const collMap: Record<string, string> = {
                  'Ride': 'rides', 'Parcel': 'parcels', 'Food': 'food_orders',
                  'Bus': 'bus', 'Handyman': 'handyman_jobs', 'Nanny': 'nanny_jobs', 'Hotel': 'hotel_bookings'
              };
              const missionRef = doc(firestore, collMap[serviceType], missionId);
              await updateDoc(missionRef, {
                  paymentMethod: 'cash',
                  paymentStatus: 'pending',
                  updatedAt: serverTimestamp()
              });
              finalizeMissionRedirection(missionId);
              toast({ title: "Cash Manifest Synchronized", description: "Proceed with your mission." });
          } catch (error: any) {
              toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
              setPaymentStatus('idle');
              setIsProcessing(false);
          }
      }
  };

  const finalizeMissionRedirection = (missionId: string) => {
      if (serviceType === 'Food') clearCart();
      
      switch(serviceType) {
          case 'Ride': router.push(`/ride/${missionId}`); break;
          case 'Parcel': 
            autoAssignParcel({ parcelId: missionId }).catch(console.error);
            router.push(`/parcel/${missionId}`); 
            break;
          case 'Bus': router.push(`/bus/success/${missionId}`); break;
          case 'Handyman': 
          case 'Nanny':
          case 'Hotel':
          case 'Food':
          default: router.push('/dashboard'); break;
      }
  };

  const getServiceIcon = () => {
      switch(serviceType) {
          case 'Ride': return <Car size={20} />;
          case 'Food': return <Utensils size={20} />;
          case 'Parcel': return <Truck size={20} />;
          case 'Bus': return <Bus size={20} />;
          case 'Handyman': return <Wrench size={20} />;
          case 'Nanny': return <Baby size={20} />;
          case 'Hotel': return <BedDouble size={20} />;
          default: return <Activity size={20} />;
      }
  };

  if (isWalletLoading) return <LoadingSpinner />;

  return (
    <div className="flex min-h-screen flex-col bg-background font-display selection:bg-primary selection:text-white">
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col">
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
                        <span className="text-muted-foreground text-[10px] font-black uppercase tracking-[0.4em] opacity-60 mb-3">Final Total</span>
                        <h1 className="text-6xl md:text-7xl font-black tracking-tighter text-foreground">₣{finalPayable.toLocaleString()}</h1>
                        <div className="mt-6 flex items-center gap-2 px-5 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 shadow-sm">
                            <Star className="size-4 text-amber-500" />
                            <span className="text-[10px] font-black text-amber-600 uppercase tracking-[0.2em]">Accrual: +{Math.floor(missionTotal * 0.1)} Pts</span>
                        </div>
                    </section>

                    <section className="space-y-6">
                        <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground ml-1">Payment Protocol</h3>
                        <RadioGroup value={paymentMethod} onValueChange={(val: any) => setPaymentMethod(val)} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            {paymentMethods.map(m => (
                                <Label key={m.id} className={cn(
                                    "flex flex-col items-start gap-6 p-6 rounded-[2.5rem] border-2 transition-all duration-500 cursor-pointer group relative overflow-hidden",
                                    paymentMethod === m.id ? "border-primary bg-primary/5" : "border-border/50 bg-card hover:border-primary/20",
                                    m.id === 'wallet' && !hasBalance && "opacity-40"
                                )}>
                                    <div className="flex justify-between items-start w-full relative z-10">
                                        <div className={cn("size-10 rounded-xl flex items-center justify-center transition-all duration-500", paymentMethod === m.id ? "bg-primary text-white" : "bg-secondary")}>
                                            <m.icon size={20} />
                                        </div>
                                        <RadioGroupItem value={m.id} disabled={m.id === 'wallet' && !hasBalance} />
                                    </div>
                                    <div className="space-y-1 relative z-10">
                                        <span className="text-sm font-black uppercase tracking-tighter text-foreground">{m.name}</span>
                                        <p className="text-[8px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
                                            {m.id === 'wallet' ? `₣${walletData?.balance?.toLocaleString() || '0.00'}` : m.sub}
                                        </p>
                                    </div>
                                </Label>
                            ))}
                        </RadioGroup>

                        {paymentMethod === 'momo' && (
                            <div className="mt-8 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 space-y-8 animate-in slide-in-from-top-4 duration-700">
                                <div className="grid grid-cols-2 gap-4">
                                    <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all font-black text-xs uppercase tracking-widest", momoService === 'MTN' ? "border-primary bg-background" : "border-border/50 opacity-60")}>
                                        <input type="radio" className="sr-only" checked={momoService === 'MTN'} onChange={() => setMomoService('MTN')} />
                                        <Image src="/logos/mtn.svg" alt="MTN" width={28} height={28} /> MTN
                                    </Label>
                                    <Label className={cn("flex items-center gap-4 p-5 rounded-2xl border-2 cursor-pointer transition-all font-black text-xs uppercase tracking-widest", momoService === 'ORANGE' ? "border-primary bg-background" : "border-border/50 opacity-60")}>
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
                                <Input className="pl-14 h-14 bg-secondary/50 border-none rounded-2xl font-black uppercase tracking-[0.3em] text-xs" placeholder="ENTER CAMPAIGN CODE" value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} disabled={!!appliedPromo}/>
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
                                            <span className="font-black">₣ {deliveryFee.toLocaleString()}</span>
                                        </div>
                                    )}
                                    {platformTax > 0 && (
                                        <div className="flex justify-between items-center text-sm text-primary">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><ShieldCheck size={16}/></div>
                                                <span className="text-[10px] font-black uppercase tracking-widest">Platform Tax ({taxConfig?.rate}%)</span>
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
                                    {paymentMethod === 'momo' && (
                                        <div className="flex justify-between items-center text-sm text-orange-500">
                                            <div className="flex items-center gap-3">
                                                <div className="size-8 rounded-xl bg-orange-500/10 flex items-center justify-center"><Smartphone size={16}/></div>
                                                <span className="text-[10px] font-black uppercase tracking-widest">Gateway Fee (1%)</span>
                                            </div>
                                            <span className="font-black">₣{gatewayFee.toLocaleString()}</span>
                                        </div>
                                    )}
                                    <div className="h-px bg-border/50 border-dashed"></div>
                                    <div className="flex justify-between items-end">
                                        <div className="flex flex-col">
                                            <span className="text-primary font-black uppercase tracking-[0.2em] text-[10px]">Final Settlement</span>
                                            <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40">Fully Authorized</span>
                                        </div>
                                        <span className="text-4xl font-black text-foreground tracking-tighter">₣{finalPayable.toLocaleString()}</span>
                                    </div>
                                </div>

                                <Button 
                                    onClick={handleProcessTotal} 
                                    disabled={isProcessing || finalPayable <= 0} 
                                    className="w-full h-20 bg-primary hover:bg-red-600 text-white font-black rounded-3xl flex items-center justify-between px-8 shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group"
                                >
                                    <div className="flex flex-col items-start">
                                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isProcessing ? "Finalizing" : "Authorize"}</span>
                                        <span className="text-lg uppercase tracking-[0.2em]">{paymentMethod === 'wallet' ? "Use Wallet" : (paymentMethod === 'cash' ? "Cash Mission" : "Railway Sync")}</span>
                                    </div>
                                    {isProcessing ? <Loader2 className="animate-spin size-6" /> : <ArrowRight size={24} className="group-hover:translate-x-1 transition-transform" />}
                                </Button>
                                
                                <div className="flex items-center justify-center gap-3 opacity-40">
                                    <ShieldCheck size={16} className="text-primary" />
                                    <span className="text-[9px] font-black uppercase tracking-[0.4em]">Protocol Sync Active</span>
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
