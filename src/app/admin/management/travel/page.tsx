
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function TravelPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Travel & Ticket Management</CardTitle>
           <CardDescription>Manage all flight, bus, and train tickets here.</CardDescription>
        </CardHeader>
        <CardContent>
          <p>Travel management functionality coming soon.</p>
        </CardContent>
      </Card>
    </div>
  );
}
