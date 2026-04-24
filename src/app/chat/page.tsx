'use client';

/**
 * @fileOverview EataLyft — Chat Inbox
 *
 * Lists all active conversations for the current user.
 * Real-time via Firestore onSnapshot. Shows unread badge, last message,
 * participant info, and service type.
 */

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import {
  useChatInbox,
  getServiceLabel,
  getServiceColor,
  type ConversationPreview,
} from '@/hooks/use-chat-inbox';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import {
  MessageSquare, Search, Car, Package, Utensils,
  Wrench, Baby, ChevronRight, Wifi, WifiOff, ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

// ─── Service Icon Map ─────────────────────────────────────────────────────────

const SERVICE_ICONS: Record<string, React.ElementType> = {
  Ride:     Car,
  Parcel:   Package,
  Food:     Utensils,
  FixHub:   Wrench,
  LyftCare: Baby,
  Direct:   MessageSquare,
};

// ─── Conversation Item ────────────────────────────────────────────────────────

function ConversationItem({ conv, myUid }: { conv: ConversationPreview; myUid: string }) {
  const router = useRouter();
  const other = conv.participants.find(id => id !== myUid);
  const otherData = other ? conv.participantsData?.[other] : null;
  const unread = conv.unreadCounts?.[myUid] ?? 0;
  const serviceLabel = getServiceLabel(conv);
  const serviceColor = getServiceColor(conv);
  const Icon = SERVICE_ICONS[serviceLabel] ?? MessageSquare;

  const timeAgo = useMemo(() => {
    const ts = conv.lastMessage?.timestamp || conv.updatedAt;
    if (!ts) return '';
    try {
      const date = ts?.toDate ? ts.toDate() : new Date(ts);
      return formatDistanceToNow(date, { addSuffix: false });
    } catch {
      return '';
    }
  }, [conv.lastMessage?.timestamp, conv.updatedAt]);

  const lastText = conv.lastMessage?.text ?? 'Tap to open chat';
  const isMine   = conv.lastMessage?.senderId === myUid;

  return (
    <button
      onClick={() => router.push(`/chat/${conv.id}`)}
      className={cn(
        'w-full flex items-center gap-4 p-4 rounded-2xl transition-all duration-200 text-left',
        'hover:bg-secondary/60 active:scale-[0.98] active:bg-secondary/80',
        unread > 0 ? 'bg-primary/5 border border-primary/10' : 'bg-secondary/30 border border-transparent'
      )}
    >
      {/* Avatar */}
      <div className="relative shrink-0">
        <Avatar className="size-14 border-2 border-border/20 shadow-sm">
          <AvatarImage src={otherData?.avatarUrl} className="object-cover" />
          <AvatarFallback className={cn('font-black text-sm', unread > 0 ? 'bg-primary/10 text-primary' : 'bg-secondary text-muted-foreground')}>
            {otherData?.name?.[0] ?? '?'}
          </AvatarFallback>
        </Avatar>
        <div className={cn(
          'absolute -bottom-0.5 -right-0.5 size-4 rounded-full border-2 border-background flex items-center justify-center',
          'bg-gray-300'
        )} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className={cn('font-black text-sm uppercase tracking-tight truncate', unread > 0 ? 'text-foreground' : 'text-foreground/80')}>
            {otherData?.name ?? 'EataLyft User'}
          </h3>
          <span className="text-[9px] font-bold text-muted-foreground shrink-0 uppercase tracking-wider">{timeAgo}</span>
        </div>

        <div className="flex items-center gap-2 mb-1.5">
          <span className={cn('text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full', serviceColor)}>
            <Icon className="inline size-2.5 mr-0.5 -mt-px" />
            {serviceLabel}
          </span>
          {otherData?.role && (
            <span className="text-[9px] font-bold text-muted-foreground uppercase opacity-60 truncate">
              {otherData.role.replace('_', ' ')}
            </span>
          )}
        </div>

        <p className={cn('text-xs truncate font-medium', unread > 0 ? 'text-foreground' : 'text-muted-foreground')}>
          {isMine && <span className="text-muted-foreground opacity-60">You: </span>}
          {lastText}
        </p>
      </div>

      {/* Unread badge / chevron */}
      <div className="shrink-0 flex flex-col items-end gap-2">
        {unread > 0 ? (
          <span className="size-6 rounded-full bg-primary text-white text-[10px] font-black flex items-center justify-center shadow-sm shadow-primary/30">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : (
          <ChevronRight size={16} className="text-muted-foreground opacity-30" />
        )}
      </div>
    </button>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyInbox({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
      <div className="size-20 rounded-[2rem] bg-secondary flex items-center justify-center">
        <MessageSquare className="size-9 text-muted-foreground opacity-40" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-lg font-black uppercase tracking-tight">
          {query ? 'No results' : 'No conversations yet'}
        </h3>
        <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest leading-relaxed opacity-60">
          {query
            ? `No chats matching "${query}"`
            : 'Chats open automatically when a mission is accepted'}
        </p>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ChatInboxPage() {
  const { user } = useUser();
  const router = useRouter();
  const { conversations, isLoading } = useChatInbox();
  const [searchQuery, setSearchQuery] = useState('');
  useOnlineStatus();

  const totalUnread = useMemo(() => {
    if (!user?.uid) return 0;
    return conversations.reduce((n, c) => n + (c.unreadCounts?.[user.uid] ?? 0), 0);
  }, [conversations, user?.uid]);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase();
    return conversations.filter(conv => {
      const other = conv.participants.find(id => id !== user?.uid);
      const name = other ? conv.participantsData?.[other]?.name?.toLowerCase() ?? '' : '';
      const label = getServiceLabel(conv).toLowerCase();
      const text  = (conv.lastMessage?.text ?? '').toLowerCase();
      return name.includes(q) || label.includes(q) || text.includes(q);
    });
  }, [conversations, searchQuery, user?.uid]);

  if (!user || isLoading) return <LoadingSpinner />;

  return (
    <div className="min-h-screen bg-background font-display text-foreground flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-background/90 backdrop-blur-xl border-b border-border/30 px-5 pt-12 pb-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full size-9 bg-secondary/50 active:scale-90 transition-all"
              onClick={() => router.back()}
            >
              <ArrowLeft size={18} className="text-primary" />
            </Button>
            <div>
              <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Messages</h1>
              {totalUnread > 0 && (
                <p className="text-[9px] font-black text-primary uppercase tracking-widest mt-0.5">
                  {totalUnread} unread
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="size-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Live</span>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="h-11 pl-11 rounded-2xl bg-secondary/50 border-none text-sm font-medium focus-visible:ring-1 focus-visible:ring-primary/20"
          />
        </div>
      </header>

      {/* Stats Row */}
      {conversations.length > 0 && (
        <div className="px-5 py-3 flex items-center gap-4 border-b border-border/20">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-foreground">{conversations.length}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Threads</span>
          </div>
          <div className="w-px h-4 bg-border/50" />
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-primary">{totalUnread}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Unread</span>
          </div>
        </div>
      )}

      {/* Conversation List */}
      <main className="flex-1 px-4 py-4 space-y-2 overflow-y-auto">
        {filtered.length === 0 ? (
          <EmptyInbox query={searchQuery} />
        ) : (
          filtered.map(conv => (
            <ConversationItem key={conv.id} conv={conv} myUid={user.uid} />
          ))
        )}
      </main>
    </div>
  );
}
