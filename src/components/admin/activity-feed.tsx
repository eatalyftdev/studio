'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { User as UserIcon, Car, Utensils } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '../ui/badge';

type Activity = {
    id: string;
    type: string;
    description: string;
    timestamp: Date;
    amount?: number;
    icon: React.ElementType;
    status?: string;
};

// Data fetching is disabled. Using static or empty data for UI development.
export default function ActivityFeed() {
    const activities: Activity[] = []; // Using empty array as no data is fetched
    const isLoading = false;

    return (
        <Card className="col-span-1 lg:col-span-3">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>
              A live feed of the most recent events across the platform. (Feed disabled)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
             {isLoading && <p>Loading activity...</p>}
             {!isLoading && activities.length === 0 && <p className="text-muted-foreground text-center py-4">Activity feed is currently disabled.</p>}
             {!isLoading && activities.map(activity => {
                 const Icon = activity.icon;
                 return (
                    <div key={activity.id} className="flex items-center">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                            <Icon className="h-5 w-5" />
                        </div>
                        <div className="ml-4 space-y-1">
                            <p className="text-sm font-medium leading-none">{activity.type}</p>
                            <p className="text-sm text-muted-foreground">{activity.description}</p>
                        </div>
                        <div className="ml-auto text-right">
                             {activity.amount && <p className="font-bold text-sm">₣{activity.amount.toFixed(2)}</p>}
                             <p className="text-xs text-muted-foreground">{formatDistanceToNow(activity.timestamp, { addSuffix: true })}</p>
                             {activity.status && <Badge className="text-xs capitalize mt-1">{activity.status}</Badge>}
                        </div>
                    </div>
                 )
             })}
          </CardContent>
        </Card>
    );
}
