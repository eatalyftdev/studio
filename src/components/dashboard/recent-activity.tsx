'use client';
import { useUser } from '@/firebase';
import { useUserNotifications, type UserNotificationItem } from '@/hooks/use-user-notifications';
import { Pizza, Car, Truck, Sparkles, Receipt, ArrowRight, Clock } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';

export function RecentActivity() {
  const { user } = useUser();
  const { activities, isLoading } = useUserNotifications(user?.uid, 4);

  if (isLoading) {
    return (
        <div className="flex flex-col gap-4 px-1">
            <div className="h-4 w-32 bg-secondary rounded-full animate-pulse"></div>
            <div className="flex flex-col gap-3">
                {[1, 2, 3].map(i => <div key={i} className="h-20 w-full animate-pulse rounded-2xl bg-secondary"></div>)}
            </div>
        </div>
    )
  }

  const filteredActivities = activities?.filter(a => a.id !== '_init') || [];

  if (filteredActivities.length === 0) {
    return null;
  }

  const getIconConfig = (type: UserNotificationItem['type']) => {
    switch (type) {
        case 'ride': return { icon: Car, color: 'text-primary', bg: 'bg-primary/10' };
        case 'food': return { icon: Pizza, color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
        case 'parcel': return { icon: Truck, color: 'text-orange-500', bg: 'bg-orange-500/10' };
        case 'transaction': return { icon: Receipt, color: 'text-blue-500', bg: 'bg-blue-500/10' };
        default: return { icon: Clock, color: 'text-gray-500', bg: 'bg-gray-500/10' };
    }
  }
  
  return (
    <section className="animate-in fade-in slide-in-from-bottom-2 duration-1000">
      <div className="flex items-center justify-between mb-6 px-1">
        <h3 className="text-foreground text-xl font-black uppercase tracking-tighter">Audit Trail</h3>
        <Link href="/profile/history" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
          Full Ledger <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
        </Link>
      </div>
      <div className="flex flex-col gap-3">
        {filteredActivities.map(activity => {
            const config = getIconConfig(activity.type);
            const Icon = config.icon;
            // Use the unified history detail path
            const detailPath = `/history/${activity.type}/${activity.relatedId || activity.id}`;
            
            return (
                <Link 
                    key={activity.id} 
                    href={detailPath}
                    className="flex items-center justify-between p-4 rounded-[1.5rem] bg-card hover:bg-secondary/50 transition-all border border-border/50 group active:scale-[0.99]"
                >
                    <div className="flex items-center gap-4">
                        <div className={cn("size-12 rounded-2xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform", config.bg, config.color)}>
                            <Icon className="size-6" />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-foreground font-black text-sm uppercase tracking-tighter truncate max-w-[150px]">
                                {activity.title}
                            </span>
                            <span className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest opacity-60 mt-0.5">
                                {formatDistanceToNow(activity.timestamp, { addSuffix: true })}
                            </span>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className={cn("font-black text-sm tracking-tight", (activity.type === 'transaction' && activity.amount && activity.amount > 0) ? 'text-green-500' : 'text-foreground')}>
                            {activity.amount ? `₣${activity.amount.toLocaleString()}` : 'Update'}
                        </p>
                        <Badge variant="outline" className={cn("text-[8px] h-4 font-black uppercase tracking-widest px-1.5 border mt-1", config.color, config.color.replace('text-', 'border-'))}>
                            {activity.status.replace('_', ' ')}
                        </Badge>
                    </div>
                </Link>
            )
        })}
      </div>
    </section>
  );
}
