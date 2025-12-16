
'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

type SystemSettings = {
    deliveryFee: number;
    maintenanceMode?: boolean;
}

export default function SystemSettingsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'settings', 'global');
  }, [firestore]);

  const { data: systemSettings, isLoading } = useDoc<SystemSettings>(settingsRef);

  const [deliveryFee, setDeliveryFee] = useState<number | string>('');
  const [googleMapsApiKey, setGoogleMapsApiKey] = useState('');
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  useEffect(() => {
    if (systemSettings) {
      setDeliveryFee(systemSettings.deliveryFee);
      setMaintenanceMode(systemSettings.maintenanceMode || false);
    }
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
    setGoogleMapsApiKey(apiKey);
  }, [systemSettings]);

  const handleSaveDeliveryFee = () => {
    if (!settingsRef) return;
    const fee = Number(deliveryFee);
    if (isNaN(fee) || fee < 0) {
      toast({ title: "Invalid amount", description: "Please enter a valid delivery fee.", variant: "destructive" });
      return;
    }
    setDocumentNonBlocking(settingsRef, { deliveryFee: fee }, { merge: true });
    toast({ title: "Settings Saved", description: "Delivery fee has been updated." });
  };
  
  const handleSaveGoogleMapsKey = () => {
      toast({
          title: "API Key Updated (Simulated)",
          description: "In a production environment, this would securely update the server's environment variables."
      });
  }

  const handleMaintenanceModeToggle = (enabled: boolean) => {
    if (!settingsRef) return;
    setMaintenanceMode(enabled);
    setDocumentNonBlocking(settingsRef, { maintenanceMode: enabled }, { merge: true });
    toast({
        title: `Maintenance Mode ${enabled ? 'Enabled' : 'Disabled'}`,
        description: `The platform is now ${enabled ? 'offline' : 'online'}.`,
    });
  }

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>System Settings</CardTitle>
           <CardDescription>General system settings and maintenance.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
           <Card className="border-destructive">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-destructive"><AlertTriangle /> Maintenance Mode</CardTitle>
                    <CardDescription className="text-destructive/80">
                        Enabling maintenance mode will make the site unavailable to all non-admin users.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between">
                    <Label htmlFor="maintenance-mode" className="font-bold">{maintenanceMode ? 'Platform is OFFLINE' : 'Platform is ONLINE'}</Label>
                    <Switch id="maintenance-mode" checked={maintenanceMode} onCheckedChange={handleMaintenanceModeToggle} />
                </CardContent>
            </Card>
          <Card>
            <CardHeader>
              <CardTitle>Seed Firestore Database</CardTitle>
              <CardDescription>
                Populate your Firestore database with
                sample restaurant data. This is useful for development and testing.
              </CardDescription>
            </CardHeader>
            <CardContent>
                <Button asChild>
                    <Link href="/admin/settings/system/seed">
                        Go to Seeding Page
                    </Link>
                </Button>
            </CardContent>
          </Card>
           <Card>
            <CardHeader>
              <CardTitle>Dynamic Fees</CardTitle>
              <CardDescription>
                Set default fees for services across the platform.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
               <div className="space-y-2">
                 <Label htmlFor="delivery-fee">Default Delivery Fee (₣)</Label>
                 <div className="flex items-center gap-2">
                    <Input id="delivery-fee" type="number" value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} placeholder="e.g., 500" />
                    <Button variant="outline" onClick={handleSaveDeliveryFee}>Save</Button>
                 </div>
               </div>
            </CardContent>
          </Card>
           <Card>
            <CardHeader>
              <CardTitle>Third-Party API Keys</CardTitle>
              <CardDescription>
                Manage API keys for integrated third-party services.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
               <div className="space-y-2">
                 <Label htmlFor="google-maps-api-key">Google Maps API Key</Label>
                 <div className="flex items-center gap-2">
                    <Input id="google-maps-api-key" type="text" value={googleMapsApiKey} onChange={(e) => setGoogleMapsApiKey(e.target.value)} />
                    <Button variant="outline" onClick={handleSaveGoogleMapsKey}>Save</Button>
                 </div>
               </div>
               <div className="space-y-2">
                 <Label htmlFor="flutterwave-api-key">Flutterwave API Key</Label>
                 <div className="flex items-center gap-2">
                    <Input id="flutterwave-api-key" placeholder="Enter your Flutterwave key" />
                    <Button variant="outline">Save</Button>
                 </div>
               </div>
            </CardContent>
          </Card>
        </CardContent>
      </Card>
    </div>
  );
}
