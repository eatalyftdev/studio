'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useAdminActivities, type ActivityItem } from '@/hooks/use-admin-activities';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';
import { 
    Bell, 
    Search, 
    CheckCheck, 
    Car, 
    Utensils, 
    Package, 
    UserPlus, 
    Wallet, 
    ChevronRight,
    ArrowLeft,
    Zap,
    Users,
    Globe,
    Send,
    Wifi,
    WifiOff,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useSocket } from '@/hooks/use-socket';
import { useToast } from '@/hooks/use-toast';

type BroadcastTarget =
    | 'all'
    | 'user'
    | 'driver'
    | 'agent'
    | 'vendor'
    | 'handyman'
    | 'nanny'
    | 'agency'
    | 'dispatch';

const ROLE_LABELS: Record<BroadcastTarget, string> = {
    all: 'Everyone',
    user: 'Passengers',
    driver: 'Drivers',
    agent: 'Delivery Agents',
    vendor: 'Vendors',
    handyman: 'Handymen',
    nanny: 'Nannies',
    agency: 'Agencies',
    dispatch: 'Dispatch',
};

export default function AdminNotificationsPage() {
    const { activities, isLoading } = useAdminActivities(50);
    const [searchQuery, setSearchQuery] = useState('');
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
    const router = useRouter();
    const { toast } = useToast();

    // WebSocket broadcast state
    const { isConnected, sendRoleNotification, broadcastAll } = useSocket();
    const [broadcastTarget, setBroadcastTarget] = useState<BroadcastTarget>('all');
    const [broadcastTitle, setBroadcastTitle] = useState('');
    const [broadcastBody, setBroadcastBody] = useState('');
    const [broadcastUrl, setBroadcastUrl] = useState('');
    const [isSending, setIsSending] = useState(false);

    useEffect(() => {
        const stored = localStorage.getItem('admin_last_read_activity') || '0';
        setLastReadTimestamp(parseInt(stored));
    }, []);

    const handleMarkAllRead = () => {
        if (activities.length > 0) {
            const now = Date.now();
            localStorage.setItem('admin_last_read_activity', now.toString());
            setLastReadTimestamp(now);
        }
    };

    const handleBroadcast = async () => {
        if (!broadcastTitle.trim() || !broadcastBody.trim()) {
            toast({ title: 'Missing fields', description: 'Title and body are required.', variant: 'destructive' });
            return;
        }
        setIsSending(true);
        const message = {
            title: broadcastTitle.trim(),
            body: broadcastBody.trim(),
            url: broadcastUrl.trim() || undefined,
        };
        try {
            if (broadcastTarget === 'all') {
                broadcastAll(message);
            } else {
                sendRoleNotification(broadcastTarget, message);
            }
            toast({
                title: 'Notification Sent',
                description: `Broadcast delivered to: ${ROLE_LABELS[broadcastTarget]}`,
            });
            setBroadcastTitle('');
            setBroadcastBody('');
            setBroadcastUrl('');
        } catch (err) {
            toast({ title: 'Send Failed', description: 'Could not broadcast notification.', variant: 'destructive' });
        } finally {
            setIsSending(false);
        }
    };

    const filteredActivities = useMemo(() => {
        const query = (searchQuery || '').toLowerCase();
        return activities.filter(a => {
            if (!a) return false;
            const title = (a.title || '').toLowerCase();
            const subtitle = (a.subtitle || '').toLowerCase();
            const status = (a.status || '').toLowerCase();
            return title.includes(query) || subtitle.includes(query) || status.includes(query);
        });
    }, [activities, searchQuery]);

    const getIcon = (type: string) => {
        switch (type) {
            case 'signup': return { icon: UserPlus, color: 'text-blue-500', bg: 'bg-blue-500/10' };
            case 'ride': return { icon: Car, color: 'text-primary', bg: 'bg-primary/10' };
            case 'parcel': return { icon: Package, color: 'text-orange-500', bg: 'bg-orange-500/10' };
            case 'food': return { icon: Utensils, color: 'text-emerald-500', bg: 'bg-emerald-500/10' };
            case 'transaction': return { icon: Wallet, color: 'text-green-500', bg: 'bg-green-500/10' };
            default: return { icon: Bell, color: 'text-gray-500', bg: 'bg-gray-500/10' };
        }
    };

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex items-center gap-4">
                    <Button variant="outline" size="icon" className="rounded-full h-10 w-10" onClick={() => router.back()}>
                        <ArrowLeft size={18} />
                    </Button>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Alert Hub</h2>
                        <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Ecosystem Operational Ledger</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className={cn(
                        "flex items-center gap-2 px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-widest",
                        isConnected
                            ? "border-green-500/30 bg-green-500/10 text-green-600"
                            : "border-destructive/30 bg-destructive/10 text-destructive"
                    )}>
                        {isConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
                        {isConnected ? 'Live' : 'Offline'}
                    </div>
                    <Button
                        variant="outline"
                        onClick={handleMarkAllRead}
                        className="h-11 px-6 rounded-xl font-black uppercase tracking-widest text-[10px] gap-2 border-primary/10 hover:bg-primary hover:text-white transition-all shadow-sm"
                    >
                        <CheckCheck size={14} />
                        Mark All Read
                    </Button>
                </div>
            </div>

            {/* Unified notify section (Phases 1–6) */}
            <div className="flex flex-wrap gap-2">
                {[
                    { href: '/admin/notify/settings', label: 'Settings + Routing' },
                    { href: '/admin/notify/templates', label: 'Templates EN/FR' },
                    { href: '/admin/notify/sounds', label: 'Sound Library' },
                    { href: '/admin/notify/broadcast', label: 'Broadcast + Test' },
                    { href: '/admin/notifications', label: 'Delivery Logs' },
                ].map((l) => (
                    <Button key={l.href} variant="outline" size="sm" asChild className="h-10 rounded-xl text-[10px] font-black uppercase tracking-widest">
                        <a href={l.href}>{l.label}</a>
                    </Button>
                ))}
            </div>

            {/* Push Notification Broadcast Panel */}
            <Card className="border border-primary/10 shadow-md overflow-hidden bg-card">
                <CardHeader className="bg-primary/5 border-b border-primary/10 pb-5">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center">
                            <Zap size={18} className="text-primary" />
                        </div>
                        <div>
                            <CardTitle className="text-base font-black uppercase tracking-tighter">Live Broadcast Engine</CardTitle>
                            <CardDescription className="text-[11px] uppercase tracking-widest font-bold mt-0.5">
                                Send real-time push notifications to any role
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="pt-6 space-y-5">
                    {/* Target Role Selector */}
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">Target Audience</p>
                        <div className="flex flex-wrap gap-2">
                            {(Object.entries(ROLE_LABELS) as [BroadcastTarget, string][]).map(([key, label]) => (
                                <button
                                    key={key}
                                    onClick={() => setBroadcastTarget(key)}
                                    className={cn(
                                        "px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all",
                                        broadcastTarget === key
                                            ? "bg-primary text-white border-primary shadow-md"
                                            : "bg-secondary/50 text-muted-foreground border-border/50 hover:border-primary/30 hover:bg-primary/5"
                                    )}
                                >
                                    {key === 'all' && <Globe size={10} className="inline mr-1.5 -mt-0.5" />}
                                    {key !== 'all' && <Users size={10} className="inline mr-1.5 -mt-0.5" />}
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Title & Body */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Notification Title</label>
                            <Input
                                placeholder="e.g. New Feature Available"
                                value={broadcastTitle}
                                onChange={(e) => setBroadcastTitle(e.target.value)}
                                className="h-11 rounded-xl border-border/50 font-medium text-sm focus-visible:ring-primary/20"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Deep Link URL (optional)</label>
                            <Input
                                placeholder="e.g. /dashboard"
                                value={broadcastUrl}
                                onChange={(e) => setBroadcastUrl(e.target.value)}
                                className="h-11 rounded-xl border-border/50 font-medium text-sm focus-visible:ring-primary/20"
                            />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Message Body</label>
                        <Textarea
                            placeholder="Enter the notification message..."
                            value={broadcastBody}
                            onChange={(e) => setBroadcastBody(e.target.value)}
                            className="rounded-xl border-border/50 font-medium text-sm min-h-[90px] resize-none focus-visible:ring-primary/20"
                        />
                    </div>

                    <Button
                        onClick={handleBroadcast}
                        disabled={isSending || !isConnected || !broadcastTitle.trim() || !broadcastBody.trim()}
                        className="h-12 px-8 rounded-xl font-black uppercase tracking-widest text-[11px] gap-2 bg-primary hover:bg-primary/90 shadow-md disabled:opacity-40"
                    >
                        <Send size={14} />
                        {isSending ? 'Sending...' : `Send to ${ROLE_LABELS[broadcastTarget]}`}
                    </Button>
                    {!isConnected && (
                        <p className="text-[10px] text-destructive font-bold uppercase tracking-widest">
                            WebSocket offline — broadcast unavailable
                        </p>
                    )}
                </CardContent>
            </Card>

            {/* Activity Feed */}
            <Card className="border-none shadow-sm overflow-hidden bg-card">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="relative group max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input
                            className="bg-background border-border/50 pl-10 rounded-xl h-11 text-sm font-bold focus-visible:ring-primary/20"
                            placeholder="Search events, IDs, or status..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="flex flex-col">
                        {filteredActivities.length > 0 ? (
                            filteredActivities.map((activity, index) => {
                                const { icon: Icon, color, bg } = getIcon(activity.type);
                                const isUnread = activity.timestamp.getTime() > lastReadTimestamp;

                                return (
                                    <div
                                        key={`${activity.type}-${activity.id}`}
                                        className={cn(
                                            "flex items-center gap-6 px-6 py-5 transition-all hover:bg-secondary/20 cursor-pointer group",
                                            index !== filteredActivities.length - 1 && "border-b border-border/50",
                                            isUnread && "bg-primary/5"
                                        )}
                                    >
                                        <div className={cn("size-14 rounded-2xl flex items-center justify-center shrink-0 shadow-md transition-transform group-hover:scale-110 border border-white/5", bg, color)}>
                                            <Icon className="size-7" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex justify-between items-baseline mb-1">
                                                <div className="flex items-center gap-3">
                                                    <h4 className="text-base font-black uppercase tracking-tighter text-foreground">{activity.title}</h4>
                                                    {isUnread && <div className="size-2 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(242,13,13,0.6)]"></div>}
                                                </div>
                                                <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest opacity-60">
                                                    {format(activity.timestamp, 'MMM d, yyyy • p')}
                                                </span>
                                            </div>
                                            <p className="text-sm text-muted-foreground font-medium leading-relaxed">{activity.subtitle}</p>
                                            <div className="mt-3 flex items-center gap-4">
                                                <Badge variant="outline" className={cn("text-[9px] h-5 font-black uppercase tracking-widest px-2 rounded-md border", color, color.replace('text-', 'border-'))}>
                                                    {(activity.status || 'LOGGED').replace('_', ' ')}
                                                </Badge>
                                                {activity.amount && (
                                                    <span className="text-xs font-black text-primary uppercase tracking-widest">
                                                        Value: ₣{activity.amount.toLocaleString()}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <ChevronRight className="size-5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all group-hover:translate-x-1" />
                                    </div>
                                );
                            })
                        ) : (
                            <div className="p-32 text-center flex flex-col items-center gap-4 opacity-30 grayscale">
                                <Bell size={64} />
                                <p className="text-xl font-black uppercase tracking-[0.3em]">No alerts recorded</p>
                                <p className="text-sm font-medium">Try broadening your search parameters.</p>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
