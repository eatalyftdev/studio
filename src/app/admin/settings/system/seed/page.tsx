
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
      
      // Testimonials Initialization
      testimonialsData.forEach(test => {
          batch.set(doc(firestore, 'testimonials', test.id), { 
              ...test, 
              createdAt: test.createdAt || serverTimestamp(),
              isActive: test.isActive ?? true 
          });
          totalDocs++;
      });

      // Travel Deals Initialization
      travelDealsData.forEach(deal => {
          batch.set(doc(firestore, 'travel_deals', deal.id), { 
              ...deal, 
              createdAt: serverTimestamp(),
              isActive: deal.isActive ?? true 
          });
          totalDocs++;
      });

      // Promo Codes Initialization
      promoCodesData.forEach(promo => {
          batch.set(doc(firestore, 'promo_codes', promo.id), { 
              ...promo, 
              createdAt: promo.createdAt || serverTimestamp(),
              isActive: promo.isActive ?? true 
          });
          totalDocs++;
      });

      // --- ROOT COLLECTIONS (Placeholder _init nodes) ---
      const rootCollections = [
        'users', 'drivers', 'agents', 'vendors', 'handyman', 'bus', 'wallets', 
        'transactions', 'logs', 'rides', 'parcels', 'food_orders', 'support_tickets'
      ];

      rootCollections.forEach(colName => {
          batch.set(doc(firestore, colName, '_init'), { initialized: true });
          totalDocs++;
      });

      await batch.commit();

      toast({
        title: "System Initialized!",
        description: `Successfully synchronized ${totalDocs} manifest nodes. Refresh the hub to view updated assets.`,
      });
    } catch (error: any) {
      console.error("Error seeding database: ", error);
      toast({
        variant: "destructive",
        title: "Hub Initialization Failure",
        description: error.message || "Could not sync ecosystem data.",
      });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <Card className="w-full max-w-md bg-card border-none shadow-xl rounded-[2.5rem] overflow-hidden">
        <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
          <CardTitle className="text-2xl font-black uppercase tracking-tighter">System Initializer</CardTitle>
          <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-2">
            Populate Firestore with high-fidelity system settings and discovery nodes.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-8">
          <p className="text-xs font-medium text-muted-foreground leading-relaxed mb-8">
            Click the button below to initialize the ecosystem. This operation will deploy verified promo codes, testimonials, and core system parameters to your live cluster.
          </p>
          <Button
            onClick={handleSeed}
            disabled={isSeeding}
            className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]"
          >
            {isSeeding ? 'Synchronizing Cluster...' : 'Initialize Ecosystem'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
