
'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { ArrowLeft, Wallet, Check, CreditCard, Lock, Plus, ArrowRight, Tag, X, Sparkles } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { doc, collection, writeBatch, serverTimestamp, updateDoc, addDoc, increment, getDoc, arrayUnion } from 'firebase/firestore';
import { getDatabase, ref, set } from 'firebase/database';
import { useToast } from '@/hooks/use-toast';
import { Suspense } from 'react';
import { validatePromoCode } from '@/lib/promo-engine';
import LoadingSpinner from '@/components/loading-spinner';

type CartItem = {
    id: string;
    name: string;
    price: number;
    quantity: number;
};

type UserProfile = {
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
    { id: 'flutterwave', name: 'Flutterwave', image: '/logos/flutterwave.svg', description: 'Auto-Debit' },
    { id: 'momo', name: 'MoMo', image: '/logos/mtn.svg', description: '**** 8829' },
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

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: loyaltyConfig, isLoading: isLoyaltyLoading } = useDoc<LoyaltyConfig>(loyaltyConfigRef);

  useEffect(() => {
    const cartData = searchParams.get('cart');
    const type = searchParams.get('type');
    const fare = searchParams.get('fare');

    if (cartData) {
      try {
        const parsedCart = JSON.parse(cartData);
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
  const deliveryFee = 500;
  const serviceFee = subtotal * 0.05;
  
  const discount = appliedPromo ? appliedPromo.discountAmount : 0;
  const totalAmount = Math.max(0, subtotal + serviceFee + deliveryFee - discount);

  const handleApplyPromo = async () => {
    if (!promoCode || !firestore || !user) return;
    setIsValidatingPromo(true);
    
    // Normalize service type for the engine (admin panel uses 'Bus')
    const normalizedType = serviceType === 'Bus' ? 'Bus' : (serviceType === 'Food' ? 'Food' : 'Rides');
    
    try {
        const result = await validatePromoCode(
            firestore,
            promoCode,
            user.uid,
            normalizedType,
            subtotal
        );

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
     if (!user || !firestore || !userProfileRef || !userProfile?.wallet || !firebaseApp) {
        toast({ title: "Error", description: "Authentication or service error. Please try again.", variant: 'destructive'});
        return;
    }

    if (userProfile.wallet.balance < totalAmount) {
        toast({ title: "Insufficient Balance", description: "Please top up your EataPay wallet.", variant: 'destructive'});
        return;
    }
    
    setIsProcessing(true);
    
    try {
        const batch = writeBatch(firestore);

        // 1. Deduct from user's wallet AND grant Loyalty Points
        const newBalance = userProfile.wallet.balance - totalAmount;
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

        // 2. Create a transaction record
        const transactionRef = doc(collection(firestore, 'transactions'));
        batch.set(transactionRef, {
            id: transactionRef.id,
            userId: user.uid,
            amount: totalAmount,
            type: 'payment',
            status: 'completed',
            serviceType: serviceType || 'Service',
            details: `Payment for ${serviceType || 'Order'}`,
            transactionDate: serverTimestamp(),
            promoApplied: appliedPromo ? appliedPromo.promo.code : null,
            discount: discount,
            loyaltyEarned: starPoints
        });

        // 3. Update Promo Usage
        if (appliedPromo) {
            const promoRef = doc(firestore, 'promo_codes', appliedPromo.promo.id);
            batch.update(promoRef, { usedCount: increment(1) });

            const usageId = `${appliedPromo.promo.id}_${user.uid}`;
            const usageRef = doc(firestore, 'promo_usage', usageId);
            batch.set(usageRef, {
                promoId: appliedPromo.promo.id,
                userId: user.uid,
                usedCount: increment(1),
                lastUsedAt: serverTimestamp()
            }, { merge: true });
        }

        let redirectId = '';

        // 4. Service Specific Logic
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
                    deliveryAddress: 'Default Address',
                };
                batch.set(orderRef, orderData);

                const rtdb = getDatabase(firebaseApp);
                const pendingOrderRtdbRef = ref(rtdb, `pending_orders/${vendorId}/${orderRef.id}`);
                await set(pendingOrderRtdbRef, {
                    ...orderData,
                    customerName: user.displayName || 'Guest User',
                    orderDate: Date.now()
                });
                redirectId = orderRef.id;
            }
        } else if (serviceType === 'Bus') {
            const tripId = searchParams.get('tripId');
            const seats = searchParams.get('seats')?.split(',') || [];
            
            if (tripId && seats.length > 0) {
                const bookingRef = doc(collection(firestore, 'bus'));
                const tripRef = doc(firestore, 'trips', tripId);
                const tripSnap = await getDoc(tripRef);
                const tripData = tripSnap.data();

                if (!tripSnap.exists()) throw new Error("Trip node expired.");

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
                
                // Update trip occupancy and lock seats
                batch.update(tripRef, {
                    occupancy: increment(seats.length),
                    bookedSeats: arrayUnion(...seats),
                    updatedAt: serverTimestamp()
                });
                
                redirectId = bookingRef.id;
            }
        }

        await batch.commit();

        toast({ title: "Payment Successful!", description: `Mission authorized. Earned ${starPoints} ${loyaltyConfig?.pointsName || 'Stars'}!` });
        
        if (serviceType === 'Bus' && redirectId) {
            router.push(`/bus/success/${redirectId}`);
        } else {
            router.push('/dashboard');
        }

    } catch (error: any) {
        console.error("Payment Error:", error);
        toast({ title: "Payment Failed", description: error.message, variant: 'destructive' });
    } finally {
        setIsProcessing(false);
    }
  };

  if (isUserLoading || isProfileLoading || isLoyaltyLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return null;
  }

  const pName = loyaltyConfig?.pointsName || 'Stars';
  const aRate = loyaltyConfig?.accrualRate || 1;

  return (
     <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-background">
      <header className="flex items-center justify-between p-4 sticky top-0 z-10 bg-background/90 backdrop-blur-md border-b">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <h2 className="text-lg font-bold uppercase tracking-tighter">Checkout</h2>
        <div className="w-10"></div>
      </header>

      <main className="flex-1 pb-40">
        <section className="flex flex-col items-center justify-center pt-8 pb-10">
          <span className="text-xs font-bold text-muted-foreground mb-1 uppercase tracking-[0.2em]">Platform Settlement</span>
          <h1 className="text-5xl font-black tracking-tighter text-primary">₣{totalAmount.toLocaleString()}</h1>
          <div className="mt-4 flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20">
            <Sparkles className="size-3 text-amber-500" />
            <span className="text-[10px] font-black text-amber-600 uppercase tracking-widest">Earn {Math.floor(totalAmount * aRate)} {pName}</span>
          </div>
        </section>

        <section className="px-5 mb-8">
            <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground">Promo Code</h3>
            </div>
            <div className="flex gap-2">
                <div className="relative flex-1">
                    <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                        className="pl-10 h-12 rounded-xl bg-secondary border-none font-bold uppercase placeholder:normal-case" 
                        placeholder="Enter code" 
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value)}
                        disabled={!!appliedPromo || isValidatingPromo}
                    />
                </div>
                {appliedPromo ? (
                    <Button variant="destructive" size="icon" className="h-12 w-12 rounded-xl" onClick={() => { setAppliedPromo(null); setPromoCode(''); }}>
                        <X />
                    </Button>
                ) : (
                    <Button className="h-12 px-6 rounded-xl font-bold uppercase tracking-widest text-xs" onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo}>
                        {isValidatingPromo ? '...' : 'Apply'}
                    </Button>
                )}
            </div>
            {appliedPromo && (
                <p className="mt-2 text-xs font-bold text-green-500 uppercase tracking-widest ml-1 animate-in fade-in slide-in-from-top-1">
                    Campaign applied: {appliedPromo.promo.name}
                </p>
            )}
        </section>

        <section className="mb-8">
          <div className="flex items-center justify-between px-5 mb-3">
            <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground">Settlement Method</h3>
             <span className="text-[10px] text-primary font-black uppercase tracking-widest cursor-pointer" onClick={() => router.push('/profile/wallet')}>Manage</span>
          </div>
          <div className="flex gap-4 overflow-x-auto px-5 pb-4 no-scrollbar snap-x">
             {paymentMethods.map(method => (
                <div key={method.id}
                     onClick={() => setSelectedPaymentMethod(method.id)}
                     className={cn("relative flex w-40 shrink-0 flex-col justify-between rounded-2xl p-4 snap-center transition-all duration-200 cursor-pointer border-2",
                        selectedPaymentMethod === method.id 
                            ? "bg-primary border-primary shadow-lg shadow-primary/20"
                            : "bg-card border-border/50 opacity-70"
                     )}
                >
                    <div className="flex items-center gap-2 mb-6">
                        <div className={cn("flex h-8 w-8 items-center justify-center rounded-full", selectedPaymentMethod === method.id ? 'bg-white/20' : 'bg-primary/10')}>
                           {method.image ? <Image src={method.image} alt={method.name} width={20} height={20} /> : <method.icon className={cn("h-5 w-5", selectedPaymentMethod === method.id ? 'text-white' : 'text-primary' )} />}
                        </div>
                        <span className={cn("font-bold text-sm", selectedPaymentMethod === method.id && 'text-white')}>{method.name}</span>
                    </div>
                    <div>
                        <p className={cn("text-[10px] font-bold uppercase tracking-widest", selectedPaymentMethod === method.id ? 'text-white/80' : 'text-muted-foreground')}>{method.id === 'eatapay' ? 'Balance' : 'Status'}</p>
                        <p className={cn("text-base font-bold", selectedPaymentMethod === method.id && 'text-white')}>
                            {method.id === 'eatapay' ? `₣${userProfile?.wallet?.balance?.toLocaleString() || '0'}` : method.description}
                        </p>
                    </div>
                     {selectedPaymentMethod === method.id && <Check className="absolute top-3 right-3 h-4 w-4 text-white" />}
                </div>
            ))}
          </div>
        </section>

        <section className="px-5 mb-8">
            <h3 className="text-sm font-black uppercase tracking-widest text-muted-foreground mb-3">Audit Summary</h3>
            <div className="rounded-2xl bg-card p-5 space-y-3 border border-border/50 shadow-sm">
                <div className="flex justify-between text-sm">
                    <span className="font-bold text-muted-foreground uppercase tracking-tighter">{serviceType} Subtotal</span>
                    <span className="font-black text-foreground">₣{subtotal.toLocaleString()}</span>
                </div>
                 <div className="flex justify-between text-sm">
                    <span className="font-bold text-muted-foreground uppercase tracking-tighter">Delivery Fee</span>
                    <span className="font-black text-foreground">₣{deliveryFee.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-sm">
                    <span className="font-bold text-muted-foreground uppercase tracking-tighter">Service Fee</span>
                    <span className="font-black text-foreground">₣{serviceFee.toLocaleString()}</span>
                </div>
                {appliedPromo && (
                    <div className="flex justify-between text-sm text-green-500 font-bold">
                        <span className="uppercase tracking-tighter">Rewards Discount</span>
                        <span>-₣{discount.toLocaleString()}</span>
                    </div>
                )}
                <div className="h-px bg-border/50 my-2 border-dashed"></div>
                <div className="flex justify-between items-end">
                    <span className="text-sm font-black uppercase tracking-widest text-primary">Final Amount</span>
                    <span className="text-2xl font-black tracking-tighter text-primary">₣{totalAmount.toLocaleString()}</span>
                </div>
            </div>
        </section>
      </main>

       <footer className="fixed bottom-0 left-0 right-0 z-10 px-5 pb-10 pt-4 bg-background/90 backdrop-blur-xl border-t border-border/50">
            <div className="max-w-md auto">
                <Button className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl flex items-center justify-between px-6 group transition-all active:scale-[0.98] shadow-xl shadow-primary/20" onClick={handlePayment} disabled={isProcessing}>
                    <span className="text-sm tracking-widest uppercase">{isProcessing ? "AUTHORIZING..." : "PROCESS SETTLEMENT"}</span>
                    <div className="flex items-center gap-3">
                        <span className="font-black text-xl tracking-tighter">₣{totalAmount.toLocaleString()}</span>
                        <ArrowRight className="group-hover:translate-x-1 transition-transform" />
                    </div>
                </Button>
                <div className="mt-6 flex items-center justify-center gap-1.5 opacity-40">
                    <Lock className="h-3 w-3" />
                    <span className="text-[9px] font-black uppercase tracking-[0.2em]">End-to-End Secure Transaction</span>
                </div>
            </div>
       </footer>
    </div>
  );
}

function LoadingSpinnerCustom() {
    return (
        <div className="flex h-screen w-full items-center justify-center bg-background">
            <div className="flex flex-col items-center gap-4">
                <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
                <p className="text-xs font-black text-muted-foreground animate-pulse uppercase tracking-[0.2em]">Initializing Gateway...</p>
            </div>
        </div>
    )
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<LoadingSpinnerCustom />}>
            <CheckoutFlow />
        </Suspense>
    )
}
