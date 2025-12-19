'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Clock, Info, Shield, User, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';

type AdminLog = {
  id: string;
  action: string;
  section: string;
  performedBy: string; // This should be a user ID
  details: string;
  timestamp: { toDate: () => Date };
};

const iconMap: { [key: string]: React.ElementType } = {
    'login': Shield,
    'update': Info,
    'create': Info,
    'delete': User,
};

const colorMap: { [key: string]: string } = {
    'login': 'bg-green-500/10 text-green-400',
    'update': 'bg-blue-500/10 text-blue-400',
    'create': 'bg-orange-500/10 text-orange-400',
}

export default function AdminLogsPage() {
    const router = useRouter();
    // Data fetching is disabled.
    const [logs, setLogs] = useState<AdminLog[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [hasMore, setHasMore] = useState(false);

    if (isLoading && logs.length === 0) {
        return <LoadingSpinner />;
    }

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
       <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" onClick={() => router.back()}>
                <ArrowLeft />
            </Button>
            <h2 className="text-3xl font-bold tracking-tight">System Logs</h2>
       </div>
      <Card>
        <CardHeader>
          <CardTitle>Administrator Activity Log</CardTitle>
          <CardDescription>A record of recent administrative access and activities across the system. (Feed disabled)</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {logs && logs.length > 0 ? (
                logs.map(log => {
                    const Icon = iconMap[log.action] || Info;
                    return (
                        <div key={log.id} className="flex items-start gap-4 p-4 rounded-lg bg-secondary">
                           <div className={`p-2 rounded-full ${colorMap[log.action] || 'bg-muted'}`}>
                             <Icon className="h-5 w-5" />
                           </div>
                           <div className="flex-1">
                             <div className="flex justify-between items-center">
                               <p className="font-bold text-sm capitalize">{log.action}: {log.section}</p>
                               <p className="text-xs text-muted-foreground font-mono">By: {log.performedBy.substring(0,8)}</p>
                             </div>
                             <p className="text-sm text-muted-foreground">{log.details}</p>
                             <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Clock className="h-3 w-3"/>{format(log.timestamp.toDate(), 'PPP p')}</p>
                           </div>
                        </div>
                    )
                })
            ) : (
                <div className="text-center py-12 text-muted-foreground">
                    <p>Log fetching is currently disabled.</p>
                </div>
            )}
          </div>
          {hasMore && (
            <div className="mt-6 text-center">
                <Button disabled>
                    Load More
                </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
