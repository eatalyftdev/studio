'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function SeoPage() {
  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>SEO Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Manage SEO settings here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
