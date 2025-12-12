'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function VendorDashboardPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Vendor Dashboard</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Welcome to your vendor dashboard. Manage your restaurant, store, and offers here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
