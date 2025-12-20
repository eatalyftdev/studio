
'use client';

import { useUser, useDoc } from '@/firebase';
import { useFirestore } from '@/firebase/provider';
import { useMemoFirebase } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Star, Plus, ArrowLeft, Search, MoreVertical, MapPin, Ship, ShoppingBag, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useCart } from '@/context/cart-context';
import { cn } from '@/lib/utils';

// Define types based on backend.json
type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string;
};

type Restaurant = {
  id: string;
  name: string;
  location: string;
  rating: number;
  menuItems: MenuItem[];
  cuisine: string[];
};

export default function RestaurantMenuPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const params = useParams();
  const restaurantId = params.restaurantId as string;
  const firestore = useFirestore();

  const { cart, addToCart, removeFromCart, getCartItemQuantity, cartCount, cartTotal } = useCart();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const restaurantRef = useMemoFirebase(() => {
    if (!firestore || !restaurantId) return null;
    return doc(firestore, 'restaurants', restaurantId);
  }, [firestore, restaurantId]);

  const { data: restaurant, isLoading: isRestaurantLoading } = useDoc<Restaurant>(restaurantRef);
  const restaurantImage = PlaceHolderImages.find((img) => img.id === 'restaurant-4'); // Placeholder

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login');
    }
  }, [isUserLoading, user, router]);

  const menuByCategory = restaurant?.menuItems?.reduce((acc, item) => {
    const { category } = item;
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(item);
    return acc;
  }, {} as Record<string, MenuItem[]>) ?? {};

  const categories = Object.keys(menuByCategory);
  
  useEffect(() => {
    if (!activeCategory && categories.length > 0) {
      setActiveCategory(categories[0]);
    }
  }, [categories, activeCategory]);

  const handleCheckout = () => {
    const cartData = JSON.stringify(cart);
    router.push(`/checkout?cart=${encodeURIComponent(cartData)}&vendorId=${restaurantId}`);
  };

  if (isUserLoading || isRestaurantLoading || !user) {
    return <LoadingSpinner />;
  }

  if (!restaurant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center">
        <p>Restaurant not found.</p>
        <Button onClick={() => router.back()} className="mt-4">Go Back</Button>
      </div>
    );
  }

  return (
    <div className="bg-background-dark text-white font-display min-h-screen flex flex-col antialiased selection:bg-primary selection:text-white pb-24">
      {/* Hero Section with Header */}
      <div className="relative w-full h-[280px]">
        {/* Background Image */}
        <div className="absolute inset-0 bg-cover bg-center">
          {restaurantImage &&
            <Image src={restaurantImage.imageUrl} alt={restaurant.name} fill className="object-cover" />
          }
          <div className="absolute inset-0 bg-gradient-to-t from-background-dark via-background-dark/60 to-transparent"></div>
        </div>
        {/* Top Navigation (Absolute) */}
        <div className="absolute top-0 left-0 right-0 p-4 pt-12 flex items-center justify-between z-10">
          <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur-md border border-white/10 text-white hover:bg-black/50 transition-colors" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div className="flex gap-3">
            <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur-md border border-white/10 text-white hover:bg-black/50 transition-colors">
              <Search />
            </Button>
            <Button variant="ghost" size="icon" className="rounded-full bg-black/30 backdrop-blur-md border border-white/10 text-white hover:bg-black/50 transition-colors">
              <MoreVertical />
            </Button>
          </div>
        </div>
        {/* Restaurant Title Overlay */}
        <div className="absolute bottom-0 left-0 w-full px-4 pb-6 z-10">
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-3xl font-extrabold text-white tracking-tight leading-none mb-1 shadow-black drop-shadow-lg">{restaurant.name}</h1>
              <p className="text-gray-300 text-sm font-medium flex items-center gap-1">
                {restaurant.cuisine?.join(' • ') || 'Delicious Food'}
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-lg px-3 py-1.5 flex flex-col items-center">
              <span className="text-xs text-gray-300 uppercase font-bold tracking-wider">Wait</span>
              <span className="text-white font-bold">25 min</span>
            </div>
          </div>
        </div>
      </div>
      
      {/* Stats Bar */}
      <div className="px-4 py-4">
        <div className="flex gap-3">
          <div className="flex-1 bg-surface-dark border border-white/5 rounded-xl p-3 flex flex-col items-center justify-center gap-1">
            <div className="flex items-center gap-1 text-primary">
              <Star className="text-[20px] fill-1" />
              <span className="text-white font-bold text-lg">{restaurant.rating.toFixed(1)}</span>
            </div>
            <p className="text-gray-400 text-xs">1.2k Ratings</p>
          </div>
          <div className="flex-1 bg-surface-dark border border-white/5 rounded-xl p-3 flex flex-col items-center justify-center gap-1">
            <div className="flex items-center gap-1 text-white">
              <MapPin className="text-[20px] text-gray-400" />
              <span className="text-white font-bold text-lg">0.8km</span>
            </div>
            <p className="text-gray-400 text-xs">Distance</p>
          </div>
          <div className="flex-1 bg-surface-dark border border-white/5 rounded-xl p-3 flex flex-col items-center justify-center gap-1">
            <div className="flex items-center gap-1 text-white">
              <Ship className="text-[20px] text-gray-400" />
              <span className="text-white font-bold text-lg">Free</span>
            </div>
            <p className="text-gray-400 text-xs">Delivery</p>
          </div>
        </div>
      </div>

      {/* Sticky Category Filter */}
      <div className="sticky top-0 z-30 bg-background-dark/95 backdrop-blur-sm border-b border-white/5 py-3 pl-4">
        <div className="flex gap-3 overflow-x-auto no-scrollbar pr-4">
          {categories.map(category => (
            <Button
              key={category}
              variant={activeCategory === category ? 'default' : 'secondary'}
              onClick={() => setActiveCategory(category)}
              className="h-9 shrink-0 rounded-full px-4 text-sm font-semibold shadow-lg shadow-primary/20 active:scale-95 capitalize"
            >
              {category}
            </Button>
          ))}
        </div>
      </div>
      
      {/* Menu Content */}
      <div className="flex flex-col gap-8 pb-8 pt-4">
        {categories.map(category => (
            <div key={category} className="flex flex-col">
                <div className="px-4 py-2 flex items-center justify-between">
                    <h3 className="text-xl font-bold text-white tracking-tight capitalize">{category}</h3>
                </div>
                {menuByCategory[category]?.map(item => {
                  const itemImage = PlaceHolderImages.find(img => img.id === item.id);
                  const quantity = getCartItemQuantity(item.id);
                  return (
                    <div key={item.id} className="px-4 mb-4">
                        <div className="flex gap-4 p-3 bg-surface-dark rounded-xl border border-white/5 shadow-sm active:bg-white/5 transition-colors cursor-pointer group">
                        <div className="flex-1 flex flex-col justify-between">
                            <div>
                                <h4 className="text-base font-bold text-white leading-tight mb-1 group-hover:text-primary transition-colors">{item.name}</h4>
                                <p className="text-sm text-gray-400 line-clamp-2 leading-relaxed">{item.description}</p>
                            </div>
                            <div className="mt-3 flex items-center justify-between">
                                <span className="text-base font-bold text-white">₣ {item.price.toFixed(2)}</span>
                                {quantity === 0 ? (
                                    <Button size="icon" variant="outline" className="w-8 h-8 rounded-full bg-white/10 text-primary hover:bg-primary hover:text-white transition-all" onClick={() => addToCart(item)}>
                                        <Plus className="text-[20px]" />
                                    </Button>
                                ) : (
                                    <div className="flex items-center gap-1 bg-[#3d1c1c] rounded-full p-0.5 border border-white/5">
                                        <button onClick={() => removeFromCart(item.id)} className="flex h-7 w-7 items-center justify-center rounded-full bg-[#522525] hover:bg-primary hover:text-white text-white transition-colors cursor-pointer shadow-sm">
                                            <Minus className="h-4 w-4" />
                                        </button>
                                        <input className="w-8 p-0 text-center bg-transparent focus:outline-0 border-none text-sm font-bold text-white" readOnly type="number" value={quantity} />
                                        <button onClick={() => addToCart(item)} className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-white hover:bg-red-600 transition-colors cursor-pointer shadow-sm shadow-primary/30">
                                            <Plus className="h-4 w-4" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                        {itemImage && (
                          <div className="w-28 h-28 shrink-0 rounded-lg bg-gray-800 bg-cover bg-center overflow-hidden relative" style={{backgroundImage: `url('${itemImage.imageUrl}')`}}>
                              <div className="absolute inset-0 bg-black/10"></div>
                          </div>
                        )}
                        </div>
                    </div>
                  )
                })}
            </div>
        ))}
      </div>
      
      {/* Sticky Bottom Cart */}
      {cartCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-background-dark via-background-dark to-transparent z-40">
          <Button onClick={handleCheckout} className="w-full max-w-lg mx-auto bg-primary hover:bg-red-600 text-white rounded-xl h-14 px-5 flex items-center justify-between shadow-lg shadow-red-900/40 transform transition active:scale-[0.98]">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold">{cartCount}</div>
              <div className="flex flex-col items-start">
                <span className="text-xs text-red-100 font-medium">Total</span>
                <span className="text-base font-bold">₣{cartTotal.toFixed(2)}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 font-bold text-sm tracking-wide">
              View Cart
              <ArrowLeft className="h-5 w-5 rotate-180" />
            </div>
          </Button>
        </div>
      )}
    </div>
  );
}
