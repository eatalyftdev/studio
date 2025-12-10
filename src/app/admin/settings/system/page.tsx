'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SystemSettingsPage() {
  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>System Settings</CardTitle>
           <CardDescription>General system settings and maintenance.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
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
              <CardTitle>Third-Party API Keys</CardTitle>
              <CardDescription>
                Manage API keys for integrated third-party services.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
               <div className="space-y-2">
                 <Label htmlFor="google-maps-api-key">Google Maps API Key</Label>
                 <div className="flex items-center gap-2">
                    <Input id="google-maps-api-key" type="password" defaultValue="••••••••••••••••••••" />
                    <Button variant="outline">Save</Button>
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
