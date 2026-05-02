'use client';

/**
 * @fileOverview Universal Mission Coordination Terminal.
 * High-fidelity real-time messaging node synchronized with the platform manifest.
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { useSocket } from '@/hooks/use-socket';
import { sendChatNotification } from '@/ai/flows/chat-flow';
import {
  collection,
  query,
  orderBy,
  doc,
  addDoc,
  serverTimestamp,
  updateDoc,
  getDoc,
  writeBatch,
  where,
  getDocs,
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { 
    ArrowLeft, 
    Phone, 
    Send, 
    Camera, 
    Mic, 
    CheckCheck, 
    Wrench, 
    Clock, 
    ChevronLeft,
    ShieldCheck,
    Activity,
    CheckCircle2,
    Zap,
    X,
    Baby,
    Car,
    Package,
    Utensils,
    MessageSquare
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { playNotificationSound } from '@/lib/sound';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';

const ACTIVE_BOOKING_STATUSES = new Set(['accepted', 'ongoing', 'matched', 'in_progress', 'active', 'assigned']);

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
    nannyJobId?: string;
    rideId?: string;
    parcelId?: string;
    foodOrderId?: string;
    category?: string;
    createdAt: any;
    updatedAt: any;
    lastMessage?: { text: string; senderId: string; timestamp: any };
    unreadCounts?: { [uid: string]: number };
};

export default function UnifiedChatPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const params = useParams();
  const rawChatId = params.chatId as string;
  const firestore = useFirestore();
  const { toast } = useToast();

  const { socket, isConnected } = useSocket();

  const [newMessage, setNewMessage] = useState('');
  const [missionData, setMissionData] = useState<any>(null);
  const [isSending, setIsSending] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [otherIsTyping, setOtherIsTyping] = useState(false);
  const [wsMessages, setWsMessages] = useState<{ senderId: string; text: string; timestamp: number }[]>([]);
  const [isCallLoading, setIsCallLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  // Validate Chat ID to prevent "undefined" node requests
  const isValidId = rawChatId && rawChatId !== 'undefined';

  const chatRef = useMemoFirebase(() => (firestore && isValidId) ? doc(firestore, 'chats', rawChatId) : null, [firestore, rawChatId, isValidId]);
  const { data: chat, isLoading: isChatLoading, error: chatError } = useDoc<ChatSession>(chatRef);

  // Derived after chat is loaded
  const otherParticipantId = chat?.participants?.find(id => id !== user?.uid);

  const messagesQuery = useMemoFirebase(() => {
      if (!firestore || !isValidId) return null;
      return query(collection(firestore, 'chats', rawChatId, 'messages'), orderBy('timestamp', 'asc'));
  }, [firestore, rawChatId, isValidId]);
  const { data: messages, isLoading: areMessagesLoading } = useCollection<Message>(messagesQuery);

  useEffect(() => {
      if (!chat || !firestore) return;
      
      const fetchMissionIntel = async () => {
          let missionRef = null;
          if (chat.handymanJobId) missionRef = doc(firestore, 'handyman_jobs', chat.handymanJobId);
          else if (chat.nannyJobId) missionRef = doc(firestore, 'nanny_jobs', chat.nannyJobId);
          else if (chat.rideId) missionRef = doc(firestore, 'rides', chat.rideId);
          else if (chat.parcelId) missionRef = doc(firestore, 'parcels', chat.parcelId);
          else if (chat.foodOrderId) missionRef = doc(firestore, 'food_orders', chat.foodOrderId);

          if (missionRef) {
              const snap = await getDoc(missionRef);
              if (snap.exists()) setMissionData({ id: snap.id, ...snap.data() });
          }
      };

      fetchMissionIntel();
  }, [chat, firestore]);

  // WebSocket: join/leave chat room for instant delivery
  useEffect(() => {
    if (!socket || !isValidId) return;
    socket.emit('chat:join', { chatId: rawChatId });

    const handleWsMessage = (payload: { chatId: string; senderId: string; senderName: string; text: string; timestamp: number }) => {
      if (payload.chatId !== rawChatId) return;
      if (payload.senderId === user?.uid) return;
      // Play notification sound for instant incoming message
      playNotificationSound();
      setWsMessages(prev => [...prev, payload]);
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const handleTyping = ({ senderId, isTyping }: { senderId: string; isTyping: boolean }) => {
      if (senderId !== user?.uid) setOtherIsTyping(isTyping);
    };

    socket.on('chat:message', handleWsMessage);
    socket.on('chat:typing', handleTyping);

    return () => {
      socket.emit('chat:leave', { chatId: rawChatId });
      socket.off('chat:message', handleWsMessage);
      socket.off('chat:typing', handleTyping);
    };
  }, [socket, rawChatId, isValidId, user?.uid]);

  useEffect(() => {
    if (!messages || messages.length === 0) return;
    const lastMessage = messages[messages.length - 1];
    if (lastMessage.senderId !== user?.uid && lastMessage.id !== '_init') {
        playNotificationSound();
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, user?.uid]);

  // ── Mark messages as read + reset unread count when chat opens ──────────
  useEffect(() => {
    if (!firestore || !user || !isValidId || !messages || messages.length === 0) return;

    const markRead = async () => {
      try {
        // 1. Batch-mark all unread messages from other participants as read
        const unread = messages.filter(m => m.senderId !== user.uid && !m.read && m.id !== '_init');
        if (unread.length > 0) {
          const batch = writeBatch(firestore);
          unread.forEach(m => {
            batch.update(doc(firestore, 'chats', rawChatId, 'messages', m.id), { read: true });
          });
          await batch.commit();
        }

        // 2. Reset this user's unread count in the chat doc
        await updateDoc(doc(firestore, 'chats', rawChatId), {
          [`unreadCounts.${user.uid}`]: 0,
        });
      } catch {
        // silent — not critical
      }
    };

    markRead();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firestore, user?.uid, isValidId, messages?.length]);

  const handleSendMessage = async (text: string) => {
    const msgText = text.trim();
    if (!msgText || !user || !isValidId || !firestore) return;
    
    setIsSending(true);
    setNewMessage('');

    // Stop typing indicator
    if (socket && otherParticipantId) {
      socket.emit('chat:typing', { chatId: rawChatId, senderId: user.uid, isTyping: false });
    }

    try {
        const messagesCol = collection(firestore, 'chats', rawChatId, 'messages');
        await addDoc(messagesCol, {
            senderId: user.uid,
            text: msgText,
            timestamp: serverTimestamp(),
            read: false,
        });

        updateDoc(doc(firestore, 'chats', rawChatId), {
            lastMessage: {
                text: msgText,
                senderId: user.uid,
                timestamp: serverTimestamp()
            },
            updatedAt: serverTimestamp(),
            ...(otherParticipantId ? { [`unreadCounts.${otherParticipantId}`]: (chat?.unreadCounts?.[otherParticipantId] ?? 0) + 1 } : {}),
        });

        // ── WebSocket instant delivery ──────────────────
        if (socket && otherParticipantId) {
          const myName = chat?.participantsData?.[user.uid]?.name || 'EataLyft User';
          socket.emit('chat:message', {
            chatId: rawChatId,
            senderId: user.uid,
            senderName: myName,
            text: msgText,
            recipientId: otherParticipantId,
          });
        }

        // ── FCM background push notification ───────────
        if (otherParticipantId) {
          const myName = chat?.participantsData?.[user.uid]?.name || 'EataLyft User';
          sendChatNotification({
            recipientId: otherParticipantId,
            senderName: myName,
            message: msgText,
            chatId: rawChatId,
          }).catch(() => {});
        }
    } catch (e) {
        setNewMessage(msgText);
    } finally {
        setIsSending(false);
    }
  };

  const handleTypingInput = useCallback((value: string) => {
    setNewMessage(value);
    if (!socket || !otherParticipantId) return;
    socket.emit('chat:typing', { chatId: rawChatId, senderId: user?.uid, isTyping: value.length > 0 });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('chat:typing', { chatId: rawChatId, senderId: user?.uid, isTyping: false });
    }, 3000);
  }, [socket, rawChatId, user?.uid, otherParticipantId]);

  const isChatActive = !missionData || ACTIVE_BOOKING_STATUSES.has(missionData?.status);

  const handleCallUser = async () => {
    if (!isValidId || isCallLoading) return;
    setIsCallLoading(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch(`/api/chat/phone?chatId=${rawChatId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        toast({
          variant: 'destructive',
          title: 'Call Unavailable',
          description: data.message || 'Phone number could not be retrieved.',
        });
        return;
      }
      window.location.href = `tel:${data.phone}`;
    } catch {
      toast({ variant: 'destructive', title: 'Call Failed', description: 'Unable to initiate call.' });
    } finally {
      setIsCallLoading(false);
    }
  };

  const handleFinishMission = async () => {
      if (!firestore || !user || !missionData || isFinishing) return;
      setIsFinishing(true);
      try {
          const type = chat?.handymanJobId ? 'handyman' : (chat?.nannyJobId ? 'nanny' : 'ride');
          const missionCollection = type === 'handyman' ? 'handyman_jobs' : (type === 'nanny' ? 'nanny_jobs' : 'rides');
          const providerCollection = type === 'handyman' ? 'handymen' : (type === 'nanny' ? 'nannies' : 'drivers');
          
          const missionRef = doc(firestore, missionCollection, missionData.id);
          const providerRef = doc(firestore, providerCollection, user.uid);

          await updateDoc(missionRef, { status: 'completed', completedAt: serverTimestamp() });
          await updateDoc(providerRef, { availability: 'available', currentJobId: null, updatedAt: serverTimestamp() });

          toast({ title: "Mission Accomplished ✅", description: "Successfully synchronized with the global ledger." });
          handleSendMessage("🏁 Mission Protocol Complete. Thank you for your trust.");
      } catch (error) {
          toast({ variant: 'destructive', title: "Finalization Failed", description: (error as Error).message });
      } finally {
          setIsFinishing(false);
      }
  };

  const missionTypeLabel = useMemo(() => {
      if (!chat) return 'Unknown';
      if (chat.rideId) return 'Mobility';
      if (chat.parcelId) return 'Logistics';
      if (chat.foodOrderId) return 'Culinary';
      if (chat.handymanJobId) return 'FixHub';
      if (chat.nannyJobId) return 'LyftCare';
      return 'Standard';
  }, [chat]);

  const MissionIcon = useMemo(() => {
      if (!chat) return MessageSquare;
      if (chat.rideId) return Car;
      if (chat.parcelId) return Package;
      if (chat.foodOrderId) return Utensils;
      if (chat.handymanJobId) return Wrench;
      if (chat.nannyJobId) return Baby;
      return MessageSquare;
  }, [chat]);

  if (isUserLoading || isChatLoading) return <LoadingSpinner />;
  
  if (!isValidId || !chat) {
      return (
          <div className="flex h-screen flex-col items-center justify-center p-8 bg-background text-center gap-6">
              <div className="size-20 rounded-[2.5rem] bg-primary/10 flex items-center justify-center text-primary animate-pulse">
                  <ShieldCheck size={40} />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-black uppercase tracking-tighter">Connection Pending</h2>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest leading-relaxed opacity-60">
                    The {missionTypeLabel} chat node is being synchronized. Please return to the mission manifest.
                </p>
              </div>
              <Button onClick={() => router.back()} className="h-14 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px]">
                  Return to Manifest
              </Button>
          </div>
      );
  }

  const otherParticipant = otherParticipantId ? chat.participantsData?.[otherParticipantId] : { name: 'Eatalyft Client', role: 'user' };
  const myRole = chat.participantsData?.[user!.uid]?.role || 'user';
  const amIProvider = ['handyman', 'nanny', 'driver', 'agent'].includes(myRole);

  return (
    <div className="flex h-screen flex-col bg-background font-display text-foreground selection:bg-primary selection:text-white animate-in fade-in duration-1000 overflow-hidden">
      
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 pt-12 pb-4 px-6 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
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
                        <span className="text-[9px] font-black text-primary uppercase tracking-widest">{otherParticipant.role?.replace('_', ' ') || 'Client'} • Active</span>
                    </div>
                </div>
            </div>
        </div>
        <div className="flex items-center gap-2">
            {amIProvider && missionData?.status !== 'completed' && (
                <Button 
                    onClick={handleFinishMission}
                    disabled={isFinishing}
                    className="h-10 px-4 rounded-xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[9px] shadow-lg shadow-primary/20 gap-2 active:scale-95 transition-all"
                >
                    <CheckCircle2 size={14} />
                    {isFinishing ? 'Syncing...' : 'Finish Task'}
                </Button>
            )}
            {isChatActive && (
              <Button
                size="icon"
                variant="ghost"
                onClick={handleCallUser}
                disabled={isCallLoading}
                title="Call counterpart"
                className="rounded-xl size-10 bg-secondary/50 text-foreground hover:bg-primary hover:text-white transition-all disabled:opacity-40"
              >
                <Phone size={20} className={cn(isCallLoading && 'animate-pulse')} />
              </Button>
            )}
        </div>
      </header>

      <main className="flex-1 mt-28 px-6 overflow-y-auto no-scrollbar flex flex-col gap-6 pb-40">
        <div className="flex justify-center my-2">
            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground bg-secondary/50 px-4 py-1.5 rounded-full border border-border/50">Today • {format(new Date(), 'MMM d')}</span>
        </div>

        {missionData && (
            <div className="bg-primary/5 border border-primary/20 rounded-[1.5rem] p-5 flex items-center justify-between group shadow-sm transition-all hover:border-primary/30 relative overflow-hidden">
                <div className="flex items-center gap-4 relative z-10">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-sm">
                        <MissionIcon size={20} />
                    </div>
                    <div>
                        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest opacity-60">{missionTypeLabel} Mission</p>
                        <p className="text-sm font-black uppercase tracking-tighter">{missionData.serviceType || missionData.category || 'Standard'} Node</p>
                    </div>
                </div>
                <div className="flex flex-col items-end gap-1 relative z-10">
                    <Badge variant={missionData.status === 'completed' ? "default" : "outline"} className={cn(
                        "text-[8px] font-black uppercase tracking-widest h-5",
                        missionData.status === 'completed' ? "bg-green-500 text-white border-none" : "border-primary/20 text-primary bg-primary/5"
                    )}>
                        {missionData.status.replace('_', ' ')}
                    </Badge>
                    <span className="text-[8px] font-mono opacity-40 uppercase">Ref: {missionData.id.substring(0,6)}</span>
                </div>
            </div>
        )}

        <div className="flex flex-col gap-6">
            {areMessagesLoading ? <div className="flex items-center justify-center h-40"><LoadingSpinner /></div> : (
                messages?.filter(m => m.id !== '_init').map((msg, index) => {
                    const isMe = msg.senderId === user!.uid;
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
                            <div className="flex items-center gap-1.5 px-1 mt-1">
                                <span className="text-[8px] font-bold opacity-30 uppercase">
                                    {msg.timestamp?.toDate ? format(msg.timestamp.toDate(), 'p') : '...'}
                                </span>
                                {isMe && <CheckCheck size={10} className={cn(msg.read ? "text-primary" : "text-muted-foreground opacity-30")} />}
                            </div>
                        </div>
                    )
                })
            )}
        </div>
        <div ref={messagesEndRef} className="h-4" />

        {/* Typing Indicator */}
        {otherIsTyping && (
          <div className="flex items-center gap-2 px-6 py-2">
            <div className="flex gap-1 items-center">
              <span className="size-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="size-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="size-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
              {otherParticipant?.name?.split(' ')[0] || 'Typing'} is transmitting...
            </span>
          </div>
        )}
      </main>

      <footer className="fixed bottom-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-xl border-t border-border/50 p-6 pb-10">

        {/* Booking inactive banner */}
        {!isChatActive && (
          <div className="mb-4 flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-secondary/60 border border-border/50">
            <X size={14} className="text-muted-foreground opacity-60 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
              Chat closed — mission {missionData?.status || 'ended'}
            </span>
          </div>
        )}

        {isChatActive && (
          <div className="flex gap-2 mb-6 overflow-x-auto no-scrollbar pb-1">
            {amIProvider ? (
                ["On My Way", "At Location", "Mission Accomplished", "Synchronized"].map(reply => (
                    <button key={reply} onClick={() => handleSendMessage(reply)} className="whitespace-nowrap h-9 px-5 rounded-full bg-primary/5 border border-primary/20 text-[9px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all active:scale-95 shadow-sm">{reply}</button>
                ))
            ) : (
                ["Status Update?", "Almost Ready", "Perfect Node", "Acknowledged"].map(reply => (
                    <button key={reply} onClick={() => handleSendMessage(reply)} className="whitespace-nowrap h-9 px-5 rounded-full bg-secondary/50 border border-border/50 text-[9px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all active:scale-95 shadow-sm">{reply}</button>
                ))
            )}
          </div>
        )}

        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" disabled={!isChatActive} className="size-12 rounded-2xl bg-secondary/50 text-muted-foreground hover:bg-primary hover:text-white transition-all active:scale-90 disabled:opacity-30 disabled:cursor-not-allowed">
                <Camera size={22} />
            </Button>
            
            <div className="flex-1 relative group">
                <Input 
                    value={newMessage}
                    onChange={(e) => handleTypingInput(e.target.value)}
                    onKeyDown={(e) => { if(e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(newMessage); } }}
                    placeholder={isChatActive ? "Enter message..." : "Chat closed"} 
                    disabled={!isChatActive}
                    className="h-14 rounded-2xl bg-secondary/50 border-none pl-6 pr-12 font-medium text-sm focus-visible:ring-1 focus-visible:ring-primary/20 shadow-inner disabled:opacity-40 disabled:cursor-not-allowed"
                />
                {isChatActive && (
                  <button className="absolute right-4 top-1/2 -translate-y-1/2 text-primary hover:scale-110 transition-transform">
                      <Mic size={18} />
                  </button>
                )}
            </div>

            <Button size="icon" onClick={() => handleSendMessage(newMessage)} disabled={isSending || !newMessage.trim() || !isChatActive} className="size-14 rounded-2xl bg-primary hover:bg-red-600 shadow-xl shadow-primary/30 active:scale-90 transition-all disabled:opacity-40">
                <Send size={22} className={cn(isSending && "animate-pulse")} />
            </Button>
        </div>
      </footer>
    </div>
  );
}
