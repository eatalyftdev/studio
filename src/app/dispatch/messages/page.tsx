'use client';

/**
 * @fileOverview Universal Dispatch Coordination Terminal.
 * High-fidelity real-time coordination node allowing dispatchers to monitor all active chat sessions.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format, formatDistanceToNow } from 'date-fns';
import { Search, MessageSquare, Phone, Car, Truck, Wrench, Baby, Activity, ShieldCheck, ChevronRight, Utensils, Package, List } from 'lucide-react';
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
    participants: string[];
    participantsData: { [uid: string]: ChatParticipant };
    lastMessage?: {
        text: string;
        timestamp: any;
        senderId: string;
    };
    rideId?: string;
    parcelId?: string;
    foodOrderId?: string;
    handymanJobId?: string;
    nannyJobId?: string;
    category?: string;
    createdAt: any;
    updatedAt: any;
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
    const participantNames = useMemo(() => {
        if (!chat.participantsData) return 'Standard Session';
        return Object.values(chat.participantsData)
            .map(p => p.name || 'Unknown')
            .join(' & ');
    }, [chat.participantsData]);
    
    const lastMsgTime = chat.lastMessage?.timestamp?.toDate 
        ? formatDistanceToNow(chat.lastMessage.timestamp.toDate(), { addSuffix: false })
        : 'now';

    const getContext = () => {
        if (chat.rideId) return { label: 'Ride', icon: Car, color: 'text-primary' };
        if (chat.parcelId) return { label: 'Parcel', icon: Package, color: 'text-orange-500' };
        if (chat.foodOrderId) return { label: 'Food', icon: Utensils, color: 'text-emerald-500' };
        if (chat.handymanJobId) return { label: 'FixHub', icon: Wrench, color: 'text-purple-500' };
        if (chat.nannyJobId) return { label: 'LyftCare', icon: Baby, color: 'text-pink-500' };
        return { label: 'Generic', icon: MessageSquare, color: 'text-muted-foreground' };
    };

    const context = getContext();
    const ServiceIcon = context.icon;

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
                    {chat.participants.slice(0, 2).map((uid, i) => (
                        <Avatar key={i} className="size-10 border-2 border-background ring-2 ring-primary/10 shadow-sm">
                            <AvatarImage src={chat.participantsData?.[uid]?.avatarUrl} />
                            <AvatarFallback className="font-black text-xs bg-secondary text-primary">{(chat.participantsData?.[uid]?.name || 'U')[0]}</AvatarFallback>
                        </Avatar>
                    ))}
                </div>
                <div className="absolute -bottom-1 -right-1 size-5 bg-background rounded-full flex items-center justify-center border border-border shadow-sm">
                    <ServiceIcon size={10} className={context.color} />
                </div>
            </div>
            <div className="flex-1 min-w-0 ml-2">
                <div className="flex justify-between items-baseline mb-0.5">
                    <p className="font-black text-sm text-foreground truncate pr-2 uppercase tracking-tighter">
                        {participantNames}
                    </p>
                    <span className="text-[9px] font-black text-muted-foreground whitespace-nowrap uppercase tracking-tighter opacity-60">
                        {lastMsgTime}
                    </span>
                </div>
                <p className="text-xs text-muted-foreground truncate italic font-medium">
                    {chat.lastMessage?.text || 'Session monitoring active...'}
                </p>
                <div className="mt-2 flex items-center gap-2">
                    <Badge variant="outline" className={cn("text-[8px] h-4 font-black uppercase tracking-widest px-1.5 border-border/50", context.color)}>
                        #{context.label} Session
                    </Badge>
                </div>
            </div>
        </div>
    );
};

export default function DispatchMessagesHub() {
    const firestore = useFirestore();
    const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const chatsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'chats'), orderBy('updatedAt', 'desc'), limit(50));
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
        const q = (searchQuery || '').toLowerCase();
        return chats.filter(chat => {
            if (chat.id === '_init' || !chat.participantsData) return false;
            const names = Object.values(chat.participantsData)
                .map(p => (p?.name || '').toLowerCase())
                .join(' ');
            return names.includes(q) || chat.id.toLowerCase().includes(q);
        });
    }, [chats, searchQuery]);

    if (areChatsLoading) return <div className="p-20 flex justify-center items-center h-full"><LoadingSpinner /></div>;

    return (
        <div className="flex h-screen w-full overflow-hidden bg-background animate-in fade-in duration-700">
            {/* Sidebar List */}
            <div className="w-full md:w-80 lg:w-[400px] flex flex-col border-r border-border/50 shrink-0 bg-card">
                <div className="p-8 border-b border-border/50 bg-secondary/10">
                    <div className="flex items-center gap-3 mb-6">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Activity size={20} />
                        </div>
                        <h2 className="text-xl font-black uppercase tracking-tighter">Inter-App Comms</h2>
                    </div>
                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        <input 
                            className="w-full bg-background border border-border/50 pl-10 rounded-xl h-11 text-[10px] font-black uppercase tracking-widest focus:outline-none focus:ring-1 focus:ring-primary/20 shadow-inner" 
                            placeholder="Filter sessions..." 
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
                                onClick={() => setSelectedChatId(chat.id)}
                            />
                        ))
                    ) : (
                        <div className="p-12 text-center opacity-30 grayscale flex flex-col items-center gap-4">
                            <MessageSquare size={48} className="text-muted-foreground" />
                            <p className="text-[10px] font-black uppercase tracking-[0.3em]">No live sessions</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Chat Content */}
            <div className="flex-1 flex flex-col bg-background min-w-0">
                {selectedChatId && selectedChat ? (
                    <>
                        <div className="h-24 flex items-center justify-between px-8 border-b border-border/50 shadow-sm z-10 bg-background/80 backdrop-blur-md">
                            <div className="flex items-center gap-5 min-w-0">
                                <div className="flex -space-x-3 shrink-0">
                                    {selectedChat.participants.map((uid, i) => (
                                        <Avatar key={i} className="size-12 border-4 border-background shadow-lg rounded-2xl">
                                            <AvatarImage src={selectedChat.participantsData?.[uid]?.avatarUrl} />
                                            <AvatarFallback className="font-black bg-secondary text-primary">{(selectedChat.participantsData?.[uid]?.name || 'U')[0]}</AvatarFallback>
                                        </Avatar>
                                    ))}
                                </div>
                                <div className="flex flex-col min-w-0">
                                    <h3 className="font-black text-lg uppercase tracking-tighter truncate text-foreground leading-none">
                                        {Object.values(selectedChat.participantsData || {}).map(p => p.name).join(' & ')}
                                    </h3>
                                    <div className="flex items-center gap-2 mt-2">
                                        <div className="size-1.5 rounded-full bg-green-500 animate-pulse shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>
                                        <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Administrative Oversight Active</span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 text-[9px] font-black uppercase tracking-widest px-3 h-7">Privileged Node</Badge>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-8 space-y-8 bg-grid-pattern no-scrollbar">
                            {areMessagesLoading ? <div className="flex items-center justify-center h-full"><LoadingSpinner /></div> : (
                                messages?.filter(m => m.id !== '_init').map((msg, index) => {
                                    const sender = selectedChat.participantsData?.[msg.senderId] || { name: 'Unknown', role: 'user' };
                                    const isUser = sender.role === 'user';

                                    return (
                                        <div key={msg.id} className={cn(
                                            "flex flex-col max-w-[80%] animate-in slide-in-from-bottom-2 duration-500",
                                            isUser ? "items-start" : "items-end ml-auto"
                                        )}>
                                            <div className="flex items-center gap-2 mb-2 px-1">
                                                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground opacity-60">
                                                    {sender.name} ({sender.role})
                                                </span>
                                                <span className="text-[8px] font-bold text-muted-foreground opacity-20">
                                                    {msg.timestamp?.toDate ? format(msg.timestamp.toDate(), 'p') : '...'}
                                                </span>
                                            </div>
                                            <div className={cn(
                                                "p-5 rounded-[1.5rem] shadow-sm border border-border/10 transition-transform hover:scale-[1.01]",
                                                isUser 
                                                    ? "bg-secondary text-foreground rounded-tl-none" 
                                                    : "bg-primary text-white rounded-tr-none shadow-primary/10"
                                            )}>
                                                <p className="text-sm font-medium leading-relaxed">{msg.text}</p>
                                            </div>
                                        </div>
                                    )
                                })
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        <div className="p-6 bg-secondary/30 border-t border-border/50 text-center">
                            <p className="text-[10px] font-black uppercase tracking-[0.4em] text-muted-foreground opacity-40 flex items-center justify-center gap-3">
                                <ShieldCheck size={14} className="text-primary" />
                                Secure Cluster Monitoring • Ref: {selectedChat.id}
                            </p>
                        </div>
                    </>
                ) : (
                    <div className="flex flex-col items-center justify-center h-full p-12 text-center opacity-30 grayscale">
                        <div className="size-24 rounded-[2.5rem] bg-secondary flex items-center justify-center mb-8 shadow-inner border border-border/50">
                            <MessageSquare size={48} className="text-muted-foreground" />
                        </div>
                        <h3 className="text-3xl font-black uppercase tracking-tighter">Communication Gateway</h3>
                        <p className="text-sm font-bold text-muted-foreground mt-3 max-w-xs uppercase tracking-widest leading-relaxed">
                            Select a synchronized session to monitor <br/> real-time mission coordination.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
