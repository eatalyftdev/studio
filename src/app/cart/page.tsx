
'use client';

import React, { useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCart } from '@/context/cart-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ArrowLeft, Minus, Plus, Tag, ShoppingBag, Receipt, ArrowRight, Trash2, ShieldCheck } from 'lucide-react';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';

export default function CartPage() {
    const router = useRouter();
    const firestore = useFirestore();
    const { cart, addToCart, removeFromCart, cartTotal, clearCart } = useCart();

    // Fetch Dynamic Delivery Fee from Logistics Config
    const parcelConfigRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/parcels', 'config');
    }, [firestore]);

    const { data: parcelConfig } = useDoc<any>(parcelConfigRef);

    const deliveryFee = useMemo(() => {
        if (!parcelConfig?.weightTiers?.length) return 500;
        // Default food delivery fee uses the base fare of the first logistics bracket
        return parcelConfig.weightTiers[0].baseFare;
    }, [parcelConfig]);

    const serviceFee = cartTotal * 0.05;
    const totalAmount = cartTotal + deliveryFee + serviceFee;

    const vendorId = cart.length > 0 ? cart[0].vendorId : null;

    if (cart.length === 0) {
        return (
            <div className="flex h-screen flex-col bg-background text-foreground font-display max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700">
                <header className="sticky top-0 z-50 flex items-center justify-between border-b border-border/50 bg-background/80 p-4 pt-12 backdrop-blur-xl">
                    <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
                        <ArrowLeft size={20} />
                    </Button>
                    <h2 className="text-sm font-black uppercase tracking-[0.3em]">My Basket</h2>
                    <div className="size-11"></div>
                </header>
                <main className="flex flex-1 flex-col items-center justify-center p-8 text-center gap-6">
                    <div className="size-24 rounded-[2.5rem] bg-secondary flex items-center justify-center mb-2 opacity-40 grayscale">
                        <ShoppingBag size={48} className="text-muted-foreground" />
                    </div>
                    <div className="space-y-2">
                        <h3 className="text-xl font-black uppercase tracking-tighter">Basket is Empty</h3>
                        <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest leading-relaxed">Your culinary journey awaits. <br/> Initialize a mission from the hub.</p>
                    </div>
                    <Button asChild className="mt-4 rounded-xl px-8 h-12 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                        <Link href="/food">Explore Kitchens</Link>
                    </Button>
                </main>
            </div>
        )
    }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground font-display antialiased selection:bg-primary selection:text-white max-w-md mx-auto w-full border-x border-border/50 shadow-2xl animate-in fade-in duration-700 pb-40">
        <header className="sticky top-0 z-50 flex items-center justify-between border-b border-border/50 bg-background/80 p-4 pt-12 backdrop-blur-xl">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 hover:bg-primary hover:text-white transition-all" onClick={() => router.back()}>
                <ArrowLeft size={20} />
            </Button>
            <div className="flex flex-col items-center">
                <h2 className="text-sm font-black uppercase tracking-[0.3em]">My Basket</h2>
                <span className="text-[8px] font-black text-primary uppercase tracking-[0.2em] mt-1 animate-pulse">Settlement Pending</span>
            </div>
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 text-destructive hover:bg-destructive/10 transition-all" onClick={clearCart}>
                <Trash2 size={18} />
            </Button>
        </header>

        <main className="flex-1 overflow-y-auto no-scrollbar space-y-10 py-8 px-6">
            <div className="space-y-4">
                <div className="flex items-center justify-between px-1 mb-2">
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Selected Assets</h3>
                    <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest border-primary/20 text-primary">{cart.length} Types</Badge>
                </div>
                {cart.map(item => {
                     return (
                        <Card key={item.id} className="group relative flex gap-5 p-4 bg-card border-border/50 hover:border-primary/30 transition-all duration-500 rounded-[2rem] shadow-sm overflow-hidden active:scale-[0.99]">
                            <div className="size-20 shrink-0 rounded-2xl bg-secondary/50 border border-border/50 overflow-hidden relative shadow-inner">
                                {item.imageUrl ? <Image src={item.imageUrl} alt={item.name} fill className="object-cover transition-transform duration-700 group-hover:scale-110" /> : <div className="w-full h-full flex items-center justify-center opacity-20"><ShoppingBag /></div>}
                                <div className="absolute inset-0 bg-black/10 mix-blend-multiply"></div>
                            </div>
                            
                            <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                                <div>
                                    <h4 className="text-sm font-black text-foreground uppercase tracking-tighter truncate leading-tight group-hover:text-primary transition-colors">{item.name}</h4>
                                    <p className="text-[9px] text-muted-foreground font-black uppercase tracking-widest opacity-60 mt-1">Standard Prep</p>
                                </div>
                                <p className="text-base font-black text-primary tracking-tighter">₣ {item.price.toLocaleString()}</p>
                            </div>

                            <div className="flex flex-col justify-end items-end shrink-0">
                                <div className="flex items-center gap-1.5 bg-secondary/80 rounded-2xl p-1 border border-border/50 shadow-sm transition-all group-hover:border-primary/20">
                                    <button onClick={() => removeFromCart(item.id)} className="flex size-7 items-center justify-center rounded-xl bg-muted hover:bg-primary text-foreground hover:text-white transition-colors cursor-pointer shadow-sm">
                                        <Minus size={12} />
                                    </button>
                                    <span className="w-6 text-center font-black text-xs text-foreground">{item.quantity}</span>
                                    <button onClick={() => addToCart(item)} className="flex size-7 items-center justify-center rounded-xl bg-primary text-white hover:bg-red-600 transition-colors cursor-pointer shadow-sm shadow-primary/30">
                                        <Plus size={12} />
                                    </button>
                                </div>
                            </div>
                        </Card>
                     )
                })}
            </div>

            <section className="space-y-4">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Voucher Vault</h3>
                <div className="bg-card rounded-[1.5rem] p-5 border border-border/50 shadow-sm flex gap-3 group focus-within:border-primary/30 transition-all">
                    <div className="relative flex-1">
                        <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input className="pl-10 h-12 bg-secondary/50 border-none rounded-xl font-black uppercase tracking-widest text-[10px]" placeholder="CAMPAIGN CODE" type="text" />
                    </div>
                    <Button className="h-12 px-6 rounded-xl font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/10">Verify</Button>
                </div>
            </section>

            <section className="space-y-4">
                <div className="flex items-center gap-2 px-1">
                    <Receipt size={14} className="text-primary" />
                    <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Order Intelligence</h3>
                </div>
                <div className="bg-card rounded-[2rem] p-6 border border-border/50 shadow-sm space-y-4">
                    <div className="flex justify-between items-center text-sm">
                        <span className="font-bold text-muted-foreground uppercase tracking-widest text-[9px]">Net Items</span>
                        <span className="font-black text-foreground">₣ {cartTotal.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="font-bold text-muted-foreground uppercase tracking-widest text-[9px]">E-send Delivery (Sync)</span>
                        <span className="font-black text-foreground">₣ {deliveryFee.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="font-bold text-muted-foreground uppercase tracking-widest text-[9px]">Platform Service (5%)</span>
                        <span className="font-black text-foreground">₣ {serviceFee.toLocaleString()}</span>
                    </div>
                    <div className="border-t border-dashed border-border/50 pt-4 mt-2">
                        <div className="flex justify-between items-end">
                            <span className="text-primary font-black uppercase tracking-[0.2em] text-[10px]">Final Settlement</span>
                            <span className="text-3xl font-black text-primary tracking-tighter leading-none">₣ {totalAmount.toLocaleString()}</span>
                        </div>
                    </div>
                </div>
            </section>
            
            <div className="flex items-center justify-center gap-2 pt-4 opacity-40">
                <ShieldCheck size={14} className="text-primary" />
                <span className="text-[9px] font-black uppercase tracking-[0.3em]">End-to-End Secure Nodes</span>
            </div>
        </main>
        
        <footer className="fixed bottom-10 left-6 right-6 z-50">
            <div className="max-w-lg mx-auto w-full group">
                <Button 
                  onClick={() => router.push(`/checkout?type=Food${vendorId ? `&vendorId=${vendorId}` : ''}`)} 
                  className="w-full bg-primary hover:bg-red-600 active:scale-[0.98] transition-all duration-500 text-white rounded-[2rem] h-20 px-8 flex items-center justify-between shadow-2xl shadow-primary/40 overflow-hidden relative"
                >
                    <div className="flex flex-col items-start relative z-10">
                        <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Process Total</span>
                        <div className="flex items-baseline gap-1">
                            <span className="text-xs font-black">₣</span>
                            <span className="text-2xl font-black tracking-tighter">{totalAmount.toLocaleString()}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 font-black text-xs uppercase tracking-[0.2em] relative z-10">
                        Initialise Dispatch
                        <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10">
                            <ArrowRight size={18} />
                        </div>
                    </div>
                </Button>
            </div>
        </footer>
    </div>
  );
}

    