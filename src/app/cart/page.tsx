
'use client';

import React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCart } from '@/context/cart-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowLeft, MoreVertical, Minus, Plus, Tag } from 'lucide-react';
import { PlaceHolderImages } from '@/lib/placeholder-images';

export default function CartPage() {
    const router = useRouter();
    const { cart, addToCart, removeFromCart, cartTotal } = useCart();

    const deliveryFee = 5.00;
    const tax = cartTotal * 0.1; // Example 10% tax
    const totalAmount = cartTotal + deliveryFee + tax;

    if (cart.length === 0) {
        return (
            <div className="flex h-screen flex-col bg-background-dark text-white">
                <header className="sticky top-0 z-50 flex items-center justify-between border-b border-white/5 bg-background-dark/90 p-4 pb-2 backdrop-blur-md">
                    <Button aria-label="Go Back" variant="ghost" size="icon" className="shrink-0 rounded-full" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <h2 className="flex-1 text-center text-lg font-bold leading-tight tracking-[-0.015em]">My Cart</h2>
                    <div className="w-10"></div>
                </header>
                <main className="flex flex-1 items-center justify-center">
                    <p className="text-text-muted">No items yet</p>
                </main>
            </div>
        )
    }

  return (
    <div className="flex h-screen flex-col bg-background-dark font-display text-white antialiased selection:bg-primary selection:text-white">
        <header className="sticky top-0 z-50 flex items-center justify-between border-b border-white/5 bg-background-dark/90 p-4 pb-2 backdrop-blur-md">
            <Button aria-label="Go Back" variant="ghost" size="icon" className="shrink-0 rounded-full" onClick={() => router.back()}>
                <ArrowLeft />
            </Button>
            <h2 className="flex-1 text-center text-lg font-bold leading-tight tracking-[-0.015em]">My Cart</h2>
            <Button aria-label="Menu" variant="ghost" size="icon" className="shrink-0 rounded-full">
                <MoreVertical />
            </Button>
        </header>

        <main className="flex-1 overflow-y-auto pb-32 w-full max-w-md mx-auto">
            <div className="flex flex-col gap-3 p-4">
                {cart.map(item => {
                     const itemImage = PlaceHolderImages.find(p => p.id === item.id);
                     return (
                        <div key={item.id} className="group relative flex gap-4 bg-[#2c1515] p-4 rounded-xl shadow-sm border border-white/5">
                            <div className="flex items-start gap-4 flex-1">
                                <div className="bg-center bg-no-repeat aspect-square bg-cover rounded-lg size-[72px] shrink-0 shadow-inner" style={{ backgroundImage: `url(${itemImage?.imageUrl || ''})` }}></div>
                                <div className="flex flex-1 flex-col justify-center min-w-0">
                                    <h3 className="text-base font-bold leading-normal truncate pr-2">{item.name}</h3>
                                    <p className="text-text-muted text-sm font-normal leading-normal truncate">Customizations here</p>
                                    <p className="text-primary text-base font-semibold leading-normal mt-1">₣ {item.price.toFixed(2)}</p>
                                </div>
                            </div>
                            <div className="flex flex-col justify-end items-end shrink-0 pl-2">
                                <div className="flex items-center gap-1 bg-[#3d1c1c] rounded-full p-1 border border-white/5">
                                    <button onClick={() => removeFromCart(item.id)} className="flex h-7 w-7 items-center justify-center rounded-full bg-[#522525] hover:bg-primary hover:text-white text-white transition-colors cursor-pointer shadow-sm">
                                        <Minus className="h-4 w-4" />
                                    </button>
                                    <input className="w-8 p-0 text-center bg-transparent focus:outline-0 border-none text-sm font-bold text-white" readOnly type="number" value={item.quantity} />
                                    <button onClick={() => addToCart(item)} className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white hover:bg-red-600 transition-colors cursor-pointer shadow-sm shadow-primary/30">
                                        <Plus className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                     )
                })}
            </div>

            <div className="px-4 py-3">
                <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold text-text-muted uppercase tracking-wider pl-1">Promo Code</label>
                    <div className="flex gap-2 h-12">
                        <div className="relative flex-1">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                <Tag className="text-text-muted h-5 w-5" />
                            </div>
                            <Input className="w-full h-full pl-11 pr-4 rounded-xl bg-[#2c1515] border border-white/10 text-white placeholder-text-muted focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all text-sm font-medium shadow-sm" placeholder="Enter code" type="text" />
                        </div>
                        <button className="px-6 rounded-xl bg-white text-slate-900 font-bold text-sm hover:opacity-90 active:scale-95 transition-all shadow-sm">
                            Apply
                        </button>
                    </div>
                </div>
            </div>

            <div className="h-px bg-white/10 mx-4 my-6"></div>
            
            <div className="px-6 flex flex-col gap-3">
                <h3 className="text-white font-bold text-lg mb-1">Order Summary</h3>
                <div className="flex justify-between items-center">
                    <span className="text-text-muted text-sm font-medium">Subtotal</span>
                    <span className="text-white font-semibold">₣ {cartTotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center">
                    <span className="text-text-muted text-sm font-medium">Estimated Tax</span>
                    <span className="text-white font-semibold">₣ {tax.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center">
                    <span className="text-text-muted text-sm font-medium">Delivery Fee</span>
                    <span className="text-white font-semibold">₣ {deliveryFee.toFixed(2)}</span>
                </div>
                <div className="border-t-2 border-dashed border-white/10 my-2"></div>
                <div className="flex justify-between items-end">
                    <span className="text-white text-base font-bold">Total Amount</span>
                    <span className="text-primary text-2xl font-bold">₣ {totalAmount.toFixed(2)}</span>
                </div>
            </div>
        </main>
        
         <footer className="fixed bottom-0 left-0 w-full bg-background-dark border-t border-white/10 p-4 pb-8 backdrop-blur-xl bg-opacity-95 shadow-[0_-4px_20px_-4px_rgba(0,0,0,0.5)] z-40">
            <div className="max-w-md mx-auto w-full">
                <Button 
                  onClick={() => router.push(`/checkout?cart=${encodeURIComponent(JSON.stringify(cart))}`)} 
                  className="group w-full bg-primary hover:bg-red-600 active:scale-[0.98] transition-all duration-200 text-white font-bold text-lg rounded-xl py-4 px-6 h-auto flex items-center justify-between shadow-lg shadow-primary/40"
                >
                    <span className="flex flex-col items-start">
                        <span className="text-xs font-medium text-white/80 uppercase tracking-wider">Pay Total</span>
                        <span>₣ {totalAmount.toFixed(2)}</span>
                    </span>
                    <div className="flex items-center gap-2">
                        <span>Checkout</span>
                        <ArrowRight className="group-hover:translate-x-1 transition-transform" />
                    </div>
                </Button>
            </div>
        </footer>
    </div>
  );
}

