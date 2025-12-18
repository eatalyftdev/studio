
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function PropertiesPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Property Management</CardTitle>
           <CardDescription>Manage all real estate property listings here.</CardDescription>
        </CardHeader>
        <CardContent>
          <p>Property management functionality coming soon.</p>
        </CardContent>
      </Card>
    </div>
  );
}
