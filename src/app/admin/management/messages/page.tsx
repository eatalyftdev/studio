'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc, limit, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format, formatDistanceToNow } from 'date-fns';
import { Search, MessageSquare, Phone, MoreHorizontal, Check, CheckCheck, User, Car, Truck, ChevronLeft, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type ChatParticipant = {
    name: string;
    avatarUrl?: string;
    role?: string;
};

type ChatSession = {
    id: string;
    participants: { [uid: string]: ChatParticipant };
    lastMessage?: {
        text: string;
        timestamp: any;
        senderId: string;
    };
    rideId?: string;
    orderId?: string;
    createdAt: any;
};

type Message = {
    id: string;
    senderId: string;
    text: string;
    timestamp: any;
    read: boolean;
};

const ChatItem = ({ 
    chat, 
    isSelected, 
    onClick 
}: { 
    chat: ChatSession; 
    isSelected: boolean; 
    onClick: () => void 
}) => {
    const participants = Object.values(chat.participants);
    const mainParticipant = participants[0] || { name: 'Unknown' };
    const secondParticipant = participants[1] || null;
    
    const lastMsgTime = chat.lastMessage?.timestamp?.toDate 
        ? formatDistanceToNow(chat.lastMessage.timestamp.toDate(), { addSuffix: false })
        : 'now';

    const serviceType = chat.rideId ? 'Ride' : (chat.orderId ? 'Order' : 'Support');
    const ServiceIcon = chat.rideId ? Car : (chat.orderId ? Truck : MessageSquare);

    return (
        <div 
            onClick={onClick}
            className={cn(
                "flex items-start gap-4 p-4 cursor-pointer transition-all border-b border-border/50",
                isSelected ? "bg-primary/5 border-l-4 border-l-primary" : "hover:bg-secondary/50 border-l-4 border-l-transparent"
            )}
        >
            <div className="relative shrink-0">
                <div className="flex -space-x-3">
                    <Avatar className="size-10 border-2 border-background ring-2 ring-primary/10">
                        <AvatarImage src={mainParticipant.avatarUrl} />
                        <AvatarFallback>{mainParticipant.name[0]}</AvatarFallback>
                    </Avatar>
                    {secondParticipant && (
                        <Avatar className="size-10 border-2 border-background ring-2 ring-primary/10">
                            <AvatarImage src={secondParticipant.avatarUrl} />
                            <AvatarFallback>{secondParticipant.name[0]}</AvatarFallback>
                        </Avatar>
                    )}
                </div>
                <div className="absolute -bottom-1 -right-1 size-5 bg-background rounded-full flex items-center justify-center border border-border shadow-sm">
                    <ServiceIcon size={10} className="text-primary" />
                </div>
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex justify-between items-baseline mb-0.5">
                    <p className="font-bold text-sm text-foreground truncate pr-2">
                        {participants.map(p => p.name).join(' & ')}
                    </p>
                    <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap uppercase tracking-tighter">
                        {lastMsgTime}
                    </span>
                </div>
                <p className="text-xs text-muted-foreground truncate italic">
                    {chat.lastMessage?.text || 'Starting conversation...'}
                </p>
                <div className="mt-2 flex items-center gap-2">
                    <Badge variant="outline" className="text-[8px] h-4 font-black uppercase tracking-widest px-1 border-border/50 opacity-60">
                        #{serviceType}
                    </Badge>
                </div>
            </div>
        </div>
    );
};

export default function AdminMessagesHub() {
    const firestore = useFirestore();
    const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isMobileView, setIsMobileView] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const chatsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'chats'), orderBy('lastMessage.timestamp', 'desc'), limit(50));
    }, [firestore]);

    const { data: chats, isLoading: areChatsLoading } = useCollection<ChatSession>(chatsQuery);

    const selectedChat = useMemo(() => 
        chats?.find(c => c.id === selectedChatId), 
    [chats, selectedChatId]);

    const messagesQuery = useMemoFirebase(() => {
        if (!firestore || !selectedChatId) return null;
        return query(collection(firestore, 'chats', selectedChatId, 'messages'), orderBy('timestamp', 'asc'), limit(100));
    }, [firestore, selectedChatId]);

    const { data: messages, isLoading: areMessagesLoading } = useCollection<Message>(messagesQuery);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const filteredChats = useMemo(() => {
        if (!chats) return [];
        return chats.filter(chat => {
            if (chat.id === '_init') return false;
            const names = Object.values(chat.participants).map(p => p.name.toLowerCase()).join(' ');
            return names.includes(searchQuery.toLowerCase());
        });
    }, [chats, searchQuery]);

    if (areChatsLoading) return <LoadingSpinner />;

    return (
        <div className="flex h-[calc(100vh-160px)] w-full overflow-hidden bg-card rounded-2xl shadow-sm border border-border/50 animate-in fade-in duration-700">
            {/* Sidebar: Conversation List */}
            <div className={cn(
                "w-full md:w-80 lg:w-96 flex flex-col border-r border-border/50 shrink-0 bg-secondary/5",
                isMobileView && selectedChatId && "hidden md:flex"
            )}>
                <div className="p-6 border-b border-border/50">
                    <h2 className="text-xl font-black uppercase tracking-tighter mb-4">Inter-App Comms</h2>
                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <Input 
                            className="bg-secondary/50 border-none pl-10 rounded-xl h-11 text-sm focus-visible:ring-primary/20" 
                            placeholder="Filter by name..." 
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                </div>
                <div className="flex-1 overflow-y-auto no-scrollbar">
                    {filteredChats.length > 0 ? (
                        filteredChats.map(chat => (
                            <ChatItem 
                                key={chat.id} 
                                chat={chat} 
                                isSelected={selectedChatId === chat.id}
                                onClick={() => {
                                    setSelectedChatId(chat.id);
                                    setIsMobileView(true);
                                }}
                            />
                        ))
                    ) : (
                        <div className="p-12 text-center">
                            <MessageSquare className="mx-auto size-8 text-muted-foreground opacity-20 mb-2" />
                            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">No sessions found</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Main: Message Thread */}
            <div className={cn(
                "flex-1 flex flex-col bg-background min-w-0",
                !selectedChatId && "hidden md:flex items-center justify-center bg-secondary/5",
                isMobileView && !selectedChatId && "flex"
            )}>
                {selectedChatId && selectedChat ? (
                    <>
                        {/* Thread Header */}
                        <div className="h-20 flex items-center justify-between px-6 border-b border-border/50 shadow-sm z-10">
                            <div className="flex items-center gap-4 min-w-0">
                                <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    className="md:hidden rounded-full h-10 w-10 shrink-0"
                                    onClick={() => setSelectedChatId(null)}
                                >
                                    <ArrowLeft size={20} />
                                </Button>
                                <div className="flex -space-x-2 shrink-0">
                                    {Object.values(selectedChat.participants).map((p, i) => (
                                        <Avatar key={i} className="size-10 border-2 border-background">
                                            <AvatarImage src={p.avatarUrl} />
                                            <AvatarFallback>{p.name[0]}</AvatarFallback>
                                        </Avatar>
                                    ))}
                                </div>
                                <div className="flex flex-col min-w-0">
                                    <h3 className="font-bold text-sm truncate pr-4">
                                        {Object.values(selectedChat.participants).map(p => p.name).join(' & ')}
                                    </h3>
                                    <div className="flex items-center gap-2">
                                        <span className="size-2 rounded-full bg-green-500 animate-pulse"></span>
                                        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Live Monitoring Active</span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <Button variant="outline" size="icon" className="rounded-full size-10 text-muted-foreground hover:text-primary">
                                    <Phone size={18} />
                                </Button>
                                <Button variant="ghost" size="icon" className="rounded-full size-10 text-muted-foreground">
                                    <MoreHorizontal size={18} />
                                </Button>
                            </div>
                        </div>

                        {/* Thread Messages */}
                        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-grid-pattern">
                            {areMessagesLoading ? <div className="flex items-center justify-center h-full"><LoadingSpinner /></div> : (
                                messages?.filter(m => m.id !== '_init').map((msg, index) => {
                                    const isFirstInGroup = index === 0 || messages[index - 1].senderId !== msg.senderId;
                                    const participant = selectedChat.participants[msg.senderId] || { name: 'Unknown' };
                                    const isLeft = index % 2 === 0; // Simple simulation for multi-party

                                    return (
                                        <div key={msg.id} className={cn(
                                            "flex flex-col max-w-[80%]",
                                            isLeft ? "items-start" : "items-end ml-auto"
                                        )}>
                                            {isFirstInGroup && (
                                                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground mb-2 ml-1">
                                                    {participant.name}
                                                </span>
                                            )}
                                            <div className={cn(
                                                "p-4 rounded-2xl shadow-sm border border-border/10",
                                                isLeft 
                                                    ? "bg-secondary/50 text-foreground rounded-tl-none" 
                                                    : "bg-primary text-white rounded-tr-none shadow-primary/10"
                                            )}>
                                                <p className="text-sm font-medium leading-relaxed">{msg.text}</p>
                                            </div>
                                            <div className={cn(
                                                "flex items-center gap-1.5 mt-2 px-1",
                                                !isLeft && "justify-end"
                                            )}>
                                                <span className="text-[9px] font-bold text-muted-foreground uppercase">
                                                    {msg.timestamp ? format(msg.timestamp.toDate(), 'p') : 'Pending'}
                                                </span>
                                                {!isLeft && (
                                                    msg.read ? <CheckCheck size={12} className="text-blue-500" /> : <Check size={12} className="text-muted-foreground" />
                                                )}
                                            </div>
                                        </div>
                                    )
                                })
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Audit Context Footer */}
                        <div className="p-4 bg-secondary/30 border-t border-border/50 text-center">
                            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">
                                Logged Audit Context: {selectedChat.rideId ? `Mobility Session ${selectedChat.rideId.substring(0,8)}` : `Logistics Ticket ${selectedChat.orderId?.substring(0,8)}`}
                            </p>
                        </div>
                    </>
                ) : (
                    <div className="flex flex-col items-center justify-center p-12 text-center opacity-40 grayscale group-hover:grayscale-0 transition-all">
                        <div className="size-24 rounded-3xl bg-secondary flex items-center justify-center mb-6 shadow-inner">
                            <MessageSquare size={48} className="text-muted-foreground" />
                        </div>
                        <h3 className="text-2xl font-black uppercase tracking-tighter">Communication Intelligence</h3>
                        <p className="text-sm font-medium text-muted-foreground mt-2 max-w-xs uppercase tracking-widest leading-relaxed">
                            Select a conversation from the list to begin ecosystem monitoring.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
