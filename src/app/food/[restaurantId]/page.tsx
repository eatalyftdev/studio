
'use client';

import { useUser, useDoc, useCollection } from '@/firebase';
import { useFirestore } from '@/firebase/provider';
import { useMemoFirebase } from '@/firebase/provider';
import { doc, collection, query, where } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Star, Plus, ArrowLeft, Search, MapPin, ShoppingBag, Minus, Clock, Share } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useCart } from '@/context/cart-context';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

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
};

export default function RestaurantMenuPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const params = useParams();
  const restaurantId = params.restaurantId as string;
  const firestore = useFirestore();

  const { addToCart, removeFromCart, getCartItemQuantity, cartCount, cartTotal } = useCart();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  // 1. Fetch Vendor Profile
  const vendorRef = useMemoFirebase(() => {
    if (!firestore || !restaurantId) return null;
    return doc(firestore, 'vendors', restaurantId);
  }, [firestore, restaurantId]);

  const { data: restaurant, isLoading: isRestaurantLoading } = useDoc<Restaurant>(vendorRef);

  // 2. Fetch Menu from root collection
  const menuQuery = useMemoFirebase(() => {
    if (!firestore || !restaurantId) return null;
    return query(collection(firestore, 'menu'), where('vendorId', '==', restaurantId));
  }, [firestore, restaurantId]);

  const { data: menuItems, isLoading: isMenuLoading } = useCollection<MenuItem>(menuQuery);

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  const menuByCategory = menuItems?.reduce((acc, item) => {
    if (item.id === '_init') return acc;
    const category = item.category || 'General';
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(item);
    return acc;
  }, {} as Record<string, MenuItem[]>) ?? {};

  const categories = Object.keys(menuByCategory).sort();
  
  useEffect(() => {
    if (!activeCategory && categories.length > 0) {
      setActiveCategory(categories[0]);
    }
  }, [categories, activeCategory]);

  const handleCheckout = () => {
    router.push(`/checkout?vendorId=${restaurantId}&type=Food`);
  };

  if (isUserLoading || isRestaurantLoading || isMenuLoading || !user) {
    return <LoadingSpinner />;
  }

  if (!restaurant) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-8 bg-background uppercase font-black text-muted-foreground text-center">
        <p>Kitchen Protocol Not Found</p>
        <Button onClick={() => router.back()} className="mt-6 rounded-xl">Initialize Recall</Button>
      </div>
    );
  }

  return (
    <div className="bg-background text-foreground font-display min-h-screen flex flex-col antialiased selection:bg-primary selection:text-white max-w-md mx-auto w-full border-x border-border/50 shadow-2xl pb-32 animate-in fade-in duration-700">
      {/* Hero Section */}
      <div className="relative w-full h-[320px] shrink-0 group">
        <div className="absolute inset-0 bg-cover bg-center overflow-hidden">
          <Image 
              src={restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl} 
              alt={restaurant.name} 
              fill 
              className="object-cover transition-transform duration-[length:3000ms] scale-110 group-hover:scale-100" 
              priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent"></div>
          <div className="absolute inset-0 bg-black/20 mix-blend-overlay"></div>
        </div>

        <div className="absolute top-0 left-0 right-0 p-6 pt-12 flex items-center justify-between z-20">
          <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-background/40 backdrop-blur-xl border border-white/10 text-foreground hover:bg-primary hover:text-white transition-all active:scale-95" onClick={() => router.back()}>
            <ArrowLeft size={20} />
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-background/40 backdrop-blur-xl border border-white/10 text-foreground hover:bg-primary hover:text-white transition-all active:scale-95">
              <Share size={18} />
            </Button>
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-background/40 backdrop-blur-xl border border-white/10 text-foreground hover:bg-primary hover:text-white transition-all active:scale-95">
              <Search size={18} />
            </Button>
          </div>
        </div>

        <div className="absolute bottom-0 left-0 w-full px-6 pb-8 z-10">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
                <Badge className="bg-primary text-white font-black text-[9px] px-2 py-0.5 uppercase tracking-widest border-none shadow-lg">
                    Culinary Partner
                </Badge>
                {restaurant.cuisine && restaurant.cuisine.length > 0 && (
                    <span className="text-foreground/60 text-[9px] font-black uppercase tracking-widest">• {restaurant.cuisine[0]}</span>
                )}
            </div>
            <h1 className="text-4xl font-black text-white tracking-tighter leading-none uppercase drop-shadow-sm">{restaurant.name}</h1>
            <p className="text-white/70 text-xs font-bold uppercase tracking-widest opacity-80 flex items-center gap-2">
                <MapPin size={12} className="text-primary" />
                {restaurant.address || 'Douala Hub'}
            </p>
          </div>
        </div>
      </div>
      
      <div className="px-6 py-6 -mt-4 relative z-20">
        <div className="bg-card/80 backdrop-blur-2xl border border-border/50 rounded-[2rem] p-5 shadow-2xl flex items-center justify-around">
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5 text-primary">
              <Star size={16} className="fill-current" />
              <span className="text-foreground font-black text-xl tracking-tighter">{restaurant.rating?.toFixed(1) || '4.8'}</span>
            </div>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Global Rating</p>
          </div>
          <div className="w-px h-10 bg-border/20"></div>
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5 text-foreground">
              <Clock size={16} className="text-primary" />
              <span className="text-foreground font-black text-xl tracking-tighter">25m</span>
            </div>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Est. Prep</p>
          </div>
          <div className="w-px h-10 bg-border/20"></div>
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5 text-foreground">
              <ShoppingBag size={16} className="text-emerald-500" />
              <span className="text-emerald-500 font-black text-xl tracking-tighter">FREE</span>
            </div>
            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">Delivery</p>
          </div>
        </div>
      </div>

      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border/50 py-4 pl-6">
        <div className="flex gap-3 overflow-x-auto no-scrollbar pr-6">
          {categories.map(category => (
            <Button
              key={category}
              variant={activeCategory === category ? 'default' : 'secondary'}
              onClick={() => setActiveCategory(category)}
              className={cn(
                "h-10 shrink-0 rounded-xl px-6 text-[10px] font-black uppercase tracking-widest transition-all active:scale-95",
                activeCategory === category ? "shadow-lg shadow-primary/20" : "bg-secondary/50 border border-border/50 text-muted-foreground hover:bg-secondary"
              )}
            >
              {category}
            </Button>
          ))}
        </div>
      </div>
      
      <div className="flex flex-col gap-12 p-6">
        {categories.map(category => (
            <div key={category} id={category} className="flex flex-col space-y-6">
                <div className="flex items-center gap-3">
                    <h3 className="text-xl font-black text-foreground uppercase tracking-tighter">{category}</h3>
                    <div className="h-px flex-1 bg-border/50"></div>
                </div>
                
                <div className="grid grid-cols-1 gap-4">
                    {menuByCategory[category]?.map(item => {
                    const quantity = getCartItemQuantity(item.id);
                    const isInStock = item.inStock !== false;
                    return (
                        <Card key={item.id} className={cn("group relative flex gap-5 p-4 bg-card border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2rem] active:scale-[0.99] shadow-sm overflow-hidden", !isInStock && "opacity-60 grayscale-[0.5]")}>
                            <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                                <div>
                                    <h4 className="text-base font-black text-foreground uppercase tracking-tighter leading-tight mb-1 group-hover:text-primary transition-colors">{item.name}</h4>
                                    <p className="text-xs text-muted-foreground font-medium line-clamp-2 leading-relaxed opacity-80">{item.description}</p>
                                </div>
                                <div className="mt-4 flex items-center justify-between">
                                    <span className="text-lg font-black text-primary tracking-tighter">₣ {item.price.toLocaleString()}</span>
                                    
                                    {!isInStock ? (
                                        <Badge variant="secondary" className="text-[8px] font-black uppercase tracking-widest">Out of Stock</Badge>
                                    ) : quantity === 0 ? (
                                        <Button 
                                            size="icon" 
                                            className="size-10 rounded-2xl bg-secondary/50 hover:bg-primary border border-border/50 text-foreground hover:text-white shadow-sm transition-all active:scale-90" 
                                            onClick={() => addToCart(item)}
                                        >
                                            <Plus size={18} />
                                        </Button>
                                    ) : (
                                        <div className="flex items-center gap-1.5 bg-secondary/80 rounded-2xl p-1 border border-primary/20 shadow-lg animate-in zoom-in-95 duration-300">
                                            <button onClick={() => removeFromCart(item.id)} className="flex size-8 items-center justify-center rounded-xl bg-muted hover:bg-primary text-foreground hover:text-white transition-colors cursor-pointer shadow-sm">
                                                <Minus size={14} />
                                            </button>
                                            <span className="w-6 text-center font-black text-sm text-foreground">{quantity}</span>
                                            <button onClick={() => addToCart(item)} className="flex size-8 items-center justify-center rounded-xl bg-primary text-white hover:bg-red-600 transition-colors cursor-pointer shadow-sm shadow-primary/30">
                                                <Plus size={14} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            
                            <div className="size-28 shrink-0 rounded-2xl bg-secondary/50 border border-border/50 overflow-hidden relative shadow-inner">
                                <Image src={item.imageUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl} alt={item.name} fill className="object-cover transition-transform duration-[length:3000ms] group-hover:scale-110" />
                                <div className="absolute inset-0 bg-black/10 mix-blend-multiply"></div>
                            </div>
                        </Card>
                    )
                    })}
                </div>
            </div>
        ))}
      </div>
      
      {cartCount > 0 && (
        <div className="fixed bottom-10 left-6 right-6 z-50 animate-in slide-in-from-bottom-10 duration-700">
          <Button onClick={handleCheckout} className="w-full max-w-lg mx-auto bg-primary hover:bg-red-600 text-white rounded-[2rem] h-16 px-6 flex items-center justify-between shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group overflow-hidden">
            <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
            
            <div className="flex items-center gap-4 relative z-10">
              <div className="bg-white/20 backdrop-blur-md size-9 rounded-xl flex items-center justify-center text-sm font-black border border-white/20">{cartCount}</div>
              <div className="flex flex-col items-start leading-none">
                <span className="text-[9px] font-black text-white/60 uppercase tracking-widest mb-1">Total Settlement</span>
                <span className="text-xl font-black tracking-tighter">₣{cartTotal.toLocaleString()}</span>
              </div>
            </div>
            
            <div className="flex items-center gap-2 font-black text-[11px] uppercase tracking-[0.2em] relative z-10">
              Checkout
              <div className="p-1.5 rounded-lg bg-white/10 group-hover:translate-x-1 transition-transform">
                <ArrowLeft size={14} className="rotate-180" />
              </div>
            </div>
          </Button>
        </div>
      )}
    </div>
  );
}
