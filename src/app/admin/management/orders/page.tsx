
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Package } from 'lucide-react';

export default function OrdersPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package />
            Order Management
          </CardTitle>
          <CardDescription>
            View and manage all food and parcel orders across the platform.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p>Full order management functionality coming soon.</p>
        </CardContent>
      </Card>
    </div>
  );
}
