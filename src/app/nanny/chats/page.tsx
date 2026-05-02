'use client';

/**
 * @fileOverview LyftCare Professional Inbox.
 * Optimized communication terminal for caregivers.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
    Search, 
    MessageSquare, 
    Clock, 
    ChevronRight, 
    Activity,
    Bell,
    CheckCircle2,
    Baby,
    Sparkles,
    ShieldCheck,
    ArrowLeft
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import Link from 'next/link';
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
    nannyJobId?: string;
    category?: string;
    createdAt: any;
};

const ConversationItem = ({ chat, currentUserId }: { chat: ChatSession, currentUserId: string }) => {
    const router = useRouter();
    const clientEntry = Object.entries(chat.participantsData || {}).find(([uid]) => uid !== currentUserId);
    const client = clientEntry ? clientEntry[1] : { name: 'Family Node', avatarUrl: '' };
    
    const lastMsgTime = chat.lastMessage?.timestamp?.toDate 
        ? formatDistanceToNow(chat.lastMessage.timestamp.toDate(), { addSuffix: false }).replace('about ', '')
        : 'now';

    const isUnread = chat.lastMessage && chat.lastMessage.senderId !== currentUserId;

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
                        <Baby size={10} className="mr-1" />
                        Care Mission
                    </Badge>
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter opacity-40 truncate">
                        • Ref: #{chat.nannyJobId?.substring(0,6).toUpperCase() || 'AM-04'}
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
        </div>
    );
};

export default function NannyInboxPage() {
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
                return names.includes(q);
            });
        }
        return result;
    }, [allChats, searchQuery]);

    if (isUserLoading || areChatsLoading) return <LoadingSpinner />;
    if (!user) return null;

    return (
        <div className={cn("flex min-h-screen flex-col font-display text-foreground selection:bg-primary selection:text-white animate-in fade-in duration-1000", isDark ? "bg-[#070707]" : "bg-[#f2f2f2]")}>
            <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-xl border-b border-border/50">
                <div className="px-6 py-4 space-y-6 pt-12">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-full size-11 bg-secondary/50" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <h1 className="text-2xl font-black uppercase tracking-tighter">Messages</h1>
                            <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mt-1">Care Coordination</p>
                        </div>
                    </div>

                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="h-14 pl-12 pr-6 rounded-2xl bg-secondary/50 border-none shadow-inner font-bold text-sm focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
                            placeholder="Filter family nodes..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>
            </header>

            <main className="flex-1 px-6 pt-6 pb-40 max-w-2xl mx-auto w-full">
                <div className="space-y-2">
                    {filteredChats.length > 0 ? (
                        filteredChats.map(chat => (
                            <ConversationItem key={chat.id} chat={chat} currentUserId={user.uid} />
                        ))
                    ) : (
                        <div className="py-32 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                            <MessageSquare size={64} className="text-muted-foreground mb-2" />
                            <h3 className="text-2xl font-black uppercase tracking-tighter">No family comms</h3>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
