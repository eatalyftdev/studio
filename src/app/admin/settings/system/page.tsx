'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function SystemSettingsPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>System Settings</CardTitle>
           <CardDescription>General system settings and maintenance.</CardDescription>
        </CardHeader>
        <CardContent>
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Seed Firestore Database</CardTitle>
              <CardDescription>
                Click the button below to populate your Firestore database with
                sample restaurant data. This is a one-time action.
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
