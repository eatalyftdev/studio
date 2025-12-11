'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function TravelPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Travel & Ticket Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Manage all flight, bus, and train tickets here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
