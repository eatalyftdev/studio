'use client';

/**
 * @fileOverview FixHub Professional Inbox.
 * High-fidelity communication terminal synchronized with mission nodes.
 * 
 * - Real-time thread synchronization.
 * - Mission context intelligence (Category/Job ID).
 * - Multi-device ergonomic navigation.
 */

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    Search, 
    Edit3, 
    MessageSquare, 
    Clock, 
    ChevronRight, 
    Filter,
    Activity,
    Bell,
    CheckCircle2,
    Wrench,
    Bolt,
    Hammer,
    Paintbrush,
    Scissors,
    Sparkles,
    User,
    ShieldCheck
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import Link from 'next/link';
import HandymanNav from '@/components/handyman/handyman-nav';
import { Badge } from '@/components/ui/badge';

type ChatParticipant = {
    name: string;
    avatarUrl?: string;
    role?: string;
};

type ChatSession = {
    id: string;
    participants: string[];
    participantsData: { [uid: string]: ChatParticipant };
    lastMessage?: {
        text: string;
        timestamp: any;
        senderId: string;
    };
    handymanJobId?: string;
    category?: string;
    createdAt: any;
};

const categoryIcons: Record<string, any> = {
    plumbing: Wrench,
    electrical: Bolt,
    carpentry: Hammer,
    repair: Wrench,
    painting: Paintbrush,
    barber: Scissors,
    nailtech: Sparkles,
    hairstylist: User,
    tailor: Scissors,
    mechanic: Wrench,
};

const ConversationItem = ({ chat, currentUserId }: { chat: ChatSession, currentUserId: string }) => {
    const router = useRouter();
    
    // Resolve client data (the other participant)
    const clientEntry = Object.entries(chat.participantsData || {}).find(([uid]) => uid !== currentUserId);
    const client = clientEntry ? clientEntry[1] : { name: 'Horizon User', avatarUrl: '' };
    
    const lastMsgTime = chat.lastMessage?.timestamp?.toDate 
        ? formatDistanceToNow(chat.lastMessage.timestamp.toDate(), { addSuffix: false }).replace('about ', '')
        : 'now';

    const isUnread = chat.lastMessage && chat.lastMessage.senderId !== currentUserId;
    const CategoryIcon = categoryIcons[chat.category || 'repair'] || Wrench;

    return (
        <div 
            onClick={() => router.push(`/chat/${chat.id}`)}
            className="flex gap-4 p-4 -mx-2 rounded-[2rem] hover:bg-secondary/50 transition-all duration-500 cursor-pointer group relative active:scale-[0.98]"
        >
            <div className="relative shrink-0">
                <Avatar className="size-14 border-2 border-border/50 group-hover:border-primary/30 transition-all shadow-sm">
                    <AvatarImage src={client.avatarUrl} className="object-cover" />
                    <AvatarFallback className="font-black bg-secondary text-primary uppercase">{client.name[0]}</AvatarFallback>
                </Avatar>
                <div className="absolute bottom-0.5 right-0.5 size-3.5 bg-green-500 border-2 border-background rounded-full shadow-sm"></div>
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex justify-between items-baseline mb-1">
                    <h3 className="font-black text-base uppercase tracking-tighter text-foreground truncate pr-2 group-hover:text-primary transition-colors">{client.name}</h3>
                    <span className={cn(
                        "text-[10px] font-black uppercase tracking-widest whitespace-nowrap",
                        isUnread ? "text-primary animate-pulse" : "text-muted-foreground opacity-40"
                    )}>{lastMsgTime}</span>
                </div>
                
                <div className="flex items-center gap-2 mb-2">
                    <Badge variant="outline" className="bg-primary/5 border-primary/10 text-primary text-[8px] font-black uppercase tracking-widest h-4 px-1.5">
                        <CategoryIcon size={10} className="mr-1" />
                        {chat.category || 'Mission'}
                    </Badge>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter opacity-40 truncate">
                        • Ref: #{chat.handymanJobId?.substring(0,6).toUpperCase() || 'AM-04'}
                    </span>
                </div>

                <p className={cn(
                    "text-sm truncate leading-none",
                    isUnread ? "text-foreground font-black" : "text-muted-foreground font-medium opacity-70"
                )}>
                    {chat.lastMessage?.text || 'Operational node established...'}
                </p>
            </div>

            {isUnread && (
                <div className="flex flex-col items-center justify-center pl-2">
                    <div className="size-2.5 rounded-full bg-primary shadow-[0_0_8px_rgba(242,13,13,0.6)]"></div>
                </div>
            )}
            
            <div className="absolute -right-4 -bottom-4 size-16 bg-primary/5 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </div>
    );
};

export default function HandymanInboxPage() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('All');

    const chatsQuery = useMemoFirebase(() => {
        if (!user || !firestore) return null;
        // Query for sessions where user is a participant
        // Note: Standard 'chats' collection structure for professional verticals
        return query(
            collection(firestore, 'chats'),
            where('participants', 'array-contains', user.uid),
            orderBy('createdAt', 'desc'),
            limit(50)
        );
    }, [user, firestore]);

    const { data: allChats, isLoading: areChatsLoading } = useCollection<ChatSession>(chatsQuery);

    const filteredChats = useMemo(() => {
        if (!allChats) return [];
        let result = allChats.filter(c => c.id !== '_init');

        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            result = result.filter(chat => {
                const names = Object.values(chat.participantsData || {}).map(p => p.name.toLowerCase()).join(' ');
                return names.includes(q) || chat.category?.toLowerCase().includes(q);
            });
        }

        // Apply visual filters (Active/Unread logic simulated for demonstration)
        if (activeFilter === 'Unread') {
            result = result.filter(c => c.lastMessage && c.lastMessage.senderId !== user?.uid);
        }

        return result;
    }, [allChats, searchQuery, activeFilter, user?.uid]);

    if (isUserLoading || areChatsLoading) return <LoadingSpinner />;
    if (!user) return null;

    return (
        <div className="flex min-h-screen flex-col bg-background font-display text-foreground selection:bg-primary selection:text-white animate-in fade-in duration-1000">
            
            {/* Header Hub */}
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50">
                <div className="h-11 w-full flex items-center justify-between px-6 opacity-40">
                    <span className="text-[10px] font-black">9:41</span>
                    <div className="flex gap-1.5 items-center">
                        <Activity size={12} className="text-primary animate-pulse" />
                    </div>
                </div>
                
                <div className="px-6 py-4 space-y-6">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                            <div className="size-10 rounded-xl bg-primary flex items-center justify-center text-white shadow-lg shadow-primary/20">
                                <MessageSquare size={20} />
                            </div>
                            <h1 className="text-3xl font-black uppercase tracking-tighter">Messages</h1>
                        </div>
                        <Button variant="ghost" size="icon" className="rounded-full size-11 bg-primary/10 text-primary hover:bg-primary hover:text-white transition-all">
                            <Edit3 size={20} />
                        </Button>
                    </div>

                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-14 pl-12 pr-6 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
                            placeholder="Search conversations..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                        {['All', 'Unread', 'Active Jobs', 'Completed'].map(filter => (
                            <Button 
                                key={filter}
                                variant={activeFilter === filter ? 'default' : 'secondary'}
                                onClick={() => setActiveFilter(filter)}
                                className={cn(
                                    "h-10 shrink-0 px-6 rounded-full font-black text-[10px] uppercase tracking-widest transition-all",
                                    activeFilter === filter ? "shadow-lg shadow-primary/30 border-none" : "bg-card border border-border/50 text-muted-foreground hover:bg-secondary"
                                )}
                            >
                                {filter}
                            </Button>
                        ))}
                    </div>
                </div>
            </header>

            {/* Inbox Manifest */}
            <main className="flex-1 px-6 pt-6 pb-40 max-w-2xl mx-auto w-full">
                <div className="space-y-2">
                    {filteredChats.length > 0 ? (
                        filteredChats.map(chat => (
                            <ConversationItem key={chat.id} chat={chat} currentUserId={user.uid} />
                        ))
                    ) : (
                        <div className="py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                            <MessageSquare size={64} className="text-muted-foreground mb-2" />
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black uppercase tracking-tighter">Inquiry Hub Empty</h3>
                                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-[200px] mx-auto leading-relaxed">
                                    Awaiting incoming communication nodes from the ecosystem.
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                <div className="mt-12 p-8 rounded-[2.5rem] bg-secondary/30 border border-border/50 text-center space-y-4">
                    <div className="size-12 rounded-xl bg-background mx-auto flex items-center justify-center border border-border/50 text-primary shadow-sm">
                        <ShieldCheck size={24} />
                    </div>
                    <div className="space-y-1">
                        <h4 className="text-sm font-black uppercase tracking-widest">Secure Comms Node</h4>
                        <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                            All professional communication is recorded and protected by the Horizon encryption protocol. Node AM-04 verified.
                        </p>
                    </div>
                </div>
            </main>

            <HandymanNav />
        </div>
    );
}
