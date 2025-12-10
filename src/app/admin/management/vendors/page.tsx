'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function VendorsPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Vendor Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Manage vendors (restaurants, stores, etc.) here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
