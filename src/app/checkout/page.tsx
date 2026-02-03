'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useUser, useDoc, useFirestore, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { ArrowLeft, Wallet, Check, CreditCard, Lock, Plus, ArrowRight } from 'lucide-react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { doc, collection, writeBatch, serverTimestamp, updateDoc, addDoc } from 'firebase/firestore';
import { getDatabase, ref, set } from 'firebase/database';
import { useToast } from '@/hooks/use-toast';
import { Suspense } from 'react';

type CartItem = {
    id: string;
    name: string;
    price: number;
    quantity: number;
};

type UserProfile = {
  wallet: {
    balance: number;
  }
};

type SystemSettings = {
    deliveryFee: number;
}

const paymentMethods = [
    { id: 'eatapay', name: 'EataPay', icon: Wallet },
    { id: 'flutterwave', name: 'Flutterwave', image: '/logos/flutterwave.svg', description: 'Auto-Debit' },
    { id: 'momo', name: 'MoMo', image: '/logos/mtn.svg', description: '**** 8829' },
];

const savedCards = [
    { id: 'mastercard', name: 'Mastercard', image: '/logos/mastercard.svg', last4: '8888' },
    { id: 'visa', name: 'Visa', image: '/logos/visa.svg', last4: '4242' },
]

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

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  
  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'settings', 'global');
  }, [firestore]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: systemSettings, isLoading: areSettingsLoading } = useDoc<SystemSettings>(settingsRef);

  useEffect(() => {
    const cartData = searchParams.get('cart');
    const type = searchParams.get('type');
    const fare = searchParams.get('fare');

    if (cartData) {
      try {
        const parsedCart = JSON.parse(cartData);
        setCart(parsedCart);
        setServiceType('Food Order');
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
  const deliveryFee = systemSettings?.deliveryFee ?? 0;
  const serviceFee = subtotal * 0.05; // 5% service fee
  const discount = 0; // Fixed discount or dynamic
  const totalAmount = subtotal + serviceFee + deliveryFee - discount;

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
        const vendorId = searchParams.get('vendorId');
        const batch = writeBatch(firestore);

        // 1. Deduct from user's wallet
        const newBalance = userProfile.wallet.balance - totalAmount;
        batch.update(userProfileRef, { 'wallet.balance': newBalance, 'wallet.updatedAt': serverTimestamp() });

        // 2. Create a transaction record in user's subcollection
        const transactionsColRef = collection(firestore, 'users', user.uid, 'transactions');
        const newTransactionRef = doc(transactionsColRef);
        const transactionData = {
            id: newTransactionRef.id,
            amount: totalAmount,
            type: 'debit',
            status: 'completed',
            details: `Payment for ${serviceType}`,
            transactionDate: serverTimestamp(),
            items: cart.length > 0 ? cart : null,
            fees: {
                subtotal: subtotal,
                service: serviceFee,
                delivery: deliveryFee,
                discount: discount
            }
        };
        batch.set(newTransactionRef, transactionData);
        

        // 3. Create the actual order/ride/job document
        if (serviceType === 'Food Order' && cart.length > 0 && vendorId) {
            const vendorOrdersColRef = collection(firestore, 'vendors', vendorId, 'food_orders');
            const newOrderRef = doc(vendorOrdersColRef);
            const orderData = {
                id: newOrderRef.id,
                userId: user.uid,
                vendorId: vendorId,
                items: cart,
                totalAmount: totalAmount,
                status: 'pending',
                orderDate: serverTimestamp(),
                deliveryAddress: 'Default Address', // In production, get from user profile or selection
            };
            batch.set(newOrderRef, orderData);

            // 4. MIRROR TO RTDB for instant Vendor Alert (Non-Stop Architecture)
            const rtdb = getDatabase(firebaseApp);
            const pendingOrderRtdbRef = ref(rtdb, `pending_orders/${vendorId}/${newOrderRef.id}`);
            await set(pendingOrderRtdbRef, {
                ...orderData,
                customerName: user.displayName || 'Guest User',
                orderDate: Date.now() // RTDB uses number timestamps usually
            });
        }

        await batch.commit();

        toast({ title: "Payment Successful!", description: "Your order has been placed." });
        router.push('/dashboard');

    } catch (error: any) {
        console.error("Payment Error:", error);
        toast({ title: "Payment Failed", description: error.message, variant: 'destructive' });
    } finally {
        setIsProcessing(false);
    }
  };

  if (isUserLoading || isProfileLoading || areSettingsLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return null;
  }

  if (cart.length === 0 && baseFare === 0) {
    return <div className="flex min-h-screen items-center justify-center">No items in checkout.</div>
  }

  return (
     <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-background">
      <header className="flex items-center justify-between p-4 sticky top-0 z-10 bg-background/90 backdrop-blur-md border-b">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <h2 className="text-lg font-bold">Checkout</h2>
        <div className="w-10"></div>
      </header>

      <main className="flex-1">
        <section className="flex flex-col items-center justify-center pt-6 pb-8">
          <span className="text-sm font-medium text-muted-foreground mb-1 uppercase tracking-wider">Total to pay</span>
          <h1 className="text-5xl font-bold tracking-tight text-primary">₣{totalAmount.toFixed(2)}</h1>
        </section>

        <section className="mb-6">
          <div className="flex items-center justify-between px-5 mb-3">
            <h3 className="text-lg font-bold uppercase tracking-tight">Payment Method</h3>
             <span className="text-xs text-primary font-bold cursor-pointer" onClick={() => router.push('/profile/wallet')}>Manage Wallet</span>
          </div>
          <div className="flex gap-4 overflow-x-auto px-5 pb-4 no-scrollbar snap-x">
             {paymentMethods.map(method => (
                <div key={method.id}
                     onClick={() => setSelectedPaymentMethod(method.id)}
                     className={cn("relative flex w-40 shrink-0 flex-col justify-between rounded-xl p-4 snap-center transition-all cursor-pointer border",
                        selectedPaymentMethod === method.id 
                            ? "bg-primary shadow-lg shadow-primary/20 border-primary"
                            : "bg-card border-border opacity-70 hover:opacity-100"
                     )}
                >
                   {method.id === 'eatapay' && (
                     <div className="absolute right-0 top-0 p-2 opacity-20">
                       <Wallet className="h-12 w-12 text-white" />
                     </div>
                   )}
                    <div className="flex items-center gap-2 mb-6">
                        <div className={cn("flex h-8 w-8 items-center justify-center rounded-full", selectedPaymentMethod === method.id ? 'bg-white/20' : 'bg-primary/10')}>
                           {method.image ? <Image src={method.image} alt={method.name} width={20} height={20} /> : <method.icon className={cn("h-5 w-5", selectedPaymentMethod === method.id ? 'text-white' : 'text-primary' )} />}
                        </div>
                        <span className={cn("font-bold text-sm", selectedPaymentMethod === method.id && 'text-white')}>{method.name}</span>
                    </div>
                    <div>
                        <p className={cn("text-[10px] font-bold uppercase tracking-wider", selectedPaymentMethod === method.id ? 'text-white/80' : 'text-muted-foreground')}>{method.id === 'eatapay' ? 'Wallet' : 'Status'}</p>
                        <p className={cn("text-base font-bold", selectedPaymentMethod === method.id && 'text-white')}>
                            {method.id === 'eatapay' ? `₣${userProfile?.wallet?.balance?.toFixed(2) || '0.00'}` : method.description}
                        </p>
                    </div>
                     {selectedPaymentMethod === method.id && (
                        <div className="absolute -top-2 -right-2 bg-background text-primary rounded-full p-0.5 border-2 border-primary">
                            <Check className="h-4 w-4" />
                        </div>
                     )}
                </div>
            ))}
          </div>
        </section>

        <section className="px-5 mb-6">
            <h3 className="text-lg font-bold mb-3 uppercase tracking-tight">Saved Cards</h3>
            <RadioGroup onValueChange={setSelectedPaymentMethod} value={selectedPaymentMethod} className="flex flex-col gap-3">
                 {savedCards.map(card => (
                    <Label key={card.id} className="flex items-center gap-4 p-4 rounded-xl bg-card border border-border has-[:checked]:border-primary hover:border-primary/50 cursor-pointer transition-colors shadow-sm">
                        <RadioGroupItem value={card.id} id={card.id} />
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-background">
                            <Image src={card.image} alt={card.name} width={30} height={30} className="object-contain" />
                        </div>
                        <div className="flex-1">
                            <p className="font-bold text-sm">{card.name}</p>
                            <p className="text-xs text-muted-foreground font-mono">**** {card.last4}</p>
                        </div>
                    </Label>
                ))}
            </RadioGroup>
        </section>
        
        <section className="px-5 mb-8">
             <Accordion type="single" collapsible>
                <AccordionItem value="add-card" className="border-none">
                     <div className="rounded-xl border border-border bg-card overflow-hidden">
                        <AccordionTrigger className="p-4 text-left hover:no-underline">
                             <div className="flex items-center gap-3">
                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                                    <Plus className="h-5 w-5" />
                                </div>
                                <span className="font-bold text-sm">Add new payment method</span>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="px-4 pb-5 pt-0">
                            <div className="space-y-4">
                                <div className="relative">
                                    <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1 block">Cardholder Name</Label>
                                    <Input className="bg-background h-12" placeholder="John Doe" type="text"/>
                                </div>
                                <div className="relative">
                                    <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1 block">Card Number</Label>
                                    <Input className="bg-background font-mono h-12" inputMode="numeric" placeholder="0000 0000 0000 0000" type="text"/>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1 block">Expiry</Label>
                                        <Input className="bg-background font-mono h-12" inputMode="numeric" placeholder="MM/YY" type="text"/>
                                    </div>
                                    <div>
                                        <Label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1 block">CVV</Label>
                                        <Input className="bg-background font-mono h-12" inputMode="numeric" placeholder="123" type="text"/>
                                    </div>
                                </div>
                            </div>
                        </AccordionContent>
                    </div>
                </AccordionItem>
            </Accordion>
        </section>

        <section className="px-5 mb-8">
            <h3 className="text-lg font-bold mb-3 uppercase tracking-tight">Order Summary</h3>
            <div className="rounded-xl bg-card p-5 space-y-3 border border-border shadow-sm">
                <div className="flex justify-between text-sm text-muted-foreground">
                    <span className="font-medium">{serviceType === 'Food Order' ? 'Items Subtotal' : 'Base Fare'}</span>
                    <span className="font-bold text-foreground">₣{subtotal.toFixed(2)}</span>
                </div>
                 <div className="flex justify-between text-sm text-muted-foreground">
                    <span className="font-medium">Delivery Fee</span>
                    <span className="font-bold text-foreground">₣{deliveryFee.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm text-muted-foreground">
                    <span className="font-medium">Service Fee</span>
                    <span className="font-bold text-foreground">₣{serviceFee.toFixed(2)}</span>
                </div>
                <div className="h-px bg-border my-2 border-dashed"></div>
                <div className="flex justify-between text-lg font-bold">
                    <span className="uppercase tracking-tight">Total</span>
                    <span className="text-primary text-xl">₣{totalAmount.toFixed(2)}</span>
                </div>
            </div>
        </section>

      </main>

       <footer className="sticky bottom-0 z-10 px-5 pb-8 pt-4 bg-background border-t">
            <Button className="w-full h-16 bg-primary hover:bg-red-600 text-white font-bold rounded-xl flex items-center justify-between px-6 group transition-all active:scale-[0.98] shadow-lg shadow-primary/20" onClick={handlePayment} disabled={isProcessing}>
                <span className="text-base tracking-wide uppercase">{isProcessing ? "Authorizing..." : "Place Order"}</span>
                <div className="flex items-center gap-3">
                    <span className="font-bold text-xl">₣{totalAmount.toFixed(2)}</span>
                    <ArrowRight className="group-hover:translate-x-1 transition-transform" />
                </div>
            </Button>
            <div className="mt-6 flex items-center justify-center gap-1.5 opacity-50">
                <Lock className="h-3 w-3" />
                <span className="text-[10px] font-bold uppercase tracking-widest">End-to-End Encrypted Secure Checkout</span>
            </div>
       </footer>
    </div>
  );
}

function LoadingSpinner() {
    return (
        <div className="flex h-screen w-full items-center justify-center bg-background">
            <div className="flex flex-col items-center gap-4">
                <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
                <p className="text-sm font-bold text-muted-foreground animate-pulse">Initializing Secure Payment Gateway...</p>
            </div>
        </div>
    )
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <CheckoutFlow />
        </Suspense>
    )
}
