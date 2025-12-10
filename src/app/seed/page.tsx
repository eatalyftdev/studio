
'use client';

import { useState } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';

const restaurantsData = [
  {
    id: "restaurant-1",
    name: "The Gourmet Spot",
    location: "123 Foodie Lane",
    rating: 4.8,
    menuItems: [
      { id: "item-1a", name: "Classic Cheeseburger", description: "Juicy beef patty with cheddar cheese.", price: 12.99, category: "Burgers" },
      { id: "item-1b", name: "Truffle Fries", description: "Crispy fries with truffle oil and parmesan.", price: 7.99, category: "Sides" },
      { id: "item-1c", name: "Chocolate Lava Cake", description: "Warm chocolate cake with a molten center.", price: 8.99, category: "Desserts" },
    ],
  },
  {
    id: "restaurant-2",
    name: "Vegan's Delight",
    location: "456 Green Way",
    rating: 4.9,
    menuItems: [
        { id: "item-2a", name: "Quinoa Salad", description: "Healthy and refreshing quinoa salad.", price: 10.99, category: "Salads" },
        { id: "item-2b", name: "Beyond Burger", description: "Plant-based patty on a vegan bun.", price: 14.99, category: "Burgers" },
        { id: "item-2c", name: "Avocado Toast", description: "Smashed avocado on toasted sourdough.", price: 9.99, category: "Appetizers" },
    ],
  },
  {
    id: "restaurant-3",
    name: "Pizza Palace",
    location: "789 Pizza Plaza",
    rating: 4.6,
    menuItems: [
        { id: "item-3a", name: "Margherita Pizza", description: "Classic tomato, mozzarella, and basil.", price: 15.99, category: "Pizza" },
        { id: "item-3b", name: "Pepperoni Pizza", description: "Loaded with spicy pepperoni.", price: 17.99, category: "Pizza" },
        { id: "item-3c", name: "Garlic Knots", description: "Warm and buttery garlic knots.", price: 6.99, category: "Sides" },
    ],
  },
  {
    id: "restaurant-4",
    name: "Noodle House",
    location: "101 Noodle Road",
    rating: 4.7,
    menuItems: [
        { id: "item-4a", name: "Tonkotsu Ramen", description: "Rich pork broth with chashu pork.", price: 16.99, category: "Ramen" },
        { id: "item-4b", name: "Spicy Miso Ramen", description: "Fiery miso broth with ground pork.", price: 17.99, category: "Ramen" },
        { id: "item-4c", name: "Gyoza", description: "Pan-fried pork dumplings.", price: 8.99, category: "Appetizers" },
    ],
  },
   {
    id: "restaurant-5",
    name: "Sushi Central",
    location: "222 Sushi Street",
    rating: 4.9,
    menuItems: [
        { id: "item-5a", name: "California Roll", description: "Crab, avocado, and cucumber.", price: 9.99, category: "Rolls" },
        { id: "item-5b", name: "Spicy Tuna Roll", description: "Tuna with spicy mayo.", price: 11.99, category: "Rolls" },
        { id: "item-5c", name: "Edamame", description: "Steamed and salted soybeans.", price: 5.99, category: "Appetizers" },
    ],
  },
   {
    id: "restaurant-6",
    name: "Taco Fiesta",
    location: "333 Taco Terrace",
    rating: 4.5,
    menuItems: [
        { id: "item-6a", name: "Carne Asada Tacos", description: "Grilled steak tacos with salsa.", price: 4.50, category: "Tacos" },
        { id: "item-6b", name: "Al Pastor Tacos", description: "Marinated pork with pineapple.", price: 4.00, category: "Tacos" },
        { id: "item-6c", name: "Guacamole & Chips", description: "Freshly made guacamole and crispy chips.", price: 8.99, category: "Appetizers" },
    ],
  },
];

export default function SeedPage() {
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [isSeeding, setIsSeeding] = useState(false);

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }


  const handleSeed = async () => {
    if (!firestore) return;
    setIsSeeding(true);

    try {
      const batch = writeBatch(firestore);
      const restaurantsCollection = collection(firestore, 'restaurants');

      restaurantsData.forEach(restaurant => {
        const docRef = doc(restaurantsCollection, restaurant.id);
        batch.set(docRef, restaurant);
      });

      await batch.commit();

      toast({
        title: "Database Seeded!",
        description: `${restaurantsData.length} restaurants have been added to Firestore.`,
      });
    } catch (error: any) {
      console.error("Error seeding database: ", error);
      toast({
        variant: "destructive",
        title: "Uh oh! Something went wrong.",
        description: error.message || "Could not seed the database.",
      });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Seed Firestore Database</CardTitle>
          <CardDescription>
            Click the button below to populate your Firestore database with
            sample restaurant data. This is a one-time action.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={handleSeed}
            disabled={isSeeding}
            className="w-full"
          >
            {isSeeding ? 'Seeding...' : 'Seed Restaurants'}
          </Button>
           <Button variant="link" className="w-full mt-4" onClick={() => router.push('/food')}>
            Go to Food Page
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
