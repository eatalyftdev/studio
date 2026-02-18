
'use client';

import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Star, Plus, ArrowLeft, Search, MapPin, ShoppingBag, Minus, Clock, Share, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEffect, useState, useMemo } from 'react';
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
  estimatedPrepTime?: number;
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

  // 2. Fetch Parcel Fare Config for Dynamic Delivery Fee
  const parcelConfigRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/parcels', 'config');
  }, [firestore]);

  const { data: parcelConfig } = useDoc<any>(parcelConfigRef);

  // 3. Fetch Menu from root collection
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

  const menuByCategory = useMemo(() => {
    if (!menuItems) return {};
    return menuItems.reduce((acc, item) => {
        if (item.id === '_init') return acc;
        const category = item.category || 'General';
        if (!acc[category]) acc[category] = [];
        acc[category].push(item);
        return acc;
    }, {} as Record<string, MenuItem[]>);
  }, [menuItems]);

  const categories = useMemo(() => Object.keys(menuByCategory).sort(), [menuByCategory]);
  
  useEffect(() => {
    if (!activeCategory && categories.length > 0) {
      setActiveCategory(categories[0]);
    }
  }, [categories, activeCategory]);

  const deliveryFee = useMemo(() => {
      if (!parcelConfig?.weightTiers?.length) return 500;
      // Default food delivery fee is set to the base fare of the first logistics weight tier
      return parcelConfig.weightTiers[0].baseFare;
  }, [parcelConfig]);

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

  const restaurantPhoto = restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl;

  return (
    <div className="bg-background text-foreground font-display min-h-screen flex flex-col antialiased selection:bg-primary selection:text-white max-w-7xl mx-auto w-full border-x border-border/50 shadow-2xl pb-32 animate-in fade-in duration-1000">
      
      {/* Premium Hero Section */}
      <div className="relative w-full h-[40vh] md:h-[50vh] shrink-0 group">
        <div className="absolute inset-0 bg-cover bg-center overflow-hidden">
          <Image 
              src={restaurantPhoto} 
              alt={restaurant.name} 
              fill 
              className="object-cover transition-transform duration-[length:3000ms] scale-110 group-hover:scale-100" 
              priority
              sizes="100vw"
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

        <div className="absolute bottom-0 left-0 w-full px-6 md:px-12 pb-12 z-10">
          <div className="max-w-4xl flex flex-col gap-3">
            <div className="flex items-center gap-3">
                <Badge className="bg-primary text-white border-none font-black text-[10px] px-3 py-1 uppercase tracking-widest border-none shadow-2xl shadow-primary/40">
                    Verified Eatz Hub
                </Badge>
                {restaurant.cuisine && restaurant.cuisine.length > 0 && (
                    <span className="text-white/80 text-[10px] font-black uppercase tracking-[0.2em] backdrop-blur-md px-2 py-1 rounded-lg bg-white/5 border border-white/10">
                        {restaurant.cuisine.join(' • ')}
                    </span>
                )}
            </div>
            <h1 className="text-4xl md:text-6xl font-black text-white tracking-tighter leading-none uppercase drop-shadow-2xl">{restaurant.name}</h1>
            <p className="text-white/70 text-sm font-bold uppercase tracking-widest opacity-80 flex items-center gap-2 mt-2">
                <MapPin size={14} className="text-primary" />
                {restaurant.address}
            </p>
          </div>
        </div>
      </div>
      
      {/* Information Overlay Bar */}
      <div className="px-6 md:px-12 py-6 -mt-8 relative z-20">
        <div className="bg-card/80 backdrop-blur-2xl border border-border/50 rounded-[2.5rem] p-6 md:p-8 shadow-2xl flex flex-wrap items-center justify-around gap-8 md:gap-4">
          <div className="flex flex-col items-center gap-2 min-w-[100px]">
            <div className="flex items-center gap-2 text-primary">
              <Star size={20} className="fill-current" />
              <span className="text-foreground font-black text-2xl tracking-tighter">{restaurant.rating?.toFixed(1) || '4.8'}</span>
            </div>
            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Trust Score</p>
          </div>
          
          <div className="hidden md:block w-px h-12 bg-border/20"></div>
          
          <div className="flex flex-col items-center gap-2 min-w-[100px]">
            <div className="flex items-center gap-2 text-foreground">
              <Clock size={20} className="text-primary animate-pulse" />
              <span className="text-foreground font-black text-2xl tracking-tighter">{restaurant.estimatedPrepTime || 25}m</span>
            </div>
            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">Prep Velocity</p>
          </div>
          
          <div className="hidden md:block w-px h-12 bg-border/20"></div>
          
          <div className="flex flex-col items-center gap-2 min-w-[100px]">
            <div className="flex items-center gap-2 text-foreground">
              <ShoppingBag size={20} className="text-emerald-500" />
              <span className="text-emerald-500 font-black text-2xl tracking-tighter">₣{deliveryFee.toLocaleString()}</span>
            </div>
            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">E-send Fare</p>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row gap-10 p-6 md:p-12">
        {/* Category Navigation */}
        <aside className="md:w-64 shrink-0 space-y-8">
            <div className="space-y-4 sticky top-28">
                <h3 className="text-[10px] font-black text-muted-foreground uppercase tracking-[0.4em] ml-1">Menu Registry</h3>
                <nav className="flex flex-col gap-2">
                    {categories.map(category => (
                        <button
                            key={category}
                            onClick={() => {
                                setActiveCategory(category);
                                document.getElementById(category)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }}
                            className={cn(
                                "flex items-center justify-between w-full p-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all text-left",
                                activeCategory === category 
                                    ? "bg-primary text-white shadow-xl shadow-primary/20" 
                                    : "bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
                            )}
                        >
                            {category}
                            <span className="text-[10px] opacity-60">{menuByCategory[category].length}</span>
                        </button>
                    ))}
                </nav>
                <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 flex items-start gap-4">
                    <Info className="size-5 text-primary shrink-0 mt-0.5" />
                    <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest">
                        Prices are synchronized with the national settlement pool. Delivery handled by verified Eatalyft agents.
                    </p>
                </div>
            </div>
        </aside>

        {/* Menu Content */}
        <div className="flex-1 space-y-16">
            {categories.map(category => (
                <div key={category} id={category} className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                    <div className="flex items-center gap-4">
                        <h3 className="text-2xl font-black text-foreground uppercase tracking-tighter leading-none">{category}</h3>
                        <div className="h-px flex-1 bg-border/50"></div>
                    </div>
                    
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                        {menuByCategory[category]?.map(item => {
                        const quantity = getCartItemQuantity(item.id);
                        const isInStock = item.inStock !== false;
                        return (
                            <Card key={item.id} className={cn("group relative flex gap-6 p-5 bg-card border-border/50 hover:border-primary/30 transition-all duration-700 rounded-[2.5rem] active:scale-[0.99] shadow-sm overflow-hidden", !isInStock && "opacity-60 grayscale-[0.5]")}>
                                <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                                    <div>
                                        <h4 className="text-lg font-black text-foreground uppercase tracking-tighter leading-tight mb-2 group-hover:text-primary transition-colors">{item.name}</h4>
                                        <p className="text-xs text-muted-foreground font-medium line-clamp-2 leading-relaxed opacity-80">{item.description}</p>
                                    </div>
                                    <div className="mt-6 flex items-center justify-between">
                                        <span className="text-2xl font-black text-primary tracking-tighter">₣ {item.price.toLocaleString()}</span>
                                        
                                        {!isInStock ? (
                                            <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest px-3 h-6">Node Depleted</Badge>
                                        ) : quantity === 0 ? (
                                            <Button 
                                                className="h-12 px-6 rounded-2xl bg-secondary/50 hover:bg-primary border border-border/50 text-foreground hover:text-white shadow-sm transition-all active:scale-90 font-black uppercase tracking-widest text-[10px]" 
                                                onClick={() => addToCart(item)}
                                            >
                                                Add to Mission
                                            </Button>
                                        ) : (
                                            <div className="flex items-center gap-2 bg-secondary/80 rounded-2xl p-1.5 border border-primary/20 shadow-xl animate-in zoom-in-95 duration-300">
                                                <button onClick={() => removeFromCart(item.id)} className="flex size-9 items-center justify-center rounded-xl bg-muted hover:bg-primary text-foreground hover:text-white transition-colors cursor-pointer shadow-sm">
                                                    <Minus size={16} />
                                                </button>
                                                <span className="w-8 text-center font-black text-base text-foreground">{quantity}</span>
                                                <button onClick={() => addToCart(item)} className="flex size-9 items-center justify-center rounded-xl bg-primary text-white hover:bg-red-600 transition-colors cursor-pointer shadow-sm shadow-primary/30">
                                                    <Plus size={16} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                
                                <div className="size-32 md:size-40 shrink-0 rounded-[2rem] bg-secondary/50 border border-border/50 overflow-hidden relative shadow-inner">
                                    <Image 
                                        src={item.imageUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl} 
                                        alt={item.name} 
                                        fill 
                                        className="object-cover transition-transform duration-[length:3000ms] group-hover:scale-110" 
                                        sizes="(max-width: 768px) 128px, 160px"
                                    />
                                    <div className="absolute inset-0 bg-black/5 mix-blend-multiply"></div>
                                </div>
                                <div className="absolute -right-4 -bottom-4 size-20 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            </Card>
                        )
                        })}
                    </div>
                </div>
            ))}
        </div>
      </div>
      
      {cartCount > 0 && (
        <div className="fixed bottom-10 left-6 right-6 md:left-auto md:right-12 md:w-[400px] z-50 animate-in slide-in-from-bottom-10 duration-700">
          <Button onClick={handleCheckout} className="w-full bg-primary hover:bg-red-600 text-white rounded-[2.5rem] h-20 px-8 flex items-center justify-between shadow-2xl shadow-primary/40 active:scale-[0.98] transition-all group overflow-hidden border border-white/10">
            <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
            
            <div className="flex items-center gap-5 relative z-10">
              <div className="bg-white/20 backdrop-blur-md size-11 rounded-2xl flex items-center justify-center text-lg font-black border border-white/20">{cartCount}</div>
              <div className="flex flex-col items-start leading-none">
                <span className="text-[10px] font-black text-white/60 uppercase tracking-widest mb-1">Mission Settlement</span>
                <span className="text-2xl font-black tracking-tighter">₣{cartTotal.toLocaleString()}</span>
              </div>
            </div>
            
            <div className="flex items-center gap-3 font-black text-xs uppercase tracking-[0.2em] relative z-10">
              Checkout
              <div className="p-2 rounded-xl bg-white/10 group-hover:translate-x-1 transition-transform border border-white/10">
                <ArrowLeft size={18} className="rotate-180" />
              </div>
            </div>
          </Button>
        </div>
      )}
    </div>
  );
}
