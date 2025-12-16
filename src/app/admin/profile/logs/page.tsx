
'use client';

import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Clock, Info, Shield, User } from 'lucide-react';
import { useRouter } from 'next/navigation';
import LoadingSpinner from '@/components/loading-spinner';
import { collection, query, orderBy } from 'firebase/firestore';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import React from 'react';

type AdminLog = {
  id: string;
  action: string;
  details: string;
  ipAddress: string;
  timestamp: { toDate: () => Date };
};

const iconMap: { [key: string]: React.ElementType } = {
    'Admin Login': Shield,
    'User Management': User,
    'System Change': Info,
};

const colorMap: { [key: string]: string } = {
    'Admin Login': 'bg-green-500/10 text-green-400',
    'User Management': 'bg-blue-500/10 text-blue-400',
    'System Change': 'bg-orange-500/10 text-orange-400',
}

export default function AdminLogsPage() {
    const router = useRouter();
    const { user, isLoading: isAdminLoading } = useAdmin();
    const firestore = useFirestore();

    const logsQuery = useMemoFirebase(() => {
        if (!firestore || !user) return null;
        return query(collection(firestore, 'admins', user.uid, 'logs'), orderBy('timestamp', 'desc'));
    }, [firestore, user]);

    const { data: logs, isLoading: areLogsLoading } = useCollection<AdminLog>(logsQuery);

    if (isAdminLoading || areLogsLoading) {
        return <LoadingSpinner />;
    }
    
    const filteredLogs = logs?.filter(log => log.id !== '_init');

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
          <div className="space-y-4">
            {filteredLogs && filteredLogs.length > 0 ? (
                filteredLogs.map(log => {
                    const Icon = iconMap[log.action] || Info;
                    return (
                        <div key={log.id} className="flex items-start gap-4 p-4 rounded-lg bg-secondary">
                           <div className={`p-2 rounded-full ${colorMap[log.action] || 'bg-muted'}`}>
                             <Icon className="h-5 w-5" />
                           </div>
                           <div className="flex-1">
                             <div className="flex justify-between items-center">
                               <p className="font-bold text-sm">{log.action}</p>
                               <p className="text-xs text-muted-foreground font-mono">{log.ipAddress}</p>
                             </div>
                             <p className="text-sm text-muted-foreground">{log.details}</p>
                             <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Clock className="h-3 w-3"/>{format(log.timestamp.toDate(), 'PPP p')}</p>
                           </div>
                        </div>
                    )
                })
            ) : (
                <div className="text-center py-12 text-muted-foreground">
                    <p>No log entries found for this admin account.</p>
                </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
