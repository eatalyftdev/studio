
'use client';

import { useState } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { collection, writeBatch, doc, serverTimestamp } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useAdmin } from '@/hooks/use-admin';
import { 
  systemSettingsData,
  adminsData,
  partnersData,
  testimonialsData,
  travelDealsData,
  usersData,
  driversData,
  agentsData,
  vendorsData,
  handymenData,
  busBookingsData,
  hotelsData,
  flightsData,
  nanniesData,
  walletsData,
  transactionsData,
  adminLogsData,
  ridesData,
  foodOrdersData,
  parcelsData,
  deliveriesData,
  ticketsData,
  roomsData,
  flightTicketsData,
  handymanJobsData,
  nannyJobsData,
  categoriesData,
  itemsData,
  chatsData,
  promoCodesData,
} from '@/lib/seed-data';

export default function SeedPage() {
  const firestore = useFirestore();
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
    if (!firestore) {
        toast({
            variant: "destructive",
            title: "Firestore Error",
            description: "Firestore is not initialized.",
        });
        return;
    };
    setIsSeeding(true);

    try {
      const batch = writeBatch(firestore);
      let totalDocs = 0;

      // --- SYSTEM SETTINGS ---
      batch.set(doc(firestore, 'system/settings/payments', 'mesomb'), systemSettingsData.payments.mesomb);
      totalDocs++;
      Object.entries(systemSettingsData.features).forEach(([featureId, data]) => {
          batch.set(doc(firestore, 'system/settings/features', featureId), data);
          totalDocs++;
      });
      batch.set(doc(firestore, 'system/settings/maintenance', 'main'), systemSettingsData.maintenance.main);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/email', 'config'), systemSettingsData.email.config);
      totalDocs++;
      Object.entries(systemSettingsData.email_templates).forEach(([templateId, data]) => {
          batch.set(doc(firestore, 'system/settings/email_templates', templateId), data);
          totalDocs++;
      });
      batch.set(doc(firestore, 'system/settings/fcm', 'config'), systemSettingsData.fcm.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/frontend', 'config'), systemSettingsData.frontend.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/seo', 'config'), systemSettingsData.seo.config);
      totalDocs++;

      // --- SYSTEM ADMINS ---
      adminsData.forEach(admin => {
        batch.set(doc(firestore, 'admins', admin.id), admin);
        totalDocs++;
      });

      // --- MARKETING & ENGAGEMENT ---
      partnersData.forEach(partner => {
          batch.set(doc(firestore, 'partners', partner.id), partner);
          totalDocs++;
      });
      testimonialsData.filter(t => t.id !== '_init').forEach(test => {
          batch.set(doc(firestore, 'testimonials', test.id), test);
          totalDocs++;
      });
      travelDealsData.forEach(deal => {
          batch.set(doc(firestore, 'travel_deals', deal.id), { ...deal, createdAt: serverTimestamp() });
          totalDocs++;
      });
      promoCodesData.filter(p => p.id !== '_init').forEach(promo => {
          batch.set(doc(firestore, 'promo_codes', promo.id), { ...promo, createdAt: serverTimestamp() });
          totalDocs++;
      });

      // --- ROOT COLLECTIONS (with _init documents) ---
      const collectionsToInit = {
        users: usersData,
        drivers: driversData,
        agents: agentsData,
        vendors: vendorsData,
        handyman: handymenData,
        bus: busBookingsData,
        hotels: hotelsData,
        flights: flightsData,
        nanny: nanniesData,
        wallets: walletsData,
        transactions: transactionsData,
        logs: adminLogsData,
        rides: ridesData,
        food_orders: foodOrdersData,
        parcels: parcelsData,
        deliveries: deliveriesData,
        tickets: ticketsData,
        rooms: roomsData,
        flight_tickets: flightTicketsData,
        handyman_jobs: handymanJobsData,
        nanny_jobs: nannyJobsData,
        categories: categoriesData,
        items: itemsData,
        chats: chatsData,
        promo_codes: promoCodesData,
        travel_deals: [{id: '_init'}],
        testimonials: testimonialsData
      };

      for (const [collectionName, dataArray] of Object.entries(collectionsToInit)) {
          if (dataArray.length > 0 && dataArray.some(item => item.id === '_init')) {
              const placeholderRef = doc(firestore, collectionName, '_init');
              batch.set(placeholderRef, { initialized: true });
              totalDocs++;
          }
      }

      await batch.commit();

      toast({
        title: "Database Initialized!",
        description: `Successfully created ${totalDocs} system documents and collection structures.`,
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
          <CardTitle>Initialize Firestore Database</CardTitle>
          <CardDescription>
            Click the button below to populate your Firestore database with the required system settings and collection structures. This is a safe, one-time setup.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={handleSeed}
            disabled={isSeeding}
            className="w-full"
          >
            {isSeeding ? 'Initializing...' : 'Run Initializer'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
