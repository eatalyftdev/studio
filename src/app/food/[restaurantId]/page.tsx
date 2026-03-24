'use client';

import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { doc, collection, query, where } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Star, Plus, ArrowLeft, Search, MapPin, ShoppingBag, Minus, Clock, Share } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';
import LoadingSpinner from '@/components/loading-spinner';
import { useCart } from '@/context/cart-context';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';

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

  useEffect(() => {
    if (!isUserLoading && !user) router.push('/login');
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
    if (!activeCategory && categories.length > 0) setActiveCategory(categories[0]);
  }, [categories, activeCategory]);

  const deliveryFee = useMemo(() => {
    if (!parcelConfig?.weightTiers?.length) return 500;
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
      <div className="flex h-screen flex-col items-center justify-center p-8 bg-[#121212] text-zinc-500 text-center uppercase font-bold text-sm tracking-widest">
        <p>Kitchen Not Found</p>
        <button
          onClick={() => router.back()}
          className="mt-6 px-6 py-3 bg-[#f20d0d] text-white rounded-lg text-xs font-bold uppercase tracking-widest active:scale-95"
        >
          Go Back
        </button>
      </div>
    );
  }

  const restaurantPhoto = restaurant.photoUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl;

  return (
    <div className="min-h-screen bg-[#121212] text-white selection:bg-[#f20d0d] selection:text-white pb-32" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>

      {/* Fixed Top App Bar */}
      <header className="fixed top-0 w-full border-b border-white/5 bg-[#121212]/85 backdrop-blur-md flex justify-between items-center px-5 h-16 z-50 shadow-[0_0_15px_rgba(242,13,13,0.1)]">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="text-zinc-400 hover:text-white active:scale-95 duration-200 transition-colors"
          >
            <ArrowLeft size={22} />
          </button>
          <h1 className="text-base font-bold tracking-tighter text-[#f20d0d] uppercase">
            EATALYFT
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <button className="text-zinc-400 hover:text-white active:scale-95 duration-200 transition-colors">
            <Search size={20} />
          </button>
          <button className="text-zinc-400 hover:text-white active:scale-95 duration-200 transition-colors">
            <Share size={20} />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative h-[380px] w-full overflow-hidden mt-16">
        <Image
          src={restaurantPhoto}
          alt={restaurant.name}
          fill
          className="object-cover"
          priority
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#121212] via-[#121212]/40 to-transparent" />

        {/* Restaurant Info Overlay */}
        <div className="absolute bottom-0 left-0 w-full p-6 space-y-2">
          <div className="inline-flex items-center px-2 py-1 bg-[#f20d0d] text-white text-[9px] font-bold uppercase tracking-widest rounded mb-1">
            {restaurant.cuisine?.length > 0 ? restaurant.cuisine.join(' • ') : 'Verified Partner'}
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-white uppercase leading-none">
            {restaurant.name}
          </h2>
          <p className="text-zinc-400 text-xs flex items-center gap-1.5">
            <MapPin size={12} className="text-[#f20d0d]" />
            {restaurant.address}
          </p>
          <div className="flex items-center gap-6 pt-3">
            <div className="flex flex-col">
              <span className="text-[9px] uppercase tracking-widest text-zinc-600 font-bold">Rating</span>
              <div className="flex items-center gap-1 text-[#22c55e] mt-0.5">
                <Star size={14} className="fill-current" />
                <span className="font-bold text-sm">{restaurant.rating?.toFixed(1) || '4.8'}</span>
              </div>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="flex flex-col">
              <span className="text-[9px] uppercase tracking-widest text-zinc-600 font-bold">Delivery</span>
              <span className="text-white font-bold text-sm mt-0.5">₣ {deliveryFee.toLocaleString()}</span>
            </div>
            <div className="w-px h-8 bg-white/10" />
            <div className="flex flex-col">
              <span className="text-[9px] uppercase tracking-widest text-zinc-600 font-bold">ETA</span>
              <span className="text-white font-bold text-sm mt-0.5">
                {restaurant.estimatedPrepTime || 20}-{(restaurant.estimatedPrepTime || 20) + 10} MIN
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Category Scroll */}
      {categories.length > 0 && (
        <nav className="sticky top-16 z-40 bg-[#121212]/95 backdrop-blur-md border-b border-white/5 px-5 py-3.5 overflow-x-auto no-scrollbar flex items-center gap-7">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => {
                setActiveCategory(cat);
                document.getElementById(`cat-${cat}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={cn(
                'text-xs font-bold uppercase tracking-widest whitespace-nowrap transition-colors',
                activeCategory === cat ? 'text-[#f20d0d]' : 'text-zinc-500 hover:text-white'
              )}
            >
              {cat}
            </button>
          ))}
        </nav>
      )}

      {/* Menu Content */}
      <div className="px-4 max-w-5xl mx-auto mt-8 space-y-12 pb-6">
        {categories.length === 0 && !isMenuLoading && (
          <div className="py-24 text-center border-2 border-dashed border-white/5 rounded-xl">
            <p className="text-zinc-600 text-sm font-bold uppercase tracking-widest">Menu coming soon</p>
          </div>
        )}

        {categories.map(category => (
          <section key={category} id={`cat-${category}`} className="space-y-4">
            <div className="flex items-center gap-3 mb-5">
              <h3 className="text-base font-bold tracking-tight uppercase border-l-4 border-[#f20d0d] pl-3">
                {category}
              </h3>
              <div className="h-px flex-1 bg-white/5" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {menuByCategory[category]?.map(item => {
                const quantity = getCartItemQuantity(item.id);
                const isInStock = item.inStock !== false;

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'group flex bg-[#181818] border border-white/5 rounded-xl overflow-hidden hover:border-[#f20d0d]/30 transition-all duration-300',
                      !isInStock && 'opacity-50 grayscale'
                    )}
                  >
                    {/* Item Image */}
                    <div className="w-28 h-28 flex-shrink-0 relative">
                      <Image
                        src={item.imageUrl || PlaceHolderImages.find(img => img.id === 'restaurant-1')!.imageUrl}
                        alt={item.name}
                        fill
                        className="object-cover"
                        sizes="112px"
                      />
                    </div>

                    {/* Item Info */}
                    <div className="p-3.5 flex flex-col justify-between flex-grow min-w-0">
                      <div>
                        <h4 className="text-white font-bold text-sm uppercase tracking-wide line-clamp-1">
                          {item.name}
                        </h4>
                        <p className="text-zinc-500 text-[11px] mt-0.5 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-white font-bold text-sm">₣ {item.price.toLocaleString()}</span>

                        {!isInStock ? (
                          <span className="text-[9px] text-zinc-600 uppercase font-bold tracking-widest">Out of Stock</span>
                        ) : quantity === 0 ? (
                          <button
                            onClick={() => addToCart(item)}
                            className="w-8 h-8 bg-white/5 border border-white/10 rounded-full flex items-center justify-center hover:bg-[#f20d0d] hover:text-white hover:border-[#f20d0d] transition-all active:scale-90 duration-200"
                          >
                            <Plus size={14} />
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 bg-[#1e1e1e] rounded-full px-1 py-1 border border-white/10">
                            <button
                              onClick={() => removeFromCart(item.id)}
                              className="size-6 rounded-full bg-white/5 hover:bg-[#f20d0d] flex items-center justify-center transition-colors active:scale-90"
                            >
                              <Minus size={11} />
                            </button>
                            <span className="w-5 text-center text-xs font-bold">{quantity}</span>
                            <button
                              onClick={() => addToCart(item)}
                              className="size-6 rounded-full bg-[#f20d0d] flex items-center justify-center transition-colors active:scale-90"
                            >
                              <Plus size={11} />
                            </button>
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

      {/* Checkout Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-24 left-4 right-4 md:left-auto md:right-8 md:w-96 z-50 animate-in slide-in-from-bottom-6 duration-500">
          <button
            onClick={handleCheckout}
            className="w-full bg-[#f20d0d] text-white rounded-2xl h-16 px-6 flex items-center justify-between shadow-[0_0_30px_rgba(242,13,13,0.4)] active:scale-[0.98] transition-all group relative overflow-hidden"
          >
            <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            <div className="flex items-center gap-3 relative z-10">
              <div className="bg-white/20 size-9 rounded-xl flex items-center justify-center text-sm font-bold border border-white/20">
                {cartCount}
              </div>
              <div className="flex flex-col items-start leading-none">
                <span className="text-[9px] font-bold text-white/60 uppercase tracking-widest mb-0.5">Your Order</span>
                <span className="text-lg font-bold tracking-tight">₣ {cartTotal.toLocaleString()}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 font-bold text-[11px] uppercase tracking-widest relative z-10">
              Checkout
              <ShoppingBag size={16} />
            </div>
          </button>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
