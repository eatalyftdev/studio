'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function NannyPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>Nanny/Cleaning Service Management</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Manage nanny and cleaning professionals and jobs here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
