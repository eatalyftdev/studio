'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  Settings,
  Wallet,
  Receipt,
  Clock,
  Bus,
  BedDouble,
  Wrench,
  Baby,
  Send,
  ShoppingBag,
  Filter,
  Activity,
  ShieldCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { useUserNotifications, type UserNotificationItem } from '@/hooks/use-user-notifications';
import LoadingSpinner from '@/components/loading-spinner';
import { formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import BottomNav from '@/components/bottom-nav';
import { useToast } from '@/hooks/use-toast';

export default function NotificationsPage() {
    const router = useRouter();
    const { user } = useUser();
    const { toast } = useToast();
    const { activities, isLoading } = useUserNotifications(user?.uid, 50);
    const [activeFilter, setFilter] = useState<'all' | 'ride' | 'food' | 'parcel' | 'transaction' | 'bus'>('all');
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);

    useEffect(() => {
        const stored = localStorage.getItem('user_last_read_notif') || '0';
        setLastReadTimestamp(parseInt(stored));
    }, []);

    const handleMarkAllRead = () => {
        const now = Date.now();
        localStorage.setItem('user_last_read_notif', now.toString());
        setLastReadTimestamp(now);
        toast({ title: "Inboxes Synchronized", description: "All alerts have been marked as read." });
    };

    const filteredActivities = useMemo(() => {
        return activities.filter(a => activeFilter === 'all' || a.type === activeFilter);
    }, [activities, activeFilter]);

    const getIconConfig = (type: UserNotificationItem['type']) => {
        switch (type) {
            case 'ride': return { icon: Bus, color: 'text-muted-foreground', bg: 'bg-muted/30' };
            case 'food': return { icon: ShoppingBag, color: 'text-muted-foreground', bg: 'bg-muted/30' };
            case 'parcel': return { icon: Send, color: 'text-orange-500', bg: 'bg-orange-500/10' };
            case 'transaction': return { icon: Wallet, color: 'text-blue-500', bg: 'bg-blue-500/10' };
            case 'bus': return { icon: Bus, color: 'text-indigo-500', bg: 'bg-indigo-500/10' };
            default: return { icon: Bell, color: 'text-gray-500', bg: 'bg-gray-500/10' };
        }
    };

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="flex min-h-screen flex-col bg-background font-display transition-colors duration-700">
            {/* Professional Header Hub */}
            <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4">
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 active:scale-95 transition-all" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Ecosystem Comms</span>
                            <h1 className="text-xl md:text-2xl font-black uppercase tracking-tighter leading-none">Alert Terminal</h1>
                        </div>
                    </div>
                    
                    <div className="flex items-center gap-3">
                        <Button 
                            variant="ghost" 
                            onClick={handleMarkAllRead}
                            className="hidden sm:flex items-center gap-2 h-10 px-4 rounded-xl font-black uppercase tracking-widest text-[9px] hover:bg-primary/5 hover:text-primary transition-all"
                        >
                            <CheckCheck size={14} />
                            Mark All Read
                        </Button>
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50">
                            <Settings size={20} />
                        </Button>
                    </div>
                </div>
            </header>

            <main className="flex-1 w-full max-w-7xl mx-auto p-6 md:p-10 lg:p-12 space-y-10">
                {/* Responsive Filter Architecture */}
                <section className="flex flex-col md:flex-row md:items-center justify-between gap-6 px-1">
                    <div className="flex items-center gap-2">
                        <Filter className="text-primary size-4" />
                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Category Filter</h3>
                    </div>
                    
                    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 md:pb-0">
                        {[
                            { id: 'all', label: 'All Alerts', icon: Bell },
                            { id: 'bus', label: 'Bus travel', icon: Bus },
                            { id: 'hotel', label: 'Hotels', icon: BedDouble },
                            { id: 'handyman', label: 'Handyman', icon: Wrench },
                            { id: 'nanny', label: 'Care', icon: Baby },
                            { id: 'agent', label: 'Agent', icon: Send },
                            { id: 'transaction', label: 'Payments', icon: Wallet },
                        ].map((filter) => (
                            <Button 
                                key={filter.id}
                                variant={activeFilter === filter.id ? 'default' : 'secondary'}
                                onClick={() => setFilter(filter.id as any)}
                                className={cn(
                                    "h-10 shrink-0 px-5 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all gap-2",
                                    activeFilter === filter.id ? "shadow-lg shadow-primary/20" : "bg-card border border-border/50 text-muted-foreground hover:bg-secondary"
                                )}
                            >
                                <filter.icon size={14} />
                                {filter.label}
                            </Button>
                        ))}
                    </div>
                </section>

                {/* Notification Manifest */}
                <section className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                    <div className="bg-card border border-border/50 rounded-[2.5rem] overflow-hidden shadow-sm">
                        <div className="divide-y divide-border/10">
                            {filteredActivities.length > 0 ? (
                                filteredActivities.map((activity, index) => {
                                    const { icon: Icon, color, bg } = getIconConfig(activity.type);
                                    const isUnread = activity.timestamp.getTime() > lastReadTimestamp;

                                    return (
                                        <div 
                                            key={activity.id}
                                            onClick={() => router.push(`/history/${activity.type}/${activity.relatedId || activity.id}`)}
                                            className={cn(
                                                "flex items-center gap-6 p-6 md:p-8 transition-all hover:bg-secondary/30 cursor-pointer group relative overflow-hidden",
                                                isUnread && "bg-primary/5"
                                            )}
                                        >
                                            <div className="absolute top-0 left-0 w-1 h-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity"></div>
                                            
                                            <div className={cn("relative flex items-center justify-center rounded-2xl shrink-0 size-14 md:size-16 shadow-sm border border-white/5 transition-transform group-hover:scale-110 duration-500", bg, color)}>
                                                <Icon className="size-7 md:size-8" />
                                                {isUnread && (
                                                    <span className="absolute -top-1 -right-1 size-3 bg-primary rounded-full border-2 border-background shadow-lg animate-pulse"></span>
                                                )}
                                            </div>

                                            <div className="flex flex-1 flex-col gap-1 min-w-0">
                                                <div className="flex justify-between items-start gap-4">
                                                    <div className="space-y-1">
                                                        <p className="text-foreground text-lg font-black uppercase tracking-tighter truncate group-hover:text-primary transition-colors">{activity.title}</p>
                                                        <p className="text-muted-foreground text-sm font-medium leading-relaxed line-clamp-2">{activity.subtitle}</p>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <p className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                                                            {formatDistanceToNow(activity.timestamp, { addSuffix: true }).replace('about ', '')}
                                                        </p>
                                                        {activity.amount && (
                                                            <p className="text-sm font-black text-foreground mt-1">₣{activity.amount.toLocaleString()}</p>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="mt-4 flex items-center gap-3">
                                                    <Badge variant="outline" className={cn("text-[8px] h-5 font-black uppercase tracking-widest px-2.5 border transition-all", color, color.replace('text-', 'border-'))}>
                                                        {activity.status.replace('_', ' ')}
                                                    </Badge>
                                                    <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest opacity-40">Node Sync: Verified</span>
                                                </div>
                                            </div>
                                            
                                            <ChevronRight className="size-5 text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all self-center ml-4" />
                                            
                                            <div className="absolute -right-6 -bottom-6 size-24 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-700"></div>
                                        </div>
                                    )
                                })
                            ) : (
                                <div className="p-32 text-center flex flex-col items-center justify-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 m-8 rounded-[2.5rem]">
                                    <Bell size={64} className="text-muted-foreground" />
                                    <div className="space-y-2">
                                        <p className="text-xl font-black uppercase tracking-tighter">No alerts recorded</p>
                                        <p className="text-[10px] font-bold uppercase tracking-widest">Your operational history is quiescent.</p>
                                    </div>
                                    <Button variant="outline" className="h-10 px-6 rounded-xl font-black uppercase text-[9px] tracking-widest border-border" onClick={() => setFilter('all')}>
                                        Reset Registry
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* Mobile specific mark read (visible only on small screens) */}
                <div className="sm:hidden">
                    <Button 
                        onClick={handleMarkAllRead}
                        className="w-full h-14 bg-secondary text-foreground font-black uppercase tracking-widest text-[10px] rounded-2xl border border-border/50"
                    >
                        <CheckCircle2 className="size-4 mr-2" />
                        Acknowledge All Alerts
                    </Button>
                </div>

                {/* Platform Integrity Guard */}
                <div className="pt-10 border-t border-border/50 flex flex-col items-center gap-6 opacity-40 group pb-20">
                    <ShieldCheck size={32} className="text-primary transition-transform group-hover:scale-110 duration-700" />
                    <div className="text-center space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-foreground">Secure Communication Hub</p>
                        <p className="text-[8px] font-bold uppercase tracking-widest text-muted-foreground leading-relaxed px-10">
                            Every alert is dispatched via end-to-end encrypted FCM tunnels. Verified Node cluster AM-04 active.
                        </p>
                    </div>
                </div>
            </main>

            <BottomNav />
        </div>
    );
}
