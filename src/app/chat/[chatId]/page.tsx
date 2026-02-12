'use client';

/**
 * @fileOverview Universal Mission Coordination Terminal.
 * High-fidelity real-time messaging node synchronized with the platform manifest.
 * 
 * - Supports Handyman, Driver, Agent, and Standard User contexts.
 * - Glassmorphic design with Inter typography.
 * - Dynamic mission context banner.
 * - Professional quick-action nodes.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import {
  collection,
  query,
  orderBy,
  doc,
  addDoc,
  serverTimestamp,
  updateDoc,
  getDoc
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { 
    ArrowLeft, 
    Phone, 
    Video, 
    Send, 
    Camera, 
    Mic, 
    CheckCheck, 
    Wrench, 
    Clock, 
    ChevronLeft,
    ShieldCheck,
    MoreVertical,
    Activity
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { playNotificationSound } from '@/lib/sound';
import LoadingSpinner from '@/components/loading-spinner';

type Message = {
  id: string;
  senderId: string;
  text: string;
  timestamp: any;
  read: boolean;
};

type ChatParticipant = {
    name: string;
    avatarUrl?: string;
    role?: string;
    isVerified?: boolean;
};

type ChatSession = {
    id: string;
    participants: string[];
    participantsData: { [uid: string]: ChatParticipant };
    handymanJobId?: string;
    rideId?: string;
    parcelId?: string;
    category?: string;
    createdAt: any;
};

export default function UnifiedChatPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const params = useParams();
  const chatId = params.chatId as string;
  const firestore = useFirestore();

  const [newMessage, setNewMessage] = useState('');
  const [missionData, setMissionData] = useState<any>(null);
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // 1. Fetch Chat Session Core
  const chatRef = useMemoFirebase(() => (firestore && chatId) ? doc(firestore, 'chats', chatId) : null, [firestore, chatId]);
  const { data: chat, isLoading: isChatLoading } = useDoc<ChatSession>(chatRef);

  // 2. Fetch Messages Cluster
  const messagesQuery = useMemoFirebase(() => {
      if (!firestore || !chatId) return null;
      return query(collection(firestore, 'chats', chatId, 'messages'), orderBy('timestamp', 'asc'));
  }, [firestore, chatId]);
  const { data: messages, isLoading: areMessagesLoading } = useCollection<Message>(messagesQuery);

  // 3. Resolve Mission Context Intel
  useEffect(() => {
      if (!chat || !firestore) return;
      
      const fetchMissionIntel = async () => {
          let missionRef = null;
          if (chat.handymanJobId) missionRef = doc(firestore, 'handyman_jobs', chat.handymanJobId);
          else if (chat.rideId) missionRef = doc(firestore, 'rides', chat.rideId);
          else if (chat.parcelId) missionRef = doc(firestore, 'parcels', chat.parcelId);

          if (missionRef) {
              const snap = await getDoc(missionRef);
              if (snap.exists()) setMissionData(snap.data());
          }
      };

      fetchMissionIntel();
  }, [chat, firestore]);

  // 4. Auditory Feedback logic
  useEffect(() => {
    if (!messages || messages.length === 0) return;
    const lastMessage = messages[messages.length - 1];
    if (lastMessage.senderId !== user?.uid && lastMessage.id !== '_init') {
        playNotificationSound();
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, user?.uid]);

  const handleSendMessage = async (text: string) => {
    const msgText = text.trim();
    if (!msgText || !user || !chatId || !firestore) return;
    
    setIsSending(true);
    setNewMessage('');

    try {
        const messagesCol = collection(firestore, 'chats', chatId, 'messages');
        await addDoc(messagesCol, {
            senderId: user.uid,
            text: msgText,
            timestamp: serverTimestamp(),
            read: false,
        });

        // Update the root session for last message preview
        updateDoc(doc(firestore, 'chats', chatId), {
            lastMessage: {
                text: msgText,
                senderId: user.uid,
                timestamp: serverTimestamp()
            },
            updatedAt: serverTimestamp()
        });
    } catch (e) {
        setNewMessage(msgText);
    } finally {
        setIsSending(false);
    }
  };

  if (isUserLoading || isChatLoading) return <LoadingSpinner />;
  if (!user || !chat) return <div className="p-20 text-center uppercase font-black opacity-20">Node Missing</div>;

  const otherParticipantId = chat.participants?.find(id => id !== user.uid);
  const otherParticipant = otherParticipantId ? chat.participantsData?.[otherParticipantId] : { name: 'Eatalyft User', role: 'user' };

  return (
    <div className="flex h-screen flex-col bg-background font-display text-foreground selection:bg-primary selection:text-white animate-in fade-in duration-1000 overflow-hidden">
      
      {/* Premium Glass Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 pt-12 pb-4 px-6 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50" onClick={() => router.back()}>
                <ChevronLeft size={24} className="text-primary -ml-1" />
            </Button>
            <div className="flex items-center gap-3">
                <div className="relative">
                    <Avatar className="size-11 border-2 border-primary/20 p-0.5 shadow-xl">
                        <AvatarImage src={otherParticipant.avatarUrl} className="object-cover" />
                        <AvatarFallback className="font-black bg-secondary text-primary">{otherParticipant.name[0]}</AvatarFallback>
                    </Avatar>
                    <div className="absolute -bottom-0.5 -right-0.5 size-3.5 bg-green-500 border-2 border-background rounded-full shadow-sm"></div>
                </div>
                <div className="flex flex-col">
                    <h2 className="text-base font-black uppercase tracking-tighter leading-none">{otherParticipant.name}</h2>
                    <div className="flex items-center gap-1.5 mt-1.5">
                        <div className="size-1.5 rounded-full bg-primary animate-pulse"></div>
                        <span className="text-[9px] font-black text-primary uppercase tracking-widest">{otherParticipant.role?.replace('_', ' ') || 'Customer'} • Active Now</span>
                    </div>
                </div>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="rounded-xl size-10 bg-primary/10 text-primary hover:bg-primary/20 transition-all">
                <Video size={20} />
            </Button>
            <Button size="icon" className="rounded-xl size-10 bg-primary text-white shadow-lg shadow-primary/20">
                <Phone size={20} />
            </Button>
        </div>
      </header>

      {/* Main Chat Deck */}
      <main className="flex-1 mt-28 px-6 overflow-y-auto no-scrollbar flex flex-col gap-6 pb-40">
        
        {/* Date Node */}
        <div className="flex justify-center my-2">
            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground bg-secondary/50 px-4 py-1.5 rounded-full border border-border/50">Today • {format(new Date(), 'MMM d')}</span>
        </div>

        {/* Mission Intelligence Banner */}
        {missionData && (
            <div className="bg-primary/5 border border-primary/20 rounded-[1.5rem] p-5 flex items-center justify-between group shadow-sm transition-all hover:border-primary/30">
                <div className="flex items-center gap-4">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                        <Wrench size={20} />
                    </div>
                    <div>
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">Mission Manifest</p>
                        <p className="text-sm font-black uppercase tracking-tighter">{missionData.category || 'Professional'} Task</p>
                    </div>
                </div>
                <Badge variant="outline" className="text-[8px] font-mono font-black h-5 border-primary/20 text-primary uppercase">ID: #{chatId.substring(0,6).toUpperCase()}</Badge>
            </div>
        )}

        {/* Message Stream */}
        {messages?.filter(m => m.id !== '_init').map((msg, index) => {
            const isMe = msg.senderId === user.uid;
            const prevMsg = messages[index-1];
            const showMetadata = !prevMsg || prevMsg.senderId !== msg.senderId;

            return (
                <div key={msg.id} className={cn("flex flex-col gap-1 max-w-[85%] animate-in slide-in-from-bottom-2 duration-500", isMe ? "ml-auto items-end" : "items-start")}>
                    {showMetadata && (
                        <span className="text-[9px] font-black uppercase tracking-widest opacity-30 px-1 mb-1">
                            {isMe ? 'Sent Node' : 'Client Node'}
                        </span>
                    )}
                    <div className={cn(
                        "p-4 rounded-[1.5rem] text-sm font-medium leading-relaxed shadow-sm transition-all hover:shadow-md",
                        isMe 
                            ? "bg-primary text-white rounded-tr-none shadow-primary/10" 
                            : "bg-secondary/50 text-foreground rounded-tl-none border border-border/50"
                    )}>
                        <p>{msg.text}</p>
                    </div>
                    <div className="flex items-center gap-1.5 px-1">
                        <span className="text-[8px] font-bold opacity-30 uppercase">
                            {msg.timestamp?.toDate ? format(msg.timestamp.toDate(), 'p') : '...'}
                        </span>
                        {isMe && <CheckCheck size={10} className={cn(msg.read ? "text-primary" : "text-muted-foreground opacity-30")} />}
                    </div>
                </div>
            )
        })}
        <div ref={messagesEndRef} />
      </main>

      {/* Premium Glass Footer */}
      <footer className="fixed bottom-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-xl border-t border-border/50 p-6 pb-10">
        
        {/* Professional Quick-Actions */}
        {otherParticipant.role === 'user' && (
            <div className="flex gap-2 mb-6 overflow-x-auto no-scrollbar pb-1">
                {["I've Arrived", "Stuck in Traffic", "Job Completed", "Verify Sync"].map(reply => (
                    <button 
                        key={reply}
                        onClick={() => handleSendMessage(reply)}
                        className="whitespace-nowrap h-9 px-5 rounded-full bg-secondary/50 border border-border/50 text-[9px] font-black uppercase tracking-widest hover:border-primary/50 hover:bg-primary/5 transition-all active:scale-95 shadow-sm"
                    >
                        {reply}
                    </button>
                ))}
            </div>
        )}

        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="size-12 rounded-2xl bg-secondary/50 text-muted-foreground hover:bg-primary hover:text-white transition-all">
                <Camera size={22} />
            </Button>
            
            <div className="flex-1 relative group">
                <Input 
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => { if(e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(newMessage); } }}
                    placeholder="Transmit intelligence..." 
                    className="h-14 rounded-2xl bg-secondary/50 border-none pl-6 pr-12 font-medium text-sm focus-visible:ring-1 focus-visible:ring-primary/20 shadow-inner"
                />
                <button className="absolute right-4 top-1/2 -translate-y-1/2 text-primary hover:scale-110 transition-transform">
                    <Mic size={18} />
                </button>
            </div>

            <Button 
                size="icon" 
                onClick={() => handleSendMessage(newMessage)}
                disabled={isSending || !newMessage.trim()}
                className="size-14 rounded-2xl bg-primary hover:bg-red-600 shadow-xl shadow-primary/30 active:scale-90 transition-all"
            >
                <Send size={22} className={cn(isSending && "animate-pulse")} />
            </Button>
        </div>

        {/* Device Home Indicator Space */}
        <div className="mt-6 w-32 h-1.5 bg-border/50 rounded-full mx-auto"></div>
      </footer>
    </div>
  );
}
