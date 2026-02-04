'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { User as UserIcon, Car, Utensils, Receipt, UserPlus, AlertTriangle, Truck, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '../ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Activity = {
    id: string;
    type: string;
    user: string;
    description: string;
    timestamp: Date;
    amount?: number;
    icon: React.ElementType;
    status: string;
    statusColor: string;
    bgColor: string;
};

export default function ActivityFeed() {
    const activities: Activity[] = [
        { id: '1', type: 'Ride #4092', user: 'Alex M.', description: 'Completed a cross-city trip.', timestamp: new Date(Date.now() - 1000 * 60 * 15), amount: 4500, icon: Receipt, status: 'Success', statusColor: 'text-green-500', bgColor: 'bg-green-500/10' },
        { id: '2', type: 'Account', user: 'Sarah J.', description: 'New verified agent joined.', timestamp: new Date(Date.now() - 1000 * 60 * 45), icon: UserPlus, status: 'Verified', statusColor: 'text-blue-500', bgColor: 'bg-blue-500/10' },
        { id: '3', type: 'System', user: 'Order #8821', description: 'Payment gateway timeout.', timestamp: new Date(Date.now() - 1000 * 60 * 120), icon: AlertTriangle, status: 'Warning', statusColor: 'text-primary', bgColor: 'bg-primary/10' },
        { id: '4', type: 'Fleet', user: 'Logistics', description: 'Peak demand in Douala.', timestamp: new Date(Date.now() - 1000 * 60 * 300), icon: Truck, status: 'Alert', statusColor: 'text-orange-500', bgColor: 'bg-orange-500/10' },
    ];

    return (
        <Card className="col-span-1 lg:col-span-3 border-none shadow-sm h-full overflow-hidden">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl font-black">Real-time Activity</CardTitle>
            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">
              Latest events on the ecosystem
            </CardDescription>
          </CardHeader>
          <CardContent className="px-0">
             <div className="flex flex-col">
                {activities.map((activity, index) => {
                    const Icon = activity.icon;
                    return (
                        <div 
                            key={activity.id} 
                            className={cn(
                                "flex items-center gap-4 px-6 py-4 transition-all hover:bg-secondary/50 cursor-pointer",
                                index !== activities.length - 1 && "border-b border-border/50"
                            )}
                        >
                            <div className={cn("size-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm", activity.bgColor, activity.statusColor)}>
                                <Icon className="size-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-baseline mb-0.5">
                                    <p className="text-sm font-bold truncate pr-2">{activity.type}</p>
                                    <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap flex items-center gap-1 uppercase">
                                        <Clock size={10} /> {formatDistanceToNow(activity.timestamp, { addSuffix: false }).replace('about ', '')}
                                    </span>
                                </div>
                                <p className="text-xs text-muted-foreground truncate">{activity.description}</p>
                                <div className="flex items-center justify-between mt-2">
                                    <span className="text-[10px] font-bold text-foreground/60">{activity.user}</span>
                                    <Badge variant="outline" className={cn("text-[9px] h-5 font-black uppercase tracking-tighter rounded-md", activity.statusColor, activity.statusColor.replace('text-', 'border-'))}>
                                        {activity.status}
                                    </Badge>
                                </div>
                            </div>
                        </div>
                    )
                })}
             </div>
             <div className="p-4 pt-6 text-center">
                <Button variant="ghost" className="w-full text-xs font-bold uppercase tracking-widest text-primary hover:text-primary hover:bg-primary/5">
                    View Full System Logs
                </Button>
             </div>
          </CardContent>
        </Card>
    );
}
