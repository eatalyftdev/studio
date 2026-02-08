
'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  ChevronRight,
  Settings,
  Car,
  Utensils,
  Wallet,
  Package,
  Receipt,
  Clock,
  Bus
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { useUserNotifications, type UserNotificationItem } from '@/hooks/use-user-notifications';
import LoadingSpinner from '@/components/loading-spinner';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function NotificationsPage() {
    const router = useRouter();
    const { user } = useUser();
    const { activities, isLoading } = useUserNotifications(user?.uid);
    const [filter, setFilter] = useState<'all' | 'ride' | 'food' | 'parcel' | 'transaction' | 'bus'>('all');
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

    useEffect(() => {
        const stored = localStorage.getItem('user_last_read_notif') || '0';
        setLastReadTimestamp(parseInt(stored));
    }, []);

    const handleMarkAllRead = () => {
        const now = Date.now();
        localStorage.setItem('user_last_read_notif', now.toString());
        setLastReadTimestamp(now);
    };

    const filteredActivities = useMemo(() => {
        return activities.filter(a => filter === 'all' || a.type === filter);
    }, [activities, filter]);

    const getIconConfig = (type: UserNotificationItem['type']) => {
        switch (type) {
            case 'ride': return { icon: Car, color: 'text-primary', bg: 'bg-primary/10' };
            case 'food': return { icon: Utensils, color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
            case 'parcel': return { icon: Package, color: 'text-orange-500', bg: 'bg-orange-500/10' };
            case 'transaction': return { icon: Wallet, color: 'text-blue-500', bg: 'bg-blue-500/10' };
            case 'bus': return { icon: Bus, color: 'text-indigo-500', bg: 'bg-indigo-500/10' };
            default: return { icon: Bell, color: 'text-gray-500', bg: 'bg-gray-500/10' };
        }
    };

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="relative mx-auto h-full min-h-screen w-full max-w-md flex flex-col overflow-hidden bg-background shadow-2xl animate-in fade-in duration-700">
            <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md p-4 pb-2 border-b border-border/50">
                <div className="flex items-center h-8 justify-between mb-2">
                    <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
                        <ArrowLeft />
                    </Button>
                    <Button variant="link" onClick={handleMarkAllRead} className="flex items-center gap-1 text-primary text-xs font-black uppercase tracking-widest hover:no-underline">
                        <CheckCheck className="size-4" />
                        Mark all read
                    </Button>
                </div>
                <div className="flex justify-between items-end pb-2">
                    <h1 className="text-foreground tracking-tighter text-3xl font-black uppercase leading-tight">Alerts</h1>
                    <div className="p-2 text-muted-foreground">
                        <Settings className="size-5" />
                    </div>
                </div>
            </header>
            
            <div className="sticky top-[116px] z-30 bg-background py-3 border-b border-border/50 shadow-sm">
                <div className="flex gap-3 px-4 overflow-x-auto no-scrollbar">
                    <Button 
                        onClick={() => setFilter('all')}
                        className={cn("h-9 shrink-0 px-5 rounded-full font-bold uppercase tracking-widest text-[10px]", filter === 'all' ? "shadow-lg shadow-primary/20" : "bg-secondary text-muted-foreground hover:bg-muted")}
                    >
                        All
                    </Button>
                    <Button 
                        variant={filter === 'ride' ? 'default' : 'secondary'}
                        onClick={() => setFilter('ride')}
                        className={cn("h-9 shrink-0 gap-x-2 px-5 rounded-full font-bold uppercase tracking-widest text-[10px]", filter === 'ride' && "shadow-lg shadow-primary/20")}
                    >
                        <Car size={14} className={filter === 'ride' ? 'text-white' : 'text-primary'} />
                        Rides
                    </Button>
                    <Button 
                        variant={filter === 'bus' ? 'default' : 'secondary'}
                        onClick={() => setFilter('bus')}
                        className={cn("h-9 shrink-0 gap-x-2 px-5 rounded-full font-bold uppercase tracking-widest text-[10px]", filter === 'bus' && "shadow-lg shadow-primary/20")}
                    >
                        <Bus size={14} className={filter === 'bus' ? 'text-white' : 'text-indigo-500'} />
                        Travel
                    </Button>
                    <Button 
                        variant={filter === 'food' ? 'default' : 'secondary'}
                        onClick={() => setFilter('food')}
                        className={cn("h-9 shrink-0 gap-x-2 px-5 rounded-full font-bold uppercase tracking-widest text-[10px]", filter === 'food' && "shadow-lg shadow-primary/20")}
                    >
                        <Utensils size={14} className={filter === 'food' ? 'text-white' : 'text-emerald-500'} />
                        Orders
                    </Button>
                    <Button 
                        variant={filter === 'transaction' ? 'default' : 'secondary'}
                        onClick={() => setFilter('transaction')}
                        className={cn("h-9 shrink-0 gap-x-2 px-5 rounded-full font-bold uppercase tracking-widest text-[10px]", filter === 'transaction' && "shadow-lg shadow-primary/20")}
                    >
                        <Wallet size={14} className={filter === 'transaction' ? 'text-white' : 'text-blue-500'} />
                        Wallet
                    </Button>
                </div>
            </div>

            <main className="flex-1 overflow-y-auto no-scrollbar pb-24">
                <div className="flex flex-col">
                    {filteredActivities.length > 0 ? (
                        filteredActivities.map((activity, index) => {
                            const { icon: Icon, color, bg } = getIconConfig(activity.type);
                            const isUnread = activity.timestamp.getTime() > lastReadTimestamp;

                            return (
                                <div 
                                    key={activity.id}
                                    onClick={() => router.push(`/history/${activity.type}/${activity.relatedId || activity.id}`)}
                                    className={cn(
                                        "flex gap-4 px-6 py-5 transition-all hover:bg-secondary/30 cursor-pointer group",
                                        index !== filteredActivities.length - 1 && "border-b border-border/10",
                                        isUnread && "bg-primary/5"
                                    )}
                                >
                                    <div className={cn("relative flex items-center justify-center rounded-2xl shrink-0 size-14 shadow-sm border border-white/5 transition-transform group-hover:scale-110", bg, color)}>
                                        <Icon className="size-7" />
                                        {isUnread && (
                                            <span className="absolute -top-1 -right-1 size-3 bg-primary rounded-full border-2 border-background shadow-lg animate-pulse"></span>
                                        )}
                                    </div>
                                    <div className="flex flex-1 flex-col gap-1 min-w-0">
                                        <div className="flex justify-between items-start gap-2">
                                            <p className="text-foreground text-base font-black uppercase tracking-tighter truncate">{activity.title}</p>
                                            <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest shrink-0 opacity-60">
                                                {formatDistanceToNow(activity.timestamp, { addSuffix: false }).replace('about ', '')}
                                            </p>
                                        </div>
                                        <p className="text-muted-foreground text-sm font-medium leading-relaxed line-clamp-2">{activity.subtitle}</p>
                                        <div className="mt-2 flex items-center gap-3">
                                            <Badge variant="outline" className={cn("text-[8px] h-4 font-black uppercase tracking-widest px-1.5 border", color, color.replace('text-', 'border-'))}>
                                                {activity.status.replace('_', ' ')}
                                            </Badge>
                                            {activity.amount && (
                                                <span className="text-[10px] font-black text-primary uppercase tracking-widest">
                                                    ₣{activity.amount.toLocaleString()}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <ChevronRight className="size-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all self-center" />
                                </div>
                            )
                        })
                    ) : (
                        <div className="p-32 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                            <Bell size={64} className="text-muted-foreground" />
                            <p className="text-xl font-black uppercase tracking-[0.3em]">No alerts recorded</p>
                            <p className="text-sm font-medium">Your operational history is empty.</p>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
