
'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ArrowLeft, Wallet, Check, CreditCard, Lock, Plus, ArrowRight, Tag, X, Sparkles, Receipt, CircleDollarSign } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { doc, collection, writeBatch, serverTimestamp, increment, getDoc, arrayUnion } from 'firebase/firestore';
import { getDatabase, ref, set } from 'firebase/database';
import { useToast } from '@/hooks/use-toast';
import { Suspense } from 'react';
import { validatePromoCode } from '@/lib/promo-engine';
import LoadingSpinner from '@/components/loading-spinner';
import { processPayment } from '@/ai/flows/payment-flow';

type CartItem = {
    id: string;
    name: string;
    price: number;
    quantity: number;
};

type UserProfileData = {
  wallet: {
    balance: number;
    points: number;
  }
};

type LoyaltyConfig = {
    accrualRate: number;
    redemptionRate: number;
    pointsName: string;
};

const paymentMethods = [
    { id: 'eatapay', name: 'EataPay', icon: Wallet },
    { id: 'momo', name: 'MoMo', image: '/logos/mtn.svg', description: 'Immediate Sync' },
];

function CheckoutFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const { toast } = useToast();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [serviceType, setServiceType] = useState('');
  const [baseFare, setBaseFare] = useState(0);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('eatapay');
  const [isProcessing, setIsProcessing] = useState(false);
  
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<any>(null);
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const loyaltyConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/loyalty', 'config');
  }, [firestore]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfileData>(userProfileRef);
  const { data: loyaltyConfig, isLoading: isLoyaltyLoading } = useDoc<LoyaltyConfig>(loyaltyConfigRef);

  useEffect(() => {
    const cartData = searchParams.get('cart');
    const type = searchParams.get('type');
    const fare = searchParams.get('fare');

    if (cartData) {
      try {
        const parsedCart = JSON.parse(decodeURIComponent(cartData));
        setCart(parsedCart);
        setServiceType('Food');
      } catch (error) {
        console.error("Failed to parse cart data:", error);
        toast({ title: "Error", description: "Could not load cart details.", variant: 'destructive'});
        router.back();
      }
    } else if (type && fare) {
        setServiceType(type);
        setBaseFare(parseFloat(fare));
    }
  }, [searchParams, router, toast]);

  const subtotal = cart.reduce((total, item) => total + item.price * item.quantity, baseFare);
  const deliveryFee = serviceType === 'Food' ? 500 : 0;
  const serviceFee = subtotal * 0.05;
  
  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const totalAmount = Math.max(0, subtotal + serviceFee + deliveryFee - discount);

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

  const handlePayment = async () => {
     if (!user || !firestore || !userProfileRef || !firebaseApp) {
        toast({ title: "Error", description: "Authentication or service error.", variant: 'destructive'});
        return;
    }

    if (selectedPaymentMethod === 'eatapay') {
        if (!userProfile?.wallet || userProfile.wallet.balance < totalAmount) {
            toast({ title: "Insufficient Balance", description: "Please top up your EataPay wallet.", variant: 'destructive'});
            return;
        }
    }
    
    setIsProcessing(true);
    
    try {
        if (selectedPaymentMethod === 'momo') {
            const result = await processPayment({
                userId: user.uid,
                payer: user.phoneNumber || '',
                amount: totalAmount,
                service: 'MTN',
            });
            if (result.success) {
                toast({ title: "MoMo Request Sent", description: "Please approve the transaction on your phone." });
                // For MoMo, we might need a status page, but for now we redirect back to wait for callback
                router.push('/dashboard');
                return;
            } else {
                throw new Error(result.error || "Payment gateway connection failed.");
            }
        }

        // WALLET PAYMENT LOGIC
        const batch = writeBatch(firestore);

        // 1. Deduct from wallet & update loyalty
        const newBalance = (userProfile?.wallet.balance || 0) - totalAmount;
        const accrualRate = loyaltyConfig?.accrualRate || 1;
        const starPoints = Math.floor(totalAmount * accrualRate); 

        batch.update(userProfileRef, { 
            'wallet.balance': newBalance, 
            'wallet.points': increment(starPoints),
            'wallet.updatedAt': serverTimestamp() 
        });

        const globalWalletRef = doc(firestore, 'wallets', user.uid);
        batch.update(globalWalletRef, { 
            balance: newBalance, 
            points: increment(starPoints),
            updatedAt: serverTimestamp() 
        });

        // 2. Log Transaction
        const transactionRef = doc(collection(firestore, 'users', user.uid, 'transactions'));
        batch.set(transactionRef, {
            id: transactionRef.id,
            userId: user.uid,
            amount: totalAmount,
            type: 'payment',
            status: 'completed',
            serviceType: serviceType || 'Service',
            details: `Settlement for ${serviceType || 'Order'} mission`,
            transactionDate: serverTimestamp(),
            promoApplied: appliedPromo ? appliedPromo.promo.code : null,
            discount: discount,
            loyaltyEarned: starPoints
        });

        let redirectUrl = '/dashboard';

        // 3. Service Specific Finalization
        if (serviceType === 'Food') {
            const vendorId = searchParams.get('vendorId');
            if (vendorId) {
                const orderRef = doc(collection(firestore, 'food_orders'));
                const orderData = {
                    id: orderRef.id,
                    userId: user.uid,
                    vendorId: vendorId,
                    items: cart,
                    totalAmount: totalAmount,
                    status: 'pending',
                    orderDate: serverTimestamp(),
                    deliveryAddress: 'Eatalyft Hub Node',
                };
                batch.set(orderRef, orderData);
                
                const rtdb = getDatabase(firebaseApp);
                await set(ref(rtdb, `pending_orders/${vendorId}/${orderRef.id}`), { 
                    ...orderData, 
                    orderDate: Date.now(),
                    customerName: user.displayName || 'Guest' 
                });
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

                if (!tripSnap.exists()) throw new Error("Trip node expired or unavailable.");

                const bookingData = {
                    id: bookingRef.id,
                    userId: user.uid,
                    tripId: tripId,
                    busId: tripData?.busNumber || 'TBD',
                    from: tripData?.origin || 'Unknown',
                    to: tripData?.destination || 'Unknown',
                    busClass: tripData?.busClass || 'classic',
                    seatNumber: seats.join(', '),
                    price: totalAmount,
                    status: 'booked',
                    departureDate: tripData?.departureAt || serverTimestamp(),
                    createdAt: serverTimestamp(),
                };
                
                batch.set(bookingRef, bookingData);
                batch.update(tripRef, {
                    occupancy: increment(seats.length),
                    bookedSeats: arrayUnion(...seats),
                    updatedAt: serverTimestamp()
                });
                
                redirectUrl = `/bus/success/${bookingRef.id}`;
            }
        } else if (serviceType === 'Parcel') {
            const parcelId = searchParams.get('parcelId');
            if (parcelId) {
                const parcelRef = doc(firestore, 'parcels', parcelId);
                batch.update(parcelRef, { paymentStatus: 'paid', status: 'requested' });
                redirectUrl = `/parcel/${parcelId}`;
            }
        } else if (serviceType === 'Ride') {
            const rideId = searchParams.get('rideId');
            if (rideId) {
                const rideRef = doc(firestore, 'rides', rideId);
                batch.update(rideRef, { paymentStatus: 'paid', status: 'searching' });
                redirectUrl = `/ride/${rideId}`;
            }
        }

        await batch.commit();
        toast({ title: "Settlement Confirmed", description: `Mission authorized. Earned ${starPoints} Stars!` });
        router.push(redirectUrl);

    } catch (error: any) {
        console.error('Payment Error:', error);
        toast({ title: "Payment Failed", description: error.message, variant: 'destructive' });
    } finally {
        setIsProcessing(false);
    }
  };

  if (isUserLoading || isProfileLoading || isLoyaltyLoading) return <LoadingSpinner />;
  if (!user) { router.push('/login'); return null; }

  return (
     <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-background font-display">
      <header className="flex items-center justify-between p-4 sticky top-0 z-50 bg-background/90 backdrop-blur-md border-b">
        <Button variant="ghost" size="icon" className="rounded-full h-10 w-10 bg-secondary/50" onClick={() => router.back()}>
          <ArrowLeft size={20} />
        </Button>
        <h2 className="text-sm font-black uppercase tracking-[0.3em]">Platform Settlement</h2>
        <div className="size-10" />
      </header>

      <main className="flex-1 pb-40 px-6">
        <section className="flex flex-col items-center justify-center py-12 text-center">
          <span className="text-[10px] font-black text-muted-foreground mb-2 uppercase tracking-[0.3em] opacity-60">Final Amount</span>
          <h1 className="text-6xl font-black tracking-tighter text-primary">₣{totalAmount.toLocaleString()}</h1>
          <div className="mt-6 flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 shadow-sm animate-in zoom-in-95 duration-700">
            <Sparkles className="size-3.5 text-amber-500 animate-pulse" />
            <span className="text-[10px] font-black text-amber-600 uppercase tracking-widest">Rewards Node: +{Math.floor(totalAmount * (loyaltyConfig?.accrualRate || 1))} Pts</span>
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
                    <Button variant="destructive" size="icon" className="h-14 w-14 rounded-2xl shadow-lg shadow-destructive/20" onClick={() => { setAppliedPromo(null); setPromoCode(''); }}><X /></Button>
                ) : (
                    <Button className="h-14 px-8 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20" onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo}>{isValidatingPromo ? '...' : 'Verify'}</Button>
                )}
            </div>
        </section>

        <section className="mb-10">
          <div className="flex items-center justify-between mb-4 px-1">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Gateway Selector</h3>
             <span className="text-[9px] text-primary font-black uppercase tracking-widest cursor-pointer hover:underline" onClick={() => router.push('/profile/wallet')}>Manage Funds</span>
          </div>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x">
             {paymentMethods.map(method => (
                <div key={method.id}
                     onClick={() => setSelectedPaymentMethod(method.id)}
                     className={cn("relative flex w-44 shrink-0 flex-col justify-between rounded-[2rem] p-5 snap-center transition-all duration-500 cursor-pointer border-2",
                        selectedPaymentMethod === method.id 
                            ? "bg-primary border-primary shadow-2xl shadow-primary/30 text-white"
                            : "bg-card border-border/50 opacity-60 grayscale hover:grayscale-0 hover:opacity-100"
                     )}
                >
                    <div className="flex items-center gap-3 mb-8">
                        <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl transition-colors", selectedPaymentMethod === method.id ? 'bg-white/20' : 'bg-primary/10')}>
                           {method.image ? <Image src={method.image} alt={method.name} width={24} height={24} /> : <method.icon className={cn("h-6 w-6", selectedPaymentMethod === method.id ? 'text-white' : 'text-primary' )} />}
                        </div>
                        <span className="font-black text-sm uppercase tracking-tighter">{method.name}</span>
                    </div>
                    <div>
                        <p className={cn("text-[9px] font-black uppercase tracking-[0.2em] mb-1", selectedPaymentMethod === method.id ? 'text-white/60' : 'text-muted-foreground')}>Current Node</p>
                        <p className="text-base font-black tracking-tight leading-none">
                            {method.id === 'eatapay' ? `₣${userProfile?.wallet?.balance?.toLocaleString() || '0'}` : method.description}
                        </p>
                    </div>
                     {selectedPaymentMethod === method.id && (
                         <div className="absolute top-4 right-4 animate-in zoom-in duration-300">
                             <div className="size-5 rounded-full bg-white flex items-center justify-center"><Check className="size-3 text-primary stroke-[4px]" /></div>
                         </div>
                     )}
                </div>
            ))}
          </div>
        </section>

        <section className="mb-10">
            <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4 ml-1">Audit Summary</h3>
            <div className="rounded-[2rem] bg-card p-6 space-y-4 border border-border/50 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-5"><Receipt size={80} className="rotate-12"/></div>
                <div className="flex justify-between items-center relative z-10">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{serviceType} Subtotal</span>
                    <span className="font-black text-foreground">₣{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center relative z-10">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Platform Fees</span>
                    <span className="font-black text-foreground">₣{(serviceFee + deliveryFee).toLocaleString()}</span>
                </div>
                {appliedPromo && (
                    <div className="flex justify-between items-center text-green-500 font-black relative z-10">
                        <span className="text-[10px] uppercase tracking-widest">Voucher Applied</span>
                        <span>-₣{discount.toLocaleString()}</span>
                    </div>
                )}
                <div className="h-px bg-border/50 my-4 border-dashed"></div>
                <div className="flex justify-between items-end relative z-10">
                    <span className="text-xs font-black uppercase tracking-[0.2em] text-primary">Final Settlement</span>
                    <span className="text-3xl font-black text-primary tracking-tighter text-right leading-none">₣{totalAmount.toLocaleString()}</span>
                </div>
            </div>
        </section>
      </main>

       <footer className="fixed bottom-0 left-0 right-0 z-50 p-6 bg-background/90 backdrop-blur-xl border-t border-border/50 shadow-2xl">
            <div className="max-w-md mx-auto space-y-6">
                <Button 
                    onClick={handlePayment} 
                    disabled={isProcessing || totalAmount <= 0}
                    className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl flex items-center justify-between px-8 shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group overflow-hidden"
                >
                    <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
                    <div className="flex flex-col items-start relative z-10">
                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">{isProcessing ? "Processing" : "Authorize"}</span>
                        <span className="text-lg font-black uppercase tracking-[0.2em]">{isProcessing ? "Gateway Sync..." : "Confirm Securely"}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                        <ArrowRight size={20} />
                    </div>
                </Button>
                <div className="flex items-center justify-center gap-2 opacity-40">
                    <Lock className="size-3 text-primary" />
                    <span className="text-[9px] font-black uppercase tracking-[0.3em]">End-to-End Encrypted Transaction</span>
                </div>
            </div>
       </footer>
    </div>
  );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center p-20 uppercase font-black tracking-widest animate-pulse">Initializing Gateway...</div>}>
            <CheckoutFlow />
        </Suspense>
    )
}
