'use client';

import { useState } from 'react';
import { useFirestore } from '@/firebase';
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
  promoCodesData,
  driversSeedData,
  aviatorsSeedData,
  flightsSeedData,
  destinationsSeedData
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

      // --- SYSTEM SETTINGS (Hierarchical Sync) ---
      batch.set(doc(firestore, 'system/settings/payments', 'mesomb'), systemSettingsData.payments.mesomb);
      totalDocs++;

      batch.set(doc(firestore, 'system/settings/third_party', 'config'), systemSettingsData.third_party.config);
      totalDocs++;

      Object.entries(systemSettingsData.features).forEach(([featureId, data]) => {
          batch.set(doc(firestore, 'system/settings/features', featureId), data);
          totalDocs++;
      });

      batch.set(doc(firestore, 'system/settings/maintenance', 'main'), systemSettingsData.maintenance.main);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/email', 'config'), systemSettingsData.email.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/fcm', 'config'), systemSettingsData.fcm.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/frontend', 'config'), systemSettingsData.frontend.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/seo', 'config'), systemSettingsData.seo.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/loyalty', 'config'), systemSettingsData.loyalty.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/tax', 'config'), systemSettingsData.tax.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/rides', 'config'), systemSettingsData.rides.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/parcels', 'config'), systemSettingsData.parcels.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/finance', 'config'), systemSettingsData.finance.config);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/launch', 'countdown'), systemSettingsData.launch.countdown);
      totalDocs++;
      batch.set(doc(firestore, 'system/settings/app_showcase', 'config'), systemSettingsData.app_showcase.config);
      totalDocs++;

      // --- SYSTEM ADMINS ---
      adminsData.forEach(admin => {
        batch.set(doc(firestore, 'admins', admin.id), admin);
        totalDocs++;
      });

      // --- DISCOVERY HUB (Destinations) ---
      destinationsSeedData.forEach(dest => {
          batch.set(doc(firestore, 'destinations', dest.id), {
              ...dest,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
          });
          totalDocs++;
      });

      // --- PILOT NODES ---
      driversSeedData.forEach(driver => {
          batch.set(doc(firestore, 'drivers', driver.id), driver);
          totalDocs++;
          
          batch.set(doc(firestore, 'wallets', driver.id), {
              id: driver.id,
              uid: driver.id,
              role: "driver",
              balance: 0,
              points: 0,
              currency: "₣",
              status: "active",
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
          });
          totalDocs++;
      });

      // --- AVIATION NODES ---
      aviatorsSeedData.forEach(aviator => {
          batch.set(doc(firestore, 'aviators', aviator.id), aviator);
          totalDocs++;
      });

      flightsSeedData.forEach(flight => {
          batch.set(doc(firestore, 'flights', flight.id), flight);
          totalDocs++;
      });

      // --- MARKETING & ENGAGEMENT ---
      partnersData.forEach(partner => {
          batch.set(doc(firestore, 'partners', partner.id), {
              ...partner,
              createdAt: serverTimestamp(),
              isActive: true
          });
          totalDocs++;
      });
      
      testimonialsData.forEach(test => {
          batch.set(doc(firestore, 'testimonials', test.id), { 
              ...test, 
              createdAt: serverTimestamp(),
              isActive: true 
          });
          totalDocs++;
      });

      travelDealsData.forEach(deal => {
          batch.set(doc(firestore, 'travel_deals', deal.id), { 
              ...deal, 
              createdAt: serverTimestamp(),
              isActive: true 
          });
          totalDocs++;
      });

      promoCodesData.forEach(promo => {
          batch.set(doc(firestore, 'promo_codes', promo.id), { 
              ...promo, 
              createdAt: serverTimestamp(),
              isActive: true,
              usedCount: 0
          });
          totalDocs++;
      });

      // --- ROOT COLLECTIONS ---
      const rootCollections = [
        'users', 'drivers', 'agents', 'vendors', 'handyman', 'bus', 'wallets', 
        'transactions', 'logs', 'rides', 'parcels', 'food_orders', 'support_tickets',
        'testimonials', 'promo_codes', 'partners', 'travel_deals', 'aviators', 'flights', 'destinations'
      ];

      rootCollections.forEach(colName => {
          batch.set(doc(firestore, colName, '_init'), { initialized: true });
          totalDocs++;
      });

      await batch.commit();

      toast({
        title: "Ecosystem Initialized!",
        description: `Successfully synchronized ${totalDocs} manifest nodes.`,
      });
    } catch (error) {
      console.error("Initialization Failure:", error);
      toast({
        variant: "destructive",
        title: "Hub Sync Failure",
        description: (error as Error).message || "Could not deploy ecosystem data.",
      });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <Card className="w-full max-w-md bg-card border-none shadow-xl rounded-[2.5rem] overflow-hidden mx-auto">
        <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
          <CardTitle className="text-2xl font-black uppercase tracking-tighter">System Initializer</CardTitle>
          <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-2">
            Populate Firestore with high-fidelity system settings and discovery nodes.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-8 text-center">
          <p className="text-xs font-medium text-muted-foreground leading-relaxed mb-8">
            Click the button below to initialize the ecosystem. This operation will deploy verified pilot nodes, aviators, flight manifests, and core system parameters.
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
