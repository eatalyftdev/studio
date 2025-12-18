'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';
import { AlertTriangle, Power } from 'lucide-react';

type MaintenanceSettings = {
    enabled: boolean;
    message?: string;
}

type FrontendSettings = {
    appName?: string;
    supportEmail?: string;
}

type FeatureFlag = {
    id: string;
    enabled: boolean;
    description: string;
}

export default function SystemSettingsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const maintenanceRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/maintenance', 'main');
  }, [firestore]);

  const frontendRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/frontend', 'main');
  }, [firestore]);

  const featuresQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return collection(firestore, 'system/settings/features');
  }, [firestore]);

  const { data: maintenanceSettings, isLoading: maintenanceLoading } = useDoc<MaintenanceSettings>(maintenanceRef);
  const { data: frontendSettings, isLoading: frontendLoading } = useDoc<FrontendSettings>(frontendRef);
  const { data: features, isLoading: featuresLoading } = useCollection<FeatureFlag>(featuresQuery);

  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [appName, setAppName] = useState('');

  useEffect(() => {
    if (maintenanceSettings) {
      setMaintenanceMode(maintenanceSettings.enabled || false);
    }
    if (frontendSettings) {
        setAppName(frontendSettings.appName || 'Eatalyft Horizon');
    }
  }, [maintenanceSettings, frontendSettings]);

  const handleMaintenanceModeToggle = (enabled: boolean) => {
    if (!maintenanceRef) return;
    setMaintenanceMode(enabled);
    setDocumentNonBlocking(maintenanceRef, { enabled }, { merge: true });
    toast({
        title: `Maintenance Mode ${enabled ? 'Enabled' : 'Disabled'}`,
        description: `The platform is now ${enabled ? 'in maintenance mode' : 'online'}.`,
    });
  }

  const handleSaveAppName = () => {
    if (!frontendRef) return;
    setDocumentNonBlocking(frontendRef, { appName }, { merge: true });
    toast({ title: "Settings Saved", description: "App name has been updated." });
  };
  
  const handleFeatureToggle = (flag: FeatureFlag) => {
    if (!firestore) return;
    const featureRef = doc(firestore, 'system/settings/features', flag.id);
    const newStatus = !flag.enabled;
    setDocumentNonBlocking(featureRef, { enabled: newStatus }, { merge: true });
    toast({
        title: "Feature Flag Updated",
        description: `${flag.id} is now ${newStatus ? 'ENABLED' : 'DISABLED'}.`,
    });
  };

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <h2 className="text-3xl font-bold tracking-tight">System Settings</h2>
      <Card>
        <CardHeader>
          <CardTitle>Core Settings</CardTitle>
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
                  <CardTitle>Frontend Settings</CardTitle>
                  <CardDescription>
                    Manage basic frontend configurations like the application name.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                   <div className="space-y-2">
                     <Label htmlFor="app-name">Application Name</Label>
                     <div className="flex items-center gap-2">
                        <Input id="app-name" type="text" value={appName} onChange={(e) => setAppName(e.target.value)} placeholder="e.g., Eatalyft Horizon" />
                        <Button variant="outline" onClick={handleSaveAppName}>Save</Button>
                     </div>
                   </div>
                </CardContent>
              </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Feature Flags</CardTitle>
                    <CardDescription>Enable or disable specific features across the platform in real-time.</CardDescription>
                </CardHeader>
                <CardContent>
                    {featuresLoading ? <p>Loading features...</p> : (
                        <div className="space-y-4">
                            {features?.map(flag => (
                                <div key={flag.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary">
                                    <div>
                                        <p className="font-medium capitalize">{flag.id.replace(/_/g, ' ')}</p>
                                        <p className="text-xs text-muted-foreground">{flag.description}</p>
                                    </div>
                                    <Switch
                                        checked={flag.enabled}
                                        onCheckedChange={() => handleFeatureToggle(flag)}
                                    />
                                </div>
                            ))}
                        </div>
                    )}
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
        </CardContent>
      </Card>
    </div>
  );
}
