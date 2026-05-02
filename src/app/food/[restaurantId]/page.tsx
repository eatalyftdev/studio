'use client';

/**
 * @fileOverview Refined Restaurant Manifest Terminal.
 * Synchronized menu deployment with dynamic header content.
 * Featuring the "Horizon" design language and real-time cart intelligence.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter, usePathname } from 'next/navigation';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where } from 'firebase/firestore';
import Image from 'next/image';
import { 
    Star, 
    Plus, 
    ArrowLeft, 
    Search, 
    MapPin, 
    ShoppingBag, 
    Minus, 
    Clock, 
    Share,
    ChevronRight,
    Info,
    ShieldCheck,
    Flame,
    Zap,
    Bike,
    UtensilsCrossed
} from 'lucide-react';
import LoadingSpinner from '@/components/loading-spinner';
import { useCart } from '@/context/cart-context';
import { cn } from '@/lib/utils';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';


type MenuItem = {
    id: string;
    name: string;
    description: string;
    price: number;
    category: string;
    imageUrl?: string;
    inStock?: boolean;
    vendorId: string;
};

type Restaurant = {
    id: string;
    name: string;
    address: string;
    rating: number;
    cuisine: string[];
    slogan?: string;
    photoUrl?: string;
    estimatedPrepTime?: number;
};

export default function RestaurantMenuPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
    const params = useParams();
    const restaurantId = params.restaurantId as string;
    const firestore = useFirestore();
    const { addToCart, removeFromCart, getCartItemQuantity, cartCount, cartTotal } = useCart();
    
    const [activeCategory, setActiveCategory] = useState<string | null>(null);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const theme = localStorage.getItem('theme') || 'light';
        setIsDark(theme === 'dark');
        
        if (!isUserLoading && !user) router.replace('/login?next=' + encodeURIComponent(pathname));
    }, [isUserLoading, user, router]);

    const vendorRef = useMemoFirebase(() => {
        if (!firestore || !restaurantId) return null;
        return doc(firestore, 'vendors', restaurantId);
    }, [firestore, restaurantId]);

    const { data: restaurant, isLoading: isRestaurantLoading } = useDoc<Restaurant>(vendorRef);

    const parcelConfigRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/parcels', 'config');
    }, [firestore]);

    const { data: parcelConfig } = useDoc<any>(parcelConfigRef);

    const menuQuery = useMemoFirebase(() => {
        if (!firestore || !restaurantId) return null;
        return query(collection(firestore, 'menu'), where('vendorId', '==', restaurantId));
    }, [firestore, restaurantId]);

    const { data: menuItems, isLoading: isMenuLoading } = useCollection<MenuItem>(menuQuery);

    const menuByCategory = useMemo(() => {
        if (!menuItems) return {};
        return menuItems.reduce((acc, item) => {
            if (item.id === '_init') return acc;
            const category = item.category || 'General Hub';
            if (!acc[category]) acc[category] = [];
            acc[category].push(item);
            return acc;
        }, {} as Record<string, MenuItem[]>);
    }, [menuItems]);

    const categories = useMemo(() => Object.keys(menuByCategory).sort(), [menuByCategory]);

    useEffect(() => {
        if (!activeCategory && categories.length > 0) setActiveCategory(categories[0]);
    }, [categories, activeCategory]);

    const deliveryFee = useMemo(() => parcelConfig?.weightTiers?.[0]?.baseFare || 500, [parcelConfig]);

    if (isUserLoading || isRestaurantLoading || isMenuLoading || !user) return <LoadingSpinner />;

    if (!restaurant) {
        return (
            <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
                <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                    <UtensilsCrossed size={40} />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-black uppercase tracking-tighter">Kitchen Node Offline</h2>
                    <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest max-w-xs mx-auto leading-relaxed opacity-60">
                        This culinary terminal is no longer synchronized with the fleet. Re-routing required.
                    </p>
                </div>
                <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px]" onClick={() => router.back()}>
                    Return to Discovery
                </Button>
            </div>
        );
    }

    const photo = restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl;

    return (
        <div className="min-h-screen bg-background text-foreground font-body transition-colors duration-700 antialiased flex flex-col items-center relative">
            
            {/* Dynamic Horizon Top Bar */}
            <header className="fixed top-0 w-full z-50 bg-background/80 backdrop-blur-2xl border-b border-white/5 flex items-center justify-between px-6 h-20 max-w-5xl mx-auto rounded-b-[2rem] shadow-2xl">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-surface border border-white/5 active:scale-90 transition-all font-black" onClick={() => router.back()}>
                        <ArrowLeft size={18} />
                    </Button>
                    <div className="flex flex-col">
                        <span className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mb-1">Kitchen Manifest</span>
                        <h1 className="text-sm font-black uppercase tracking-widest text-black dark:text-white truncate max-w-[180px]">
                            {restaurant.name}
                        </h1>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-surface border border-white/5 active:scale-90 transition-all">
                        <Search size={18} />
                    </Button>
                    <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-surface border border-white/5 active:scale-90 transition-all">
                        <Share size={18} />
                    </Button>
                </div>
            </header>

            <main className="w-full max-w-5xl flex flex-col relative z-10 pt-20">
                
                {/* Hero Tactical HUD */}
                <section className="relative h-[480px] w-full mt-4 group">
                    <div className="absolute inset-0 mx-4 rounded-[4rem] overflow-hidden shadow-2xl shadow-black/20">
                        <Image src={photo} alt={restaurant.name} fill className="object-cover transition-transform duration-1000 group-hover:scale-105" priority />
                        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent"></div>
                        <div className="absolute inset-x-8 bottom-12 space-y-4">
                            <div className="flex flex-wrap gap-2">
                                {restaurant.cuisine?.map(c => (
                                    <Badge key={c} className="bg-primary text-white border-none text-[8px] font-black uppercase tracking-[0.2em] h-5 px-2">
                                        {c}
                                    </Badge>
                                ))}
                                {restaurant.cuisine?.length === 0 && (
                                    <Badge className="bg-primary text-white border-none text-[8px] font-black uppercase tracking-[0.2em] h-5 px-2">
                                        Verified Partner
                                    </Badge>
                                )}
                            </div>
                            <h2 className="text-4xl md:text-5xl font-black uppercase tracking-tighter text-black dark:text-white leading-[0.9]">
                                {restaurant.name}
                            </h2>
                            <div className="flex items-center gap-2 text-muted-foreground opacity-60">
                                <MapPin size={12} className="text-primary" />
                                <span className="text-[10px] font-bold uppercase tracking-widest truncate">{restaurant.address}</span>
                            </div>

                            <div className="grid grid-cols-3 gap-4 pt-4 relative">
                                <div className="absolute inset-0 bg-background/40 backdrop-blur-xl rounded-3xl -mx-4 -my-2 border border-white/5"></div>
                                <div className="relative flex flex-col p-2">
                                    <span className="text-[8px] font-black uppercase tracking-widest text-primary mb-1">Fleet Rating</span>
                                    <div className="flex items-center gap-1.5 text-black dark:text-white">
                                        <Star size={14} className="text-amber-500 fill-current" />
                                        <span className="font-black text-lg leading-none">{restaurant.rating?.toFixed(1) || '5.0'}</span>
                                    </div>
                                </div>
                                <div className="relative flex flex-col p-2">
                                    <span className="text-[8px] font-black uppercase tracking-widest text-primary mb-1">Verified Fee</span>
                                    <div className="flex items-center gap-1.5 text-black dark:text-white">
                                        <Bike size={14} className="text-primary" />
                                        <span className="font-black text-lg leading-none">₣ {deliveryFee.toLocaleString()}</span>
                                    </div>
                                </div>
                                <div className="relative flex flex-col p-2">
                                    <span className="text-[8px] font-black uppercase tracking-widest text-primary mb-1">Manifest ETA</span>
                                    <div className="flex items-center gap-1.5 text-black dark:text-white">
                                        <Clock size={14} className="text-primary" />
                                        <span className="font-black text-lg leading-none">
                                            {restaurant.estimatedPrepTime || 20}–{(restaurant.estimatedPrepTime || 20) + 10} MIN
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Sub-Manifest Filter (Categories) */}
                {categories.length > 0 && (
                    <nav className="sticky top-20 z-40 bg-background/80 backdrop-blur-2xl border-b border-white/5 px-6 py-4 overflow-x-auto no-scrollbar flex items-center gap-8 -mt-2">
                        {categories.map(cat => (
                            <button
                                key={cat}
                                onClick={() => {
                                    setActiveCategory(cat);
                                    document.getElementById(`category-${cat}`)?.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
                                }}
                                className={cn(
                                    "text-[10px] font-black uppercase tracking-[0.2em] whitespace-nowrap transition-all active:scale-95",
                                    activeCategory === cat ? "text-primary scale-110 drop-shadow-[0_0_8px_rgba(242,13,13,0.3)]" : "text-muted-foreground hover:text-foreground opacity-40 hover:opacity-100"
                                )}
                            >
                                {cat}
                            </button>
                        ))}
                    </nav>
                )}

                {/* Menu Deployment Fleet */}
                <div className="px-6 py-12 flex flex-col gap-16">
                    {categories.length === 0 && !isMenuLoading && (
                        <div className="py-24 text-center border-2 border-dashed border-white/5 rounded-[3rem]">
                            <p className="text-muted-foreground text-xs font-black uppercase tracking-[0.3em] opacity-40">Menu Synchronizing in Progress...</p>
                        </div>
                    )}

                    {categories.map(category => (
                        <section key={category} id={`category-${category}`} className="flex flex-col gap-6">
                            <div className="flex items-center gap-4">
                                <h3 className="text-lg font-black uppercase tracking-tighter text-black dark:text-white whitespace-nowrap">
                                    {category}
                                </h3>
                                <div className="h-0.5 flex-1 bg-primary/10 rounded-full"></div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {menuByCategory[category]?.map(item => {
                                    const qty = getCartItemQuantity(item.id);
                                    const isInStock = item.inStock !== false;

                                    return (
                                        <div key={item.id} className={cn(
                                            "group flex bg-surface border border-white/5 rounded-[2.5rem] p-3 gap-5 transition-all duration-500 hover:border-primary/20",
                                            !isInStock && "opacity-40 grayscale"
                                        )}>
                                            <div className="size-28 rounded-3xl overflow-hidden shrink-0 border border-white/5">
                                                <Image 
                                                    src={item.imageUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl} 
                                                    alt={item.name} 
                                                    width={112} 
                                                    height={112} 
                                                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" 
                                                    sizes="112px"
                                                />
                                            </div>

                                            <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                                                <div className="space-y-1">
                                                    <h4 className="text-sm font-black uppercase tracking-tight text-black dark:text-white line-clamp-1">{item.name}</h4>
                                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest opacity-60 line-clamp-2 leading-relaxed">
                                                        {item.description}
                                                    </p>
                                                </div>
                                                <div className="flex items-center justify-between mt-2">
                                                    <span className="text-base font-black text-primary tracking-tighter">₣ {item.price.toLocaleString()}</span>

                                                    {!isInStock ? (
                                                        <Badge variant="secondary" className="text-[8px] font-black uppercase opacity-40">Grid Void</Badge>
                                                    ) : qty === 0 ? (
                                                        <Button 
                                                            onClick={() => addToCart(item)}
                                                            className="size-10 rounded-2xl bg-primary text-white shadow-lg shadow-primary/20 active:scale-90 transition-all"
                                                        >
                                                            <Plus size={18} />
                                                        </Button>
                                                    ) : (
                                                        <div className="flex items-center gap-1.5 bg-background/80 backdrop-blur-md rounded-2xl p-1 border border-white/5 shadow-inner">
                                                            <Button
                                                                variant="ghost" 
                                                                size="icon"
                                                                onClick={() => removeFromCart(item.id)}
                                                                className="size-8 rounded-xl bg-surface hover:bg-primary/10 transition-all active:scale-95"
                                                            >
                                                                <Minus size={14} />
                                                            </Button>
                                                            <span className="w-6 text-center text-xs font-black text-black dark:text-white">{qty}</span>
                                                            <Button
                                                                size="icon"
                                                                onClick={() => addToCart(item)}
                                                                className="size-8 rounded-xl bg-primary text-white shadow-md active:scale-95 transition-all"
                                                            >
                                                                <Plus size={14} />
                                                            </Button>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>
            </main>

            {/* Tactical Checkout Hub */}
            {cartCount > 0 && (
                <div className="fixed bottom-28 inset-x-6 max-w-sm mx-auto z-50 animate-in slide-in-from-bottom-12 duration-700">
                    <Button
                        onClick={() => router.push(`/checkout?vendorId=${restaurantId}&type=Food&deliveryFee=${deliveryFee}`)}
                        className="w-full bg-primary hover:bg-red-600 text-white rounded-[2rem] h-16 px-6 flex items-center justify-between shadow-[0_20px_60px_rgba(242,13,13,0.4)] active:scale-[0.98] transition-all group overflow-hidden border border-white/10"
                    >
                        <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>
                        <div className="flex items-center gap-4 relative z-10">
                            <div className="bg-white/20 size-10 rounded-xl flex items-center justify-center text-xs font-black border border-white/30 backdrop-blur-md">
                                {cartCount}
                            </div>
                            <div className="flex flex-col items-start leading-none">
                                <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Manifest Total</span>
                                <span className="text-xl font-black tracking-tighter">₣ {cartTotal.toLocaleString()}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 font-black text-[10px] uppercase tracking-[0.2em] relative z-10 transition-all group-hover:gap-4">
                            Checkout
                            <ChevronRight size={18} />
                        </div>
                    </Button>
                </div>
            )}

            <div className="fixed bottom-0 inset-x-0 h-40 bg-gradient-to-t from-background via-background/60 to-transparent pointer-events-none z-0"></div>
        </div>
    );
}
