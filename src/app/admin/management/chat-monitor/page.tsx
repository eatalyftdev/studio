'use client';

/**
 * @fileOverview EataLyft — Admin Chat Monitor
 *
 * Super-admin oversight panel for all platform conversations.
 * Real-time view of all chats with search, filter, and direct jump-in.
 */

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, where } from 'firebase/firestore';
import { useAdmin } from '@/hooks/use-admin';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import {
  MessageSquare, Search, Car, Package, Utensils, Wrench, Baby,
  Activity, Users, Eye, TrendingUp, Filter, ChevronRight,
} from 'lucide-react';
import { getServiceLabel, getServiceColor, type ConversationPreview } from '@/hooks/use-chat-inbox';

// ─── Service Icons ────────────────────────────────────────────────────────────

const SERVICE_ICONS: Record<string, React.ElementType> = {
  Ride:     Car,
  Parcel:   Package,
  Food:     Utensils,
  FixHub:   Wrench,
  LyftCare: Baby,
  Direct:   MessageSquare,
};

type ServiceFilter = 'all' | 'ride' | 'food' | 'parcel' | 'handyman' | 'nanny' | 'direct';

const FILTERS: { label: string; value: ServiceFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Rides', value: 'ride' },
  { label: 'Food', value: 'food' },
  { label: 'Parcels', value: 'parcel' },
  { label: 'FixHub', value: 'handyman' },
  { label: 'LyftCare', value: 'nanny' },
  { label: 'Direct', value: 'direct' },
];

function matchesFilter(conv: ConversationPreview, filter: ServiceFilter): boolean {
  if (filter === 'all')      return true;
  if (filter === 'ride')     return !!conv.rideId;
  if (filter === 'food')     return !!conv.foodOrderId;
  if (filter === 'parcel')   return !!conv.parcelId;
  if (filter === 'handyman') return !!conv.handymanJobId;
  if (filter === 'nanny')    return !!conv.nannyJobId;
  if (filter === 'direct')   return !conv.rideId && !conv.foodOrderId && !conv.parcelId && !conv.handymanJobId && !conv.nannyJobId;
  return true;
}

// ─── Chat Row ─────────────────────────────────────────────────────────────────

function ChatRow({ conv }: { conv: ConversationPreview }) {
  const router = useRouter();
  const serviceLabel = getServiceLabel(conv);
  const serviceColor = getServiceColor(conv);
  const Icon = SERVICE_ICONS[serviceLabel] ?? MessageSquare;

  const totalUnread = Object.values(conv.unreadCounts ?? {}).reduce((n, v) => n + v, 0);

  const timeAgo = useMemo(() => {
    const ts = conv.lastMessage?.timestamp || conv.updatedAt;
    if (!ts) return '';
    try {
      const date = ts?.toDate ? ts.toDate() : new Date(ts);
      return formatDistanceToNow(date, { addSuffix: true });
    } catch { return ''; }
  }, [conv.lastMessage?.timestamp, conv.updatedAt]);

  const participantList = Object.values(conv.participantsData ?? {})
    .map(p => p.name)
    .filter(Boolean)
    .join(' · ');

  return (
    <Card
      className="border-none shadow-sm bg-card rounded-2xl cursor-pointer hover:shadow-md transition-all duration-200 active:scale-[0.99]"
      onClick={() => router.push(`/chat/${conv.id}`)}
    >
      <CardContent className="p-4 flex items-center gap-4">
        {/* Service Icon */}
        <div className={cn('size-12 rounded-2xl flex items-center justify-center shrink-0', serviceColor.split(' ')[0])}>
          <Icon className={cn('size-5', serviceColor.split(' ')[1])} />
        </div>

        {/* Participants */}
        <div className="flex -space-x-2 shrink-0">
          {Object.entries(conv.participantsData ?? {}).slice(0, 3).map(([uid, p]) => (
            <Avatar key={uid} className="size-9 border-2 border-background shadow-sm">
              <AvatarImage src={p.avatarUrl} className="object-cover" />
              <AvatarFallback className="text-[10px] font-black bg-secondary">{p.name?.[0] ?? '?'}</AvatarFallback>
            </Avatar>
          ))}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className={cn('text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full', serviceColor)}>
              {serviceLabel}
            </span>
            {totalUnread > 0 && (
              <Badge className="h-4 px-1.5 text-[9px] font-black bg-primary text-white border-none">
                {totalUnread} unread
              </Badge>
            )}
          </div>
          <p className="text-xs font-bold text-foreground truncate">{participantList}</p>
          <p className="text-[10px] text-muted-foreground truncate font-medium mt-0.5 opacity-70">
            {conv.lastMessage?.text ?? 'No messages yet'}
          </p>
        </div>

        {/* Meta */}
        <div className="shrink-0 flex flex-col items-end gap-1.5">
          <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">{timeAgo}</span>
          <span className="text-[8px] font-mono text-muted-foreground opacity-40 uppercase">
            {conv.id.slice(0, 8)}
          </span>
          <ChevronRight size={14} className="text-muted-foreground opacity-30" />
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ChatMonitorPage() {
  const { isAdmin } = useAdmin();
  const firestore = useFirestore();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ServiceFilter>('all');

  const chatsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'chats'),
      orderBy('updatedAt', 'desc'),
      limit(200)
    );
  }, [firestore]);

  const { data: allConversations, isLoading } = useCollection<ConversationPreview>(chatsQuery);
  const conversations = allConversations ?? [];

  const filtered = useMemo(() => {
    let result = conversations.filter(c => matchesFilter(c, activeFilter));
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(conv => {
        const names = Object.values(conv.participantsData ?? {}).map(p => p.name?.toLowerCase() ?? '').join(' ');
        const label = getServiceLabel(conv).toLowerCase();
        const text  = (conv.lastMessage?.text ?? '').toLowerCase();
        return names.includes(q) || label.includes(q) || text.includes(q);
      });
    }
    return result;
  }, [conversations, activeFilter, searchQuery]);

  const totalUnread = useMemo(() =>
    conversations.reduce((n, c) => n + Object.values(c.unreadCounts ?? {}).reduce((a, v) => a + v, 0), 0),
    [conversations]
  );

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Chat Monitor</h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">
            Real-time oversight of all platform conversations
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="size-2 rounded-full bg-green-500 animate-pulse" />
          <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Live Feed</span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Threads', value: conversations.length, icon: MessageSquare, color: 'text-blue-600', bg: 'bg-blue-500/10' },
          { label: 'Active Now', value: conversations.filter(c => { const ts = c.updatedAt; if (!ts) return false; try { const d = ts.toDate ? ts.toDate() : new Date(ts); return (Date.now() - d.getTime()) < 5 * 60 * 1000; } catch { return false; } }).length, icon: Activity, color: 'text-green-600', bg: 'bg-green-500/10' },
          { label: 'Unread Total', value: totalUnread, icon: TrendingUp, color: 'text-primary', bg: 'bg-primary/10' },
          { label: 'This Filter', value: filtered.length, icon: Filter, color: 'text-purple-600', bg: 'bg-purple-500/10' },
        ].map(({ label, value, icon: Icon, color, bg }) => (
          <Card key={label} className="border-none shadow-sm bg-card rounded-2xl">
            <CardContent className="p-4 flex items-center gap-3">
              <div className={cn('size-10 rounded-xl flex items-center justify-center', bg)}>
                <Icon size={18} className={color} />
              </div>
              <div>
                <p className="text-xl font-black text-foreground">{value}</p>
                <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Search + Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by name, service, or message..."
            className="h-11 pl-11 rounded-2xl bg-secondary/50 border-none text-sm font-medium focus-visible:ring-1 focus-visible:ring-primary/20"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {FILTERS.map(f => (
            <button
              key={f.value}
              onClick={() => setActiveFilter(f.value)}
              className={cn(
                'shrink-0 h-8 px-4 rounded-full text-[9px] font-black uppercase tracking-widest transition-all',
                activeFilter === f.value
                  ? 'bg-primary text-white shadow-sm shadow-primary/20'
                  : 'bg-secondary/60 text-muted-foreground hover:bg-secondary'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card className="border-none shadow-sm bg-card rounded-2xl">
            <CardContent className="p-12 flex flex-col items-center gap-4 text-center">
              <div className="size-16 rounded-2xl bg-secondary flex items-center justify-center">
                <MessageSquare className="size-7 text-muted-foreground opacity-40" />
              </div>
              <div>
                <p className="font-black uppercase tracking-tight">No conversations found</p>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest opacity-60 mt-1">
                  {searchQuery ? `No results for "${searchQuery}"` : 'Chats will appear here as they are created'}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          filtered.map(conv => <ChatRow key={conv.id} conv={conv} />)
        )}
      </div>
    </div>
  );
}
