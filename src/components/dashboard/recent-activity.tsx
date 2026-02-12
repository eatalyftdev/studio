
'use client';
import { useUser } from '@/firebase';
import { useUserNotifications, type UserNotificationItem } from '@/hooks/use-user-notifications';
import { Pizza, Car, Truck, Sparkles, Receipt, ArrowRight, Clock, Bus } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';

export function RecentActivity() {
  const { user } = useUser();
  const { activities, isLoading } = useUserNotifications(user?.uid, 6);

  if (isLoading) {
    return (
        <div className="flex flex-col gap-6 px-1">
            <div className="h-6 w-40 bg-secondary rounded-full animate-pulse"></div>
            <div className="flex flex-col gap-4">
                {[1, 2, 3, 4].map(i => <div key={i} className="h-24 w-full animate-pulse rounded-[2rem] bg-secondary"></div>)}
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
        case 'bus': return { icon: Bus, color: 'text-indigo-500', bg: 'bg-indigo-500/10' };
        default: return { icon: Clock, color: 'text-gray-500', bg: 'bg-gray-500/10' };
    }
  }
  
  return (
    <section className="animate-in fade-in slide-in-from-bottom-2 duration-700">
      <div className="flex items-center justify-between mb-6 px-1">
        <div className="flex flex-col">
            <h3 className="text-foreground text-xl font-black uppercase tracking-tighter leading-none">Audit Trail</h3>
            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-[0.2em] mt-1.5 opacity-60">Verified Mission History</p>
        </div>
        <Link href="/profile/history" className="text-[10px] font-black text-primary uppercase tracking-[0.2em] flex items-center gap-1.5 group">
          Full Ledger <ArrowRight className="size-3 group-hover:translate-x-1 transition-transform" />
        </Link>
      </div>
      
      <div className="flex flex-col gap-4">
        {filteredActivities.map(activity => {
            const config = getIconConfig(activity.type);
            const Icon = config.icon;
            const detailPath = `/history/${activity.type}/${activity.relatedId || activity.id}`;
            
            return (
                <Link 
                    key={activity.id} 
                    href={detailPath}
                    className="flex items-center justify-between p-5 rounded-[2rem] bg-card hover:bg-secondary/50 transition-all duration-500 border border-border/50 group active:scale-[0.99] shadow-sm relative overflow-hidden"
                >
                    <div className="flex items-center gap-5 relative z-10">
                        <div className={cn("size-14 rounded-2xl flex items-center justify-center shadow-sm border border-white/5 transition-all duration-700 group-hover:scale-110", config.bg, config.color)}>
                            <Icon className="size-7" />
                        </div>
                        <div className="flex flex-col min-w-0">
                            <span className="text-foreground font-black text-base uppercase tracking-tighter truncate max-w-[180px] leading-tight">
                                {activity.title}
                            </span>
                            <span className="text-muted-foreground text-[10px] font-bold uppercase tracking-widest opacity-60 mt-1 flex items-center gap-1.5">
                                <Clock size={10} />
                                {formatDistanceToNow(activity.timestamp, { addSuffix: true }).replace('about ', '')}
                            </span>
                        </div>
                    </div>
                    <div className="text-right relative z-10 flex flex-col items-end gap-2">
                        <p className={cn("font-black text-lg tracking-tighter leading-none", (activity.type === 'transaction' && activity.amount && activity.amount > 0) ? 'text-green-500' : 'text-foreground')}>
                            {activity.amount ? `₣${activity.amount.toLocaleString()}` : 'Update'}
                        </p>
                        <Badge variant="outline" className={cn("text-[8px] h-5 font-black uppercase tracking-widest px-2 border transition-colors", config.color, config.color.replace('text-', 'border-'))}>
                            {activity.status.replace('_', ' ')}
                        </Badge>
                    </div>
                    <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                </Link>
            )
        })}
      </div>
    </section>
  );
}
