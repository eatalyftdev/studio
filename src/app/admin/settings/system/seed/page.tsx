'use client';

import { useState } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useAdmin } from '@/hooks/use-admin';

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
  const { user } = useUser();
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();
  const { toast } = useToast();
  const [isSeeding, setIsSeeding] = useState(false);

  if (isAdminLoading) {
    return <p>Loading...</p>;
  }

  if (!isAdmin) {
    return <p>Unauthorized.</p>;
  }


  const handleSeed = async () => {
    if (!firestore || !user) {
        toast({
            variant: "destructive",
            title: "Authentication Error",
            description: "You must be logged in to perform this action.",
        });
        return;
    };
    setIsSeeding(true);

    try {
      const batch = writeBatch(firestore);
      let seededAdmin = false;

      // Seed Restaurants
      const restaurantsCollection = collection(firestore, 'restaurants');
      restaurantsData.forEach(restaurant => {
        const docRef = doc(restaurantsCollection, restaurant.id);
        batch.set(docRef, restaurant);
      });

      // Seed Admin User if the current user is the designated admin email
      if (user.email === 'admin@eatalyft.cm') {
        const adminRef = doc(firestore, 'admins', user.uid);
        batch.set(adminRef, {
            id: user.uid,
            email: user.email,
            role: 'superadmin'
        });
        seededAdmin = true;
      }

      await batch.commit();

      toast({
        title: "Database Seeded!",
        description: `${restaurantsData.length} restaurants have been added. ${seededAdmin ? 'Admin role was provisioned.' : ''}`,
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
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Seed Firestore Database</CardTitle>
          <CardDescription>
            Click the button below to populate your Firestore database with
            sample restaurant data and create the initial admin user role if you are logged in as admin@eatalyft.cm.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={handleSeed}
            disabled={isSeeding}
            className="w-full"
          >
            {isSeeding ? 'Seeding...' : 'Seed Data'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
