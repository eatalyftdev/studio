
'use client';

import { ArrowLeft, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "./ui/button";
import { useCart } from "@/context/cart-context";

interface MenuHeaderProps {
    restaurantName: string;
}

export function MenuHeader({ restaurantName }: MenuHeaderProps) {
    const router = useRouter();
    const { cartCount, cart, handleCheckout } = useCart(); // Assuming handleCheckout exists in cart context

    const goToCheckout = () => {
        const cartData = JSON.stringify(cart);
        // This is a simplified checkout navigation. You might need to pass more info like vendorId.
        router.push(`/checkout?cart=${encodeURIComponent(cartData)}`);
    }

    return (
        <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
            <div className="container mx-auto flex h-16 items-center justify-between">
            <Button variant="ghost" size="icon" onClick={() => router.back()}>
                <ArrowLeft />
                <span className="sr-only">Back</span>
            </Button>
            <h1 className="text-lg font-bold truncate">{restaurantName}</h1>
            <Button variant="ghost" size="icon" className="relative" onClick={goToCheckout}>
                <ShoppingBag />
                {cartCount > 0 && (
                     <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                        {cartCount}
                     </span>
                )}
                <span className="sr-only">View Cart</span>
            </Button>
            </div>
        </header>
    );
}

// Add handleCheckout to useCart if it doesn't exist
// In your cart-context.tsx
/*
import { useRouter } from 'next/navigation';
...
export const CartProvider = ({ children }) => {
    const router = useRouter();
    ...
    const handleCheckout = () => {
        const cartData = JSON.stringify(cart);
        router.push(`/checkout?cart=${encodeURIComponent(cartData)}`);
    };

    return (
        <CartContext.Provider value={{ ..., handleCheckout }}>
            {children}
        </CartContext.Provider>
    )
}
*/
