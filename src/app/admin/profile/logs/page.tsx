'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function AdminLogsPage() {
    const router = useRouter();
  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
       <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" onClick={() => router.back()}>
                <ArrowLeft />
            </Button>
            <h2 className="text-3xl font-bold tracking-tight">Access Logs</h2>
       </div>
      <Card>
        <CardHeader>
          <CardTitle>Admin Access Logs</CardTitle>
          <CardDescription>A record of recent administrative access and activities.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">Admin access log functionality will be implemented here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
