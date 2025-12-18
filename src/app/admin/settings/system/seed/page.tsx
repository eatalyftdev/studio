
'use client';

import { useState } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useAdmin } from '@/hooks/use-admin';
import { 
  usersData, 
  driversData, 
  vendorsData, 
  restaurantsData, 
  offersData, 
  parcelsData, 
  ridesData, 
  foodOrdersData,
  busBookingsData,
  handymenData,
  handymanJobsData,
  transactionsData,
  adminsData,
  adminLogsData,
  systemSettingsData,
} from '@/lib/seed-data';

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
      let totalDocs = 0;

      // Seed System Settings
      Object.entries(systemSettingsData).forEach(([section, docs]) => {
        Object.entries(docs).forEach(([docId, data]) => {
          batch.set(doc(firestore, `system/settings/${section}`, docId), data);
          totalDocs++;
        });
      });

      // Seed Admins & Logs
      adminsData.forEach(admin => {
        batch.set(doc(firestore, 'system/admins', admin.id), admin);
        totalDocs++;
      });
      adminLogsData.forEach(log => {
        const logRef = doc(collection(firestore, `system/logs`));
        batch.set(logRef, {...log, id: logRef.id });
        totalDocs++;
      });

      // Seed Users
      usersData.forEach(item => {
        batch.set(doc(firestore, 'users', item.id), item);
        totalDocs++;
      });

      // Seed Drivers
      driversData.forEach(item => {
        batch.set(doc(firestore, 'drivers', item.id), item);
        totalDocs++;
      });
      
      // Seed Vendors
      vendorsData.forEach(item => {
        batch.set(doc(firestore, 'vendors', item.id), item);
        totalDocs++;
      });

      // Seed Restaurants
      restaurantsData.forEach(item => {
        batch.set(doc(firestore, 'restaurants', item.id), item);
        totalDocs++;
      });
      
      // Seed Offers
      offersData.forEach(item => {
        batch.set(doc(firestore, 'offers', item.id), item);
        totalDocs++;
      });

      // Seed Parcels
      parcelsData.forEach(item => {
        batch.set(doc(firestore, 'parcels', item.id), item);
        totalDocs++;
      });
      
      // Seed Handymen
      handymenData.forEach(item => {
        batch.set(doc(firestore, 'handymen', item.id), item);
        totalDocs++;
      });
      
      // Seed Handyman Jobs
      handymanJobsData.forEach(item => {
        batch.set(doc(firestore, 'handyman_jobs', item.id), item);
        totalDocs++;
      });

      // Seed User Subcollections
      usersData.forEach(u => {
        // Rides for user
        ridesData.filter(r => r.userId === u.id).forEach(ride => {
          batch.set(doc(firestore, `users/${u.id}/rides`, ride.id), ride);
          totalDocs++;
        });

        // Food Orders for user
        foodOrdersData.filter(o => o.userId === u.id).forEach(order => {
          batch.set(doc(firestore, `users/${u.id}/food_orders`, order.id), order);
          totalDocs++;
        });

        // Bus Bookings for user
        busBookingsData.filter(b => b.userId === u.id).forEach(booking => {
          batch.set(doc(firestore, `users/${u.id}/bus_bookings`, booking.id), booking);
          totalDocs++;
        });

        // Transactions for user
        transactionsData.filter(t => t.userId === u.id).forEach(transaction => {
          batch.set(doc(firestore, `users/${u.id}/transactions`, transaction.id), transaction);
          totalDocs++;
        });
      });

      await batch.commit();

      toast({
        title: "Database Seeded!",
        description: `Successfully added ${totalDocs} documents to the database.`,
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
            Click the button below to populate your Firestore database with sample data for all collections.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={handleSeed}
            disabled={isSeeding}
            className="w-full"
          >
            {isSeeding ? 'Seeding...' : 'Seed All Demo Data'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
