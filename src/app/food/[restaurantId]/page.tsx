
'use client';

import { useUser, useDoc } from '@/firebase';
import { useFirestore } from '@/firebase/provider';
import { useMemoFirebase } from '@/firebase/provider';
import { doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import BottomNav from '@/components/bottom-nav';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import { Star, ShoppingCart, Plus, Minus, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useState } from 'react';
import Link from 'next/link';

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
};

type CartItem = MenuItem & { quantity: number };


export default function RestaurantMenuPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const params = useParams();
  const restaurantId = params.restaurantId as string;
  const firestore = useFirestore();

  const [cart, setCart] = useState<CartItem[]>([]);

  const restaurantRef = useMemoFirebase(() => {
    if (!firestore || !restaurantId) return null;
    return doc(firestore, 'restaurants', restaurantId);
  }, [firestore, restaurantId]);

  const { data: restaurant, isLoading: isRestaurantLoading } = useDoc<Restaurant>(restaurantRef);
  const restaurantImage = PlaceHolderImages.find((img) => img.id === restaurantId);

  const addToCart = (item: MenuItem) => {
    setCart((prevCart) => {
      const existingItem = prevCart.find((cartItem) => cartItem.id === item.id);
      if (existingItem) {
        return prevCart.map((cartItem) =>
          cartItem.id === item.id ? { ...cartItem, quantity: cartItem.quantity + 1 } : cartItem
        );
      }
      return [...prevCart, { ...item, quantity: 1 }];
    });
  };
  
  const removeFromCart = (item: MenuItem) => {
    setCart((prevCart) => {
      const existingItem = prevCart.find((cartItem) => cartItem.id === item.id);
      if (existingItem && existingItem.quantity > 1) {
        return prevCart.map((cartItem) =>
          cartItem.id === item.id ? { ...cartItem, quantity: cartItem.quantity - 1 } : cartItem
        );
      }
      return prevCart.filter((cartItem) => cartItem.id !== item.id);
    });
  };

  const getCartItemQuantity = (itemId: string) => {
    return cart.find(item => item.id === itemId)?.quantity ?? 0;
  }

  const cartTotal = cart.reduce((total, item) => total + item.price * item.quantity, 0);

  const handleCheckout = () => {
    const cartData = JSON.stringify(cart);
    router.push(`/checkout?cart=${encodeURIComponent(cartData)}`);
  };

  if (isUserLoading || isRestaurantLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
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
  
  const menuByCategory = restaurant.menuItems?.reduce((acc, item) => {
    const { category } = item;
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(item);
    return acc;
  }, {} as Record<string, MenuItem[]>);


  return (
    <div className="flex min-h-screen flex-col bg-background">
       <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
         <div className="container mx-auto flex h-16 items-center justify-between">
           <Button variant="ghost" size="icon" asChild>
             <Link href="/food">
              <ArrowLeft />
              <span className="sr-only">Back to Restaurants</span>
             </Link>
           </Button>
           <h1 className="text-lg font-bold truncate">{restaurant.name}</h1>
           <div className="w-10"></div>
         </div>
       </header>

      <main className="flex-1 pb-40">
        <div className="relative h-48 w-full">
          {restaurantImage && (
            <Image
              src={restaurantImage.imageUrl}
              alt={restaurant.name}
              fill
              className="object-cover"
              data-ai-hint={restaurantImage.imageHint}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
          <div className="absolute bottom-0 left-0 p-4 text-white">
            <h1 className="text-3xl font-bold font-headline">{restaurant.name}</h1>
            <div className="flex items-center gap-2 mt-1">
              <Star className="h-5 w-5 text-yellow-400 fill-yellow-400" />
              <span className="font-bold">{restaurant.rating}</span>
              <span className="text-sm">({Math.floor(Math.random() * 500) + 50}+ ratings)</span>
            </div>
          </div>
        </div>

        <div className="container mx-auto mt-6">
          {menuByCategory && Object.entries(menuByCategory).map(([category, items]) => (
            <div key={category} className="mb-8">
              <h2 className="text-2xl font-bold font-headline mb-4 capitalize">{category}</h2>
              <div className="grid gap-4">
                {items.map((item) => {
                  const quantity = getCartItemQuantity(item.id);
                  const itemImage = PlaceHolderImages.find(img => img.id === item.id);

                  return (
                    <Card key={item.id} className="flex gap-4 p-4 items-center">
                       {itemImage && (
                         <Image 
                            src={itemImage.imageUrl}
                            alt={item.name}
                            width={100}
                            height={100}
                            className="rounded-lg object-cover"
                            data-ai-hint={itemImage.imageHint}
                         />
                       )}
                       <div className="flex-1">
                          <h3 className="font-bold">{item.name}</h3>
                          <p className="text-sm text-muted-foreground mt-1">{item.description}</p>
                          <p className="font-semibold mt-2">₣{item.price.toFixed(2)}</p>
                       </div>
                       <div className="flex items-center gap-2">
                         {quantity > 0 ? (
                           <>
                             <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => removeFromCart(item)}>
                               <Minus className="h-4 w-4" />
                             </Button>
                             <span className="font-bold w-4 text-center">{quantity}</span>
                             <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => addToCart(item)}>
                               <Plus className="h-4 w-4" />
                             </Button>
                           </>
                         ) : (
                           <Button variant="outline" onClick={() => addToCart(item)}>Add</Button>
                         )}
                       </div>
                    </Card>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </main>

      {cart.length > 0 && (
         <div className="fixed bottom-16 left-0 right-0 z-50 p-4">
           <Card className="w-full max-w-2xl mx-auto bg-primary text-primary-foreground">
             <CardContent className="p-4 flex items-center justify-between">
                <div>
                    <p className="text-sm">{cart.reduce((sum, item) => sum + item.quantity, 0)} items in cart</p>
                    <p className="text-xl font-bold">Total: ₣{cartTotal.toFixed(2)}</p>
                </div>
                <Button variant="secondary" size="lg" onClick={handleCheckout}>
                    View Cart <ShoppingCart className="ml-2 h-5 w-5" />
                </Button>
             </CardContent>
           </Card>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
