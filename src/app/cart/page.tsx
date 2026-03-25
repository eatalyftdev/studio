'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCart } from '@/context/cart-context';
import { useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ArrowLeft, Minus, Plus, Tag, ShoppingBag, Receipt, ArrowRight, Trash2, ShieldCheck, Activity, Zap, X, CheckCircle2, Loader2 } from 'lucide-react';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { validatePromoAction } from '@/ai/flows/promo-flow';

export default function CartPage() {
    const router = useRouter();
    const firestore = useFirestore();
    const { user } = useUser();
    const { toast } = useToast();
    const { cart, addToCart, removeFromCart, cartTotal, clearCart } = useCart();

    const [promoCode, setPromoCode] = useState('');
    const [appliedPromo, setAppliedPromo] = useState<any>(null);
    const [isValidatingPromo, setIsValidatingPromo] = useState(false);

    // Fetch Dynamic Delivery Fee from Logistics Config
    const parcelConfigRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/parcels', 'config');
    }, [firestore]);

    const { data: parcelConfig } = useDoc<any>(parcelConfigRef);

    const deliveryFee = useMemo(() => {
        if (!parcelConfig?.weightTiers?.length) return 500;
        return parcelConfig.weightTiers[0].baseFare;
    }, [parcelConfig]);

    const discount = appliedPromo ? appliedPromo.discountAmount : 0;
    const serviceFee = cartTotal * 0.05;
    const totalAmount = Math.max(0, cartTotal + deliveryFee + serviceFee - discount);
    const vendorId = cart.length > 0 ? cart[0].vendorId : null;

    const handleApplyPromo = async () => {
        if (!promoCode || !user || isValidatingPromo) return;
        if (cartTotal <= 0) {
            toast({ variant: 'destructive', title: 'Add items first', description: 'Your basket must have items to apply a promo.' });
            return;
        }
        setIsValidatingPromo(true);
        try {
            const result = await validatePromoAction({ code: promoCode, userId: user.uid, serviceType: 'Food', orderAmount: cartTotal });
            if (result.isValid) {
                setAppliedPromo(result);
                toast({ title: 'Voucher Synchronized', variant: 'success' });
            } else {
                toast({ variant: 'destructive', title: 'Voucher Rejected', description: (result as { error?: string }).error });
            }
        } catch {
            toast({ variant: 'destructive', title: 'Validation node offline' });
        } finally {
            setIsValidatingPromo(false);
        }
    };

    if (cart.length === 0) {
        return (
            <div className="flex h-svh flex-col bg-background text-foreground font-display max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700">
                <header className="sticky top-0 z-50 flex items-center justify-between border-b border-border/50 bg-background/80 p-6 pt-12 backdrop-blur-xl">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <h2 className="text-sm font-black uppercase tracking-[0.3em]">My Basket</h2>
                    <div className="size-11"></div>
                </header>
                <main className="flex flex-1 flex-col items-center justify-center p-10 text-center gap-8">
                    <div className="relative">
                        <div className="absolute inset-0 bg-primary/5 rounded-full blur-3xl animate-pulse"></div>
                        <div className="relative size-24 rounded-[2.5rem] bg-secondary flex items-center justify-center opacity-40 grayscale">
                            <ShoppingBag size={48} className="text-muted-foreground" />
                        </div>
                    </div>
                    <div className="space-y-3">
                        <h3 className="text-2xl font-black uppercase tracking-tighter text-foreground">Basket is Empty</h3>
                        <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest leading-relaxed max-w-[200px] mx-auto opacity-60">
                            Your culinary journey awaits. Initialize a mission from the hub.
                        </p>
                    </div>
                    <Button asChild className="rounded-2xl px-10 h-14 font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 transition-all active:scale-95">
                        <Link href="/food">Explore Kitchens</Link>
                    </Button>
                </main>
            </div>
        )
    }

  return (
    <div className="flex h-svh flex-col bg-background text-foreground font-display antialiased selection:bg-primary selection:text-white max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700 overflow-hidden">
        <header className="sticky top-0 z-50 flex items-center justify-between border-b border-border/50 bg-background/80 p-6 pt-12 backdrop-blur-xl shrink-0">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-primary hover:text-white transition-all active:scale-90" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center">
                <h2 className="text-sm font-black uppercase tracking-[0.3em]">My Basket</h2>
                <div className="flex items-center gap-1.5 mt-1">
                    <span className="size-1.5 rounded-full bg-primary animate-pulse"></span>
                    <span className="text-[8px] font-black text-primary uppercase tracking-[0.2em]">Settlement Pending</span>
                </div>
            </div>
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 text-destructive hover:bg-destructive/10 transition-all active:scale-90" onClick={clearCart}>
                <Trash2 size={18} />
            </Button>
        </header>

        <main className="flex-1 overflow-y-auto no-scrollbar space-y-10 py-8 px-6">
            <div className="space-y-4">
                <div className="flex items-center justify-between px-1 mb-2">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Asset manifest</h3>
                    <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary bg-primary/5">{cart.length} Core Items</Badge>
                </div>
                {cart.map(item => (
                    <Card key={item.id} className="group relative flex gap-5 p-4 bg-card border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2.2rem] shadow-sm overflow-hidden active:scale-[0.99]">
                        <div className="size-20 shrink-0 rounded-2xl bg-secondary/50 border border-border/50 overflow-hidden relative shadow-inner">
                            {item.imageUrl ? <Image src={item.imageUrl} alt={item.name} fill className="object-cover transition-transform duration-700 group-hover:scale-110" /> : <div className="w-full h-full flex items-center justify-center opacity-20"><ShoppingBag /></div>}
                            <div className="absolute inset-0 bg-black/5 mix-blend-multiply"></div>
                        </div>
                        
                        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                            <div className="space-y-1">
                                <h4 className="text-sm font-black text-foreground uppercase tracking-tighter truncate group-hover:text-primary transition-colors">{item.name}</h4>
                                <p className="text-[8px] text-muted-foreground font-black uppercase tracking-widest opacity-40">Verified Asset Node</p>
                            </div>
                            <p className="text-lg font-black text-primary tracking-tighter">₣ {item.price.toLocaleString()}</p>
                        </div>

                        <div className="flex flex-col justify-center items-end shrink-0">
                            <div className="flex items-center gap-2 bg-secondary/80 rounded-2xl p-1 border border-border/50 shadow-inner transition-all group-hover:border-primary/20">
                                <button onClick={() => removeFromCart(item.id)} className="flex size-8 items-center justify-center rounded-xl bg-background border border-border/50 hover:bg-primary text-foreground hover:text-white transition-all cursor-pointer shadow-sm active:scale-90">
                                    <Minus size={14} />
                                </button>
                                <span className="w-6 text-center font-black text-xs text-foreground">{item.quantity}</span>
                                <button onClick={() => addToCart(item)} className="flex size-8 items-center justify-center rounded-xl bg-primary text-white hover:bg-red-600 transition-all cursor-pointer shadow-lg shadow-primary/20 active:scale-90">
                                    <Plus size={14} />
                                </button>
                            </div>
                        </div>
                        <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    </Card>
                ))}
            </div>

            <section className="space-y-4">
                <div className="flex items-center justify-between px-1 mb-2">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Voucher sync</h3>
                    <Zap size={14} className="text-primary opacity-20" />
                </div>
                <div className="bg-card rounded-[1.8rem] p-2 border border-border/50 shadow-sm flex gap-3 group focus-within:border-primary/30 transition-all">
                    <div className="relative flex-1">
                        <Tag className={cn("absolute left-4 top-1/2 -translate-y-1/2 size-4 transition-colors", appliedPromo ? "text-primary" : "text-muted-foreground group-focus-within:text-primary")} />
                        <Input
                            className="pl-11 h-12 bg-secondary/50 border-none rounded-2xl font-black uppercase tracking-[0.3em] text-[9px] shadow-inner"
                            placeholder={appliedPromo ? `VOUCHER SYNCED: -₣${appliedPromo.discountAmount}` : "ENTER CAMPAIGN CODE"}
                            type="text"
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                            disabled={!!appliedPromo}
                        />
                        {appliedPromo && (
                            <button onClick={() => { setAppliedPromo(null); setPromoCode(''); }} className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors">
                                <X size={14} />
                            </button>
                        )}
                    </div>
                    {!appliedPromo ? (
                        <Button onClick={handleApplyPromo} disabled={!promoCode || isValidatingPromo} className="h-12 px-8 rounded-2xl font-black uppercase tracking-widest text-[9px] shadow-lg shadow-primary/10 active:scale-95 transition-all">
                            {isValidatingPromo ? <Loader2 className="size-4 animate-spin" /> : 'Verify'}
                        </Button>
                    ) : (
                        <div className="h-12 px-4 flex items-center justify-center rounded-2xl bg-green-500/10 text-green-600">
                            <CheckCircle2 size={18} />
                        </div>
                    )}
                </div>
            </section>

            <section className="space-y-4">
                <div className="flex items-center gap-2 px-1">
                    <Receipt size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Settlement Logic</h3>
                </div>
                <div className="bg-card rounded-[2.5rem] p-8 border border-border/50 shadow-sm space-y-5 relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-primary/20 to-transparent"></div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="font-bold text-muted-foreground uppercase tracking-widest text-[9px]">Asset Total</span>
                        <span className="font-black text-foreground">₣ {cartTotal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="font-bold text-muted-foreground uppercase tracking-widest text-[9px]">Logistics Proxy</span>
                        <span className="font-black text-foreground">₣ {deliveryFee.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="font-bold text-muted-foreground uppercase tracking-widest text-[9px]">Protocol Fee (5%)</span>
                        <span className="font-black text-foreground">₣ {Math.round(serviceFee).toLocaleString()}</span>
                    </div>
                    {discount > 0 && (
                        <div className="flex justify-between items-center text-sm text-green-500">
                            <span className="font-bold uppercase tracking-widest text-[9px]">Promo Discount</span>
                            <span className="font-black">-₣ {discount.toLocaleString()}</span>
                        </div>
                    )}
                    <div className="h-px bg-border/50 border-dashed pt-2"></div>
                    <div className="flex justify-between items-end">
                        <div className="flex flex-col">
                            <span className="text-primary font-black uppercase tracking-[0.2em] text-[10px]">Final Settlement</span>
                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">Fully Authorized</span>
                        </div>
                        <span className="text-4xl font-black text-primary tracking-tighter leading-none">₣ {totalAmount.toLocaleString()}</span>
                    </div>
                    <div className="absolute -right-6 -bottom-6 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                </div>
            </section>
            
            <div className="flex flex-col items-center justify-center gap-4 py-6 opacity-30 grayscale group">
                <ShieldCheck size={24} className="group-hover:text-primary transition-colors duration-700" />
                <p className="text-[9px] font-black uppercase tracking-[0.4em] leading-relaxed text-center px-10">
                    End-to-End Encrypted Node <br/> Protocol AM-04 Active
                </p>
            </div>
        </main>
        
        <footer className="p-6 bg-background/90 backdrop-blur-xl border-t border-border/50 shrink-0 shadow-[0_-10px_50px_rgba(0,0,0,0.15)] relative z-20 pb-safe">
            <Button 
                onClick={() => {
                    const params = new URLSearchParams({ type: 'Food', deliveryFee: deliveryFee.toString() });
                    if (vendorId) params.set('vendorId', vendorId);
                    if (appliedPromo?.promo) {
                        params.set('promoCode', appliedPromo.promo.code);
                        params.set('promoId', appliedPromo.promo.id);
                        params.set('discount', (appliedPromo.discountAmount ?? 0).toString());
                    }
                    router.push(`/checkout?${params.toString()}`);
                }}
                className="w-full bg-primary hover:bg-red-600 active:scale-[0.98] transition-all duration-500 text-white rounded-[2rem] h-20 px-8 flex items-center justify-between shadow-2xl shadow-primary/40 group overflow-hidden relative border border-white/10"
            >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                <div className="flex flex-col items-start relative z-10">
                    <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Process Manifest</span>
                    <div className="flex items-baseline gap-1">
                        <span className="text-xs font-black">₣</span>
                        <span className="text-2xl font-black tracking-tighter">{totalAmount.toLocaleString()}</span>
                    </div>
                </div>
                <div className="flex items-center gap-3 font-black text-xs uppercase tracking-[0.2em] relative z-10">
                    AUTHORIZE
                    <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10">
                        <ArrowRight size={18} />
                    </div>
                </div>
            </Button>
        </footer>
    </div>
  );
}
