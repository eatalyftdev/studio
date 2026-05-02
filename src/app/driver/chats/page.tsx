'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Search, MessageSquare, Car, Package, Utensils, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';

type ChatParticipant = {
  name: string;
  avatarUrl?: string;
  role?: string;
};

type ChatSession = {
  id: string;
  participants: string[];
  participantsData: { [uid: string]: ChatParticipant };
  lastMessage?: { text: string; timestamp: any; senderId: string };
  rideId?: string;
  parcelId?: string;
  foodOrderId?: string;
  category?: string;
  createdAt: any;
  updatedAt: any;
  unreadCounts?: { [uid: string]: number };
};

function getServiceLabel(chat: ChatSession): string {
  if (chat.rideId) return 'Ride';
  if (chat.parcelId) return 'Parcel';
  if (chat.foodOrderId) return 'Food';
  return 'Mission';
}

function getServiceIcon(chat: ChatSession) {
  if (chat.rideId) return Car;
  if (chat.parcelId) return Package;
  if (chat.foodOrderId) return Utensils;
  return Car;
}

function getServiceColor(chat: ChatSession): string {
  if (chat.rideId) return 'bg-blue-500/10 text-blue-500';
  if (chat.parcelId) return 'bg-orange-500/10 text-orange-500';
  if (chat.foodOrderId) return 'bg-emerald-500/10 text-emerald-500';
  return 'bg-primary/10 text-primary';
}

const ConversationItem = ({ chat, currentUserId }: { chat: ChatSession; currentUserId: string }) => {
  const router = useRouter();
  const clientEntry = Object.entries(chat.participantsData || {}).find(([uid]) => uid !== currentUserId);
  const client = clientEntry ? clientEntry[1] : { name: 'Rider', avatarUrl: '' };
  const unread = chat.unreadCounts?.[currentUserId] ?? 0;
  const ServiceIcon = getServiceIcon(chat);
  const serviceLabel = getServiceLabel(chat);
  const serviceColor = getServiceColor(chat);

  const lastMsgTime = chat.lastMessage?.timestamp?.toDate
    ? formatDistanceToNow(chat.lastMessage.timestamp.toDate(), { addSuffix: false }).replace('about ', '')
    : 'now';

  const refId = (chat.rideId || chat.parcelId || chat.foodOrderId || chat.id).substring(0, 6).toUpperCase();

  return (
    <div
      onClick={() => router.push(`/chat/${chat.id}`)}
      className={cn(
        'flex gap-4 p-4 rounded-[2rem] transition-all duration-300 cursor-pointer group active:scale-[0.98]',
        unread > 0 ? 'bg-primary/5 border border-primary/10' : 'hover:bg-secondary/50 border border-transparent'
      )}
    >
      <div className="relative shrink-0">
        <Avatar className="size-14 border-2 border-border/50 group-hover:border-primary/30 transition-all shadow-sm">
          <AvatarImage src={client.avatarUrl} className="object-cover" />
          <AvatarFallback className="font-black bg-secondary text-primary uppercase">{client.name[0]}</AvatarFallback>
        </Avatar>
        <div className="absolute bottom-0.5 right-0.5 size-3.5 bg-green-500 border-2 border-background rounded-full shadow-sm" />
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <div className="flex justify-between items-baseline mb-1">
          <h3 className={cn('font-black text-base uppercase tracking-tighter truncate pr-2 group-hover:text-primary transition-colors', unread > 0 ? 'text-foreground' : 'text-foreground/80')}>
            {client.name}
          </h3>
          <span className={cn('text-[10px] font-black uppercase tracking-widest whitespace-nowrap', unread > 0 ? 'text-primary' : 'text-muted-foreground opacity-40')}>
            {lastMsgTime}
          </span>
        </div>

        <div className="flex items-center gap-2 mb-2">
          <Badge variant="outline" className={cn('text-[8px] font-black uppercase tracking-widest h-4 px-1.5 border-0', serviceColor)}>
            <ServiceIcon size={10} className="mr-1" />
            {serviceLabel}
          </Badge>
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter opacity-40 truncate">
            • Ref: #{refId}
          </span>
        </div>

        <p className={cn('text-sm truncate leading-none font-medium', unread > 0 ? 'text-foreground font-black' : 'text-muted-foreground opacity-70')}>
          {chat.lastMessage?.text || 'Mission node established...'}
        </p>
      </div>

      {unread > 0 && (
        <div className="flex flex-col items-center justify-center pl-2 shrink-0">
          <span className="size-6 rounded-full bg-primary text-white text-[10px] font-black flex items-center justify-center shadow-sm shadow-primary/30">
            {unread > 99 ? '99+' : unread}
          </span>
        </div>
      )}
    </div>
  );
};

export default function DriverChatsPage() {
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const theme = localStorage.getItem('theme') || 'dark';
    setIsDark(theme === 'dark');
  }, []);

  const chatsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, 'chats'),
      where('participants', 'array-contains', user.uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
  }, [user, firestore]);

  const { data: allChats, isLoading } = useCollection<ChatSession>(chatsQuery);

  const totalUnread = useMemo(() => {
    if (!user?.uid || !allChats) return 0;
    return allChats.reduce((n, c) => n + (c.unreadCounts?.[user.uid] ?? 0), 0);
  }, [allChats, user?.uid]);

  const filteredChats = useMemo(() => {
    if (!allChats) return [];
    let result = allChats.filter(c => c.id !== '_init');
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(chat => {
        const names = Object.values(chat.participantsData || {}).map(p => p.name.toLowerCase()).join(' ');
        const label = getServiceLabel(chat).toLowerCase();
        const text = (chat.lastMessage?.text ?? '').toLowerCase();
        return names.includes(q) || label.includes(q) || text.includes(q);
      });
    }
    return result;
  }, [allChats, searchQuery]);

  if (isUserLoading || isLoading) return <LoadingSpinner />;
  if (!user) return null;

  return (
    <div className={cn('flex min-h-screen flex-col font-display text-foreground selection:bg-primary selection:text-white animate-in fade-in duration-700', isDark ? 'bg-[#070707]' : 'bg-[#f2f2f2]')}>
      <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50">
        <div className="px-5 pt-12 pb-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="icon" className="rounded-full size-9 bg-secondary/50 active:scale-90" onClick={() => router.back()}>
                <ArrowLeft size={18} className="text-primary" />
              </Button>
              <div>
                <h1 className="text-2xl font-black uppercase tracking-tighter leading-none">Comms</h1>
                {totalUnread > 0 && (
                  <p className="text-[9px] font-black text-primary uppercase tracking-widest mt-0.5">{totalUnread} unread</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="size-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">Live</span>
            </div>
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search riders..."
              className="h-11 pl-10 rounded-2xl bg-secondary/50 border-none text-sm font-medium focus-visible:ring-1 focus-visible:ring-primary/20"
            />
          </div>
        </div>
      </header>

      {filteredChats.length > 0 && (
        <div className="px-5 py-2 flex items-center gap-4 border-b border-border/20">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-foreground">{filteredChats.length}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Threads</span>
          </div>
          <div className="w-px h-4 bg-border/50" />
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-primary">{totalUnread}</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">Unread</span>
          </div>
        </div>
      )}

      <main className="flex-1 px-4 py-4 space-y-2 overflow-y-auto pb-32">
        {filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 px-8 text-center gap-5 opacity-30">
            <div className="size-20 rounded-[2rem] bg-secondary flex items-center justify-center">
              <MessageSquare className="size-9 text-muted-foreground" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-black uppercase tracking-tight">
                {searchQuery ? 'No results' : 'No conversations yet'}
              </h3>
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-widest leading-relaxed opacity-60">
                {searchQuery ? `Nothing matching "${searchQuery}"` : 'Chats open automatically when you accept a mission'}
              </p>
            </div>
          </div>
        ) : (
          filteredChats.map(chat => (
            <ConversationItem key={chat.id} chat={chat} currentUserId={user.uid} />
          ))
        )}
      </main>
    </div>
  );
}
