
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DataTable } from '../users/data-table';

export default function HotelsPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Hotel Management</CardTitle>
          <CardDescription>Manage all hotel listings and bookings here.</CardDescription>
        </CardHeader>
        <CardContent>
          <p>Hotel management functionality coming soon.</p>
        </CardContent>
      </Card>
    </div>
  );
}
