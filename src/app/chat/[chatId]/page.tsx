'use client';

/**
 * @fileOverview Universal Mission Coordination Terminal v2.0
 *
 * Additions over v1:
 *  - Voice notes (MediaRecorder → S3 upload → playback)
 *  - Location sharing (Geolocation API → map preview)
 *  - Extended message schema: text | voice | location
 *  - UUID-based deduplication (WS + FCM never duplicate)
 *  - IndexedDB offline queue (messages queued when offline)
 *  - Message delivery status: sent → delivered → read
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useCollection, useDoc, useMemoFirebase } from '@/firebase';
import { useSocket } from '@/hooks/use-socket';
import { useVoiceRecorder } from '@/hooks/use-voice-recorder';
import { useChatOfflineQueue } from '@/hooks/use-chat-offline-queue';
import { sendChatNotification } from '@/ai/flows/chat-flow';
import { VoiceMessage } from '@/components/chat/voice-message';
import { LocationMessage } from '@/components/chat/location-message';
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
  type DocumentReference,
  type DocumentData,
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import {
  ArrowLeft,
  Phone,
  Send,
  Mic,
  MicOff,
  CheckCheck,
  Wrench,
  ChevronLeft,
  ShieldCheck,
  CheckCircle2,
  X,
  Baby,
  Car,
  Package,
  Utensils,
  MessageSquare,
  MapPin,
  AlertTriangle,
  WifiOff,
  Loader2,
  Square,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { playNotificationSound } from '@/lib/sound';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';

const ACTIVE_BOOKING_STATUSES = new Set(['accepted', 'ongoing', 'matched', 'in_progress', 'active', 'assigned']);

// ── Unique message ID (no external dep) ──────────────────────────────────────
function uuid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

// ── Format milliseconds as m:ss ──────────────────────────────────────────────
function fmtMs(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, '0')}`;
}

type MessageType = 'text' | 'voice' | 'location';

type Message = {
  id: string;
  senderId: string;
  type?: MessageType;
  text?: string;
  voice_url?: string;
  location?: { lat: number; lng: number };
  timestamp: any;
  read: boolean;
  status?: 'sent' | 'delivered' | 'read';
  messageId?: string;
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

// ── WS message with full multimedia payload ───────────────────────────────────
type WsMessage = {
  chatId: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text?: string;
  voice_url?: string;
  location?: { lat: number; lng: number };
  timestamp: number;
  messageId: string;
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
  const [wsMessages, setWsMessages] = useState<WsMessage[]>([]);
  const [isCallLoading, setIsCallLoading] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Deduplication: set of messageIds we have already processed via WS or Firestore
  const seenMessageIds = useRef<Set<string>>(new Set());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isValidId = rawChatId && rawChatId !== 'undefined';

  const chatRef = useMemoFirebase(
    () => (firestore && isValidId) ? doc(firestore, 'chats', rawChatId) : null,
    [firestore, rawChatId, isValidId]
  );
  const { data: chat, isLoading: isChatLoading } = useDoc<ChatSession>(chatRef);

  const otherParticipantId = chat?.participants?.find(id => id !== user?.uid);

  const messagesQuery = useMemoFirebase(() => {
    if (!firestore || !isValidId) return null;
    return query(collection(firestore, 'chats', rawChatId, 'messages'), orderBy('timestamp', 'asc'));
  }, [firestore, rawChatId, isValidId]);
  const { data: messages, isLoading: areMessagesLoading } = useCollection<Message>(messagesQuery);

  // ── Online/offline status ────────────────────────────────────────────────
  useEffect(() => {
    const setOnline = () => setIsOnline(true);
    const setOffline = () => setIsOnline(false);
    window.addEventListener('online', setOnline);
    window.addEventListener('offline', setOffline);
    return () => { window.removeEventListener('online', setOnline); window.removeEventListener('offline', setOffline); };
  }, []);

  // ── Mission intel ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!chat || !firestore) return;
    const fetchMission = async () => {
      let ref: DocumentReference<DocumentData> | null = null;
      if (chat.handymanJobId) ref = doc(firestore, 'handyman_jobs', chat.handymanJobId);
      else if (chat.nannyJobId) ref = doc(firestore, 'nanny_jobs', chat.nannyJobId);
      else if (chat.rideId) ref = doc(firestore, 'rides', chat.rideId);
      else if (chat.parcelId) ref = doc(firestore, 'parcels', chat.parcelId);
      else if (chat.foodOrderId) ref = doc(firestore, 'food_orders', chat.foodOrderId);
      if (ref) {
        const snap = await getDoc(ref);
        if (snap.exists()) setMissionData({ id: snap.id, ...snap.data() });
      }
    };
    fetchMission();
  }, [chat, firestore]);

  // ── Core send function (used by both online and offline queue) ────────────
  const sendMessagePayload = useCallback(async (payload: Record<string, any>): Promise<boolean> => {
    if (!user || !isValidId || !firestore) return false;
    try {
      const messagesCol = collection(firestore, 'chats', rawChatId, 'messages');
      await addDoc(messagesCol, {
        senderId: user.uid,
        type: payload.type || 'text',
        ...(payload.text ? { text: payload.text } : {}),
        ...(payload.voice_url ? { voice_url: payload.voice_url } : {}),
        ...(payload.location ? { location: payload.location } : {}),
        timestamp: serverTimestamp(),
        read: false,
        status: 'sent',
        messageId: payload.messageId,
      });

      const lastMessageText =
        payload.type === 'voice' ? '🎵 Voice message' :
        payload.type === 'location' ? '📍 Location shared' :
        payload.text || '';

      updateDoc(doc(firestore, 'chats', rawChatId), {
        lastMessage: { text: lastMessageText, senderId: user.uid, timestamp: serverTimestamp() },
        updatedAt: serverTimestamp(),
        ...(otherParticipantId
          ? { [`unreadCounts.${otherParticipantId}`]: (chat?.unreadCounts?.[otherParticipantId] ?? 0) + 1 }
          : {}),
      });

      // WebSocket instant relay
      if (socket && otherParticipantId) {
        const myName = chat?.participantsData?.[user.uid]?.name || 'EataLyft User';
        socket.emit('chat:message', {
          chatId: rawChatId,
          senderId: user.uid,
          senderName: myName,
          type: payload.type || 'text',
          text: payload.text,
          voice_url: payload.voice_url,
          location: payload.location,
          recipientId: otherParticipantId,
          messageId: payload.messageId,
        });
      }

      // FCM push (fire-and-forget)
      if (otherParticipantId) {
        const myName = chat?.participantsData?.[user.uid]?.name || 'EataLyft User';
        sendChatNotification({
          recipientId: otherParticipantId,
          senderName: myName,
          message: payload.type === 'voice' ? '__voice__' :
                   payload.type === 'location' ? '__location__' :
                   payload.text || '',
          chatId: rawChatId,
        }).catch(() => {});
      }

      return true;
    } catch {
      return false;
    }
  }, [user, isValidId, firestore, rawChatId, otherParticipantId, chat, socket]);

  // ── Offline queue ────────────────────────────────────────────────────────
  const { enqueue, pendingCount, isFlushing } = useChatOfflineQueue(sendMessagePayload);

  // ── Dispatch any message (online: direct, offline: queued) ───────────────
  const dispatchMessage = useCallback(async (payload: Record<string, any>) => {
    const msgId = payload.messageId || uuid();
    const fullPayload = { ...payload, messageId: msgId };

    // Mark as seen immediately so dedup ignores it when Firestore echoes it back
    seenMessageIds.current.add(msgId);

    if (!isOnline) {
      await enqueue(rawChatId, fullPayload);
      toast({ title: 'Queued', description: 'Message will be sent when you reconnect.' });
      return;
    }
    const ok = await sendMessagePayload(fullPayload);
    if (!ok) {
      await enqueue(rawChatId, fullPayload);
      toast({ title: 'Queued', description: 'Message queued — will retry automatically.' });
    }
  }, [isOnline, rawChatId, enqueue, sendMessagePayload, toast]);

  // ── Voice recorder ────────────────────────────────────────────────────────
  const { state: recState, durationMs, startRecording, stopAndUpload, cancelRecording } =
    useVoiceRecorder({
      maxDurationMs: 60_000,
      getIdToken: async () => user?.getIdToken(),
    });

  const handleVoiceSend = useCallback(async () => {
    const url = await stopAndUpload();
    if (!url) {
      toast({ variant: 'destructive', title: 'Upload Failed', description: 'Voice note could not be uploaded. Try again.' });
      return;
    }
    setIsSending(true);
    try {
      await dispatchMessage({ type: 'voice', voice_url: url, messageId: uuid() });
    } finally {
      setIsSending(false);
    }
  }, [stopAndUpload, dispatchMessage, toast]);

  // ── Location sharing ──────────────────────────────────────────────────────
  const handleShareLocation = useCallback(() => {
    if (!navigator.geolocation) {
      toast({ variant: 'destructive', title: 'GPS Unavailable', description: 'Your device does not support location sharing.' });
      return;
    }
    setIsSharingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setIsSharingLocation(false);
        await dispatchMessage({ type: 'location', location: { lat, lng }, messageId: uuid() });
      },
      (err) => {
        setIsSharingLocation(false);
        const msg =
          err.code === 1 ? 'Location permission denied. Enable it in your browser settings.' :
          err.code === 2 ? 'Location unavailable. Please try again.' :
          'Location timed out. Please try again.';
        toast({ variant: 'destructive', title: 'Location Error', description: msg });
      },
      { timeout: 10_000, maximumAge: 30_000, enableHighAccuracy: true }
    );
  }, [dispatchMessage, toast]);

  // ── Text send ─────────────────────────────────────────────────────────────
  const handleSendMessage = useCallback(async (text: string) => {
    const msgText = text.trim();
    if (!msgText || !user || !isValidId || !firestore) return;
    setIsSending(true);
    setNewMessage('');
    if (socket && otherParticipantId) {
      socket.emit('chat:typing', { chatId: rawChatId, senderId: user.uid, isTyping: false });
    }
    try {
      await dispatchMessage({ type: 'text', text: msgText, messageId: uuid() });
    } finally {
      setIsSending(false);
    }
  }, [user, isValidId, firestore, socket, otherParticipantId, rawChatId, dispatchMessage]);

  // ── WebSocket listeners ────────────────────────────────────────────────────
  useEffect(() => {
    if (!socket || !isValidId) return;
    socket.emit('chat:join', { chatId: rawChatId });

    const handleWsMessage = (payload: WsMessage) => {
      if (payload.chatId !== rawChatId) return;
      if (payload.senderId === user?.uid) return;
      // Deduplication — ignore if already shown via optimistic update
      if (payload.messageId && seenMessageIds.current.has(payload.messageId)) return;
      if (payload.messageId) seenMessageIds.current.add(payload.messageId);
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

  // ── Scroll + sound on new Firestore messages ────────────────────────────
  useEffect(() => {
    if (!messages || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (last.senderId !== user?.uid && last.id !== '_init') playNotificationSound();
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, user?.uid]);

  // ── Mark messages read ─────────────────────────────────────────────────
  useEffect(() => {
    if (!firestore || !user || !isValidId || !messages || messages.length === 0) return;
    const markRead = async () => {
      try {
        const unread = messages.filter(m => m.senderId !== user.uid && !m.read && m.id !== '_init');
        if (unread.length > 0) {
          const batch = writeBatch(firestore);
          unread.forEach(m => batch.update(doc(firestore, 'chats', rawChatId, 'messages', m.id), { read: true, status: 'read' }));
          await batch.commit();
        }
        await updateDoc(doc(firestore, 'chats', rawChatId), { [`unreadCounts.${user.uid}`]: 0 });
      } catch {}
    };
    markRead();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firestore, user?.uid, isValidId, messages?.length]);

  // ── Typing indicator ──────────────────────────────────────────────────────
  const handleTypingInput = useCallback((value: string) => {
    setNewMessage(value);
    if (!socket || !otherParticipantId) return;
    socket.emit('chat:typing', { chatId: rawChatId, senderId: user?.uid, isTyping: value.length > 0 });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('chat:typing', { chatId: rawChatId, senderId: user?.uid, isTyping: false });
    }, 3000);
  }, [socket, rawChatId, user?.uid, otherParticipantId]);

  // ── Call ──────────────────────────────────────────────────────────────────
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
        toast({ variant: 'destructive', title: 'Call Unavailable', description: data.message || 'Phone number unavailable.' });
        return;
      }
      window.location.href = `tel:${data.phone}`;
    } catch {
      toast({ variant: 'destructive', title: 'Call Failed', description: 'Unable to initiate call.' });
    } finally {
      setIsCallLoading(false);
    }
  };

  // ── Finish mission ────────────────────────────────────────────────────────
  const handleFinishMission = async () => {
    if (!firestore || !user || !missionData || isFinishing) return;
    setIsFinishing(true);
    try {
      const type = chat?.handymanJobId ? 'handyman' : chat?.nannyJobId ? 'nanny' : 'ride';
      const missionCol = type === 'handyman' ? 'handyman_jobs' : type === 'nanny' ? 'nanny_jobs' : 'rides';
      const partnerCol = type === 'handyman' ? 'handymen' : type === 'nanny' ? 'nannies' : 'drivers';
      await updateDoc(doc(firestore, missionCol, missionData.id), { status: 'completed', completedAt: serverTimestamp() });
      await updateDoc(doc(firestore, partnerCol, user.uid), { availability: 'available', currentJobId: null, updatedAt: serverTimestamp() });
      toast({ title: 'Mission Accomplished ✅', description: 'Successfully synchronized with the global ledger.' });
      handleSendMessage('🏁 Mission Protocol Complete. Thank you for your trust.');
    } catch (error) {
      toast({ variant: 'destructive', title: 'Finalization Failed', description: (error as Error).message });
    } finally {
      setIsFinishing(false);
    }
  };

  // ── Derived ───────────────────────────────────────────────────────────────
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

  // ── Loading / error states ────────────────────────────────────────────────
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

  const otherParticipant = otherParticipantId
    ? chat.participantsData?.[otherParticipantId]
    : { name: 'Eatalyft Client', role: 'user' };
  const myRole = chat.participantsData?.[user!.uid]?.role || 'user';
  const amIProvider = ['handyman', 'nanny', 'driver', 'agent'].includes(myRole);
  const isRecording = recState === 'recording';
  const isVoiceUploading = recState === 'uploading';

  return (
    <div className="flex h-screen flex-col bg-background font-display text-foreground selection:bg-primary selection:text-white animate-in fade-in duration-1000 overflow-hidden">

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50 pt-12 pb-4 px-6 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="rounded-full size-10 bg-secondary/50 active:scale-90 transition-all" onClick={() => router.back()}>
            <ChevronLeft size={24} className="text-primary -ml-1" />
          </Button>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Avatar className="size-11 border-2 border-primary/20 p-0.5 shadow-xl">
                <AvatarImage src={otherParticipant?.avatarUrl} className="object-cover" />
                <AvatarFallback className="font-black bg-secondary text-primary">{otherParticipant?.name?.[0] || '?'}</AvatarFallback>
              </Avatar>
              <div className={cn(
                "absolute -bottom-0.5 -right-0.5 size-3.5 border-2 border-background rounded-full shadow-sm",
                isConnected ? "bg-green-500" : "bg-amber-500"
              )} />
            </div>
            <div className="flex flex-col">
              <h2 className="text-base font-black uppercase tracking-tighter leading-none">{otherParticipant?.name}</h2>
              <div className="flex items-center gap-1.5 mt-1.5">
                <div className={cn("size-1.5 rounded-full", isConnected ? "bg-primary animate-pulse" : "bg-amber-500")} />
                <span className={cn("text-[9px] font-black uppercase tracking-widest", isConnected ? "text-primary" : "text-amber-500")}>
                  {otherParticipant?.role?.replace('_', ' ') || 'Client'} • {isConnected ? 'Active' : 'Connecting'}
                </span>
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
              size="icon" variant="ghost"
              onClick={handleCallUser}
              disabled={isCallLoading}
              className="rounded-xl size-10 bg-secondary/50 text-foreground hover:bg-primary hover:text-white transition-all disabled:opacity-40"
            >
              <Phone size={20} className={cn(isCallLoading && 'animate-pulse')} />
            </Button>
          )}
        </div>
      </header>

      {/* ── Offline / queue banner ─────────────────────────────────────────── */}
      {(!isOnline || pendingCount > 0) && (
        <div className={cn(
          "fixed top-[104px] left-0 right-0 z-40 flex items-center justify-center gap-2 py-2 px-4 text-[9px] font-black uppercase tracking-widest",
          !isOnline ? "bg-amber-500/10 text-amber-500 border-b border-amber-500/20" : "bg-primary/10 text-primary border-b border-primary/20"
        )}>
          {!isOnline ? <WifiOff size={10} /> : isFlushing ? <Loader2 size={10} className="animate-spin" /> : null}
          {!isOnline
            ? `Offline — ${pendingCount > 0 ? `${pendingCount} message${pendingCount > 1 ? 's' : ''} queued` : 'messages will be queued'}`
            : `Syncing ${pendingCount} queued message${pendingCount > 1 ? 's' : ''}...`
          }
        </div>
      )}

      {/* ── Message list ──────────────────────────────────────────────────── */}
      <main className={cn(
        "flex-1 px-6 overflow-y-auto no-scrollbar flex flex-col gap-6 pb-44",
        (!isOnline || pendingCount > 0) ? "mt-36" : "mt-28"
      )}>
        <div className="flex justify-center my-2">
          <span className="text-[9px] font-black uppercase tracking-[0.3em] text-muted-foreground bg-secondary/50 px-4 py-1.5 rounded-full border border-border/50">
            Today • {format(new Date(), 'MMM d')}
          </span>
        </div>

        {/* Mission card */}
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
              <Badge variant={missionData.status === 'completed' ? 'default' : 'outline'} className={cn(
                'text-[8px] font-black uppercase tracking-widest h-5',
                missionData.status === 'completed' ? 'bg-green-500 text-white border-none' : 'border-primary/20 text-primary bg-primary/5'
              )}>
                {missionData.status?.replace('_', ' ')}
              </Badge>
              <span className="text-[8px] font-mono opacity-40 uppercase">Ref: {missionData.id.substring(0, 6)}</span>
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex flex-col gap-6">
          {areMessagesLoading ? (
            <div className="flex items-center justify-center h-40"><LoadingSpinner /></div>
          ) : (
            messages?.filter(m => m.id !== '_init').map((msg, index) => {
              const isMe = msg.senderId === user!.uid;
              const prevMsg = messages[index - 1];
              const showMeta = !prevMsg || prevMsg.senderId !== msg.senderId;
              const msgType: MessageType = msg.type || 'text';

              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1 max-w-[85%] animate-in slide-in-from-bottom-2 duration-500",
                    isMe ? "ml-auto items-end" : "items-start"
                  )}
                >
                  {showMeta && (
                    <span className="text-[9px] font-black uppercase tracking-widest opacity-30 px-1 mb-1">
                      {isMe ? 'Sent Node' : 'Client Node'}
                    </span>
                  )}

                  {/* Text bubble */}
                  {msgType === 'text' && (
                    <div className={cn(
                      "p-4 rounded-[1.5rem] text-sm font-medium leading-relaxed shadow-sm transition-all hover:shadow-md",
                      isMe
                        ? "bg-primary text-white rounded-tr-none shadow-primary/10"
                        : "bg-secondary/50 text-foreground rounded-tl-none border border-border/50"
                    )}>
                      <p>{msg.text}</p>
                    </div>
                  )}

                  {/* Voice bubble */}
                  {msgType === 'voice' && msg.voice_url && (
                    <VoiceMessage url={msg.voice_url} isMine={isMe} />
                  )}

                  {/* Location bubble */}
                  {msgType === 'location' && msg.location && (
                    <LocationMessage lat={msg.location.lat} lng={msg.location.lng} isMine={isMe} />
                  )}

                  {/* Timestamp + read receipt */}
                  <div className="flex items-center gap-1.5 px-1 mt-1">
                    <span className="text-[8px] font-bold opacity-30 uppercase">
                      {msg.timestamp?.toDate ? format(msg.timestamp.toDate(), 'p') : '...'}
                    </span>
                    {isMe && (
                      <CheckCheck size={10} className={cn(
                        msg.read || msg.status === 'read' ? "text-primary" : "text-muted-foreground opacity-30"
                      )} />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div ref={messagesEndRef} className="h-4" />

        {/* Typing indicator */}
        {otherIsTyping && (
          <div className="flex items-center gap-2 px-1 py-2">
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

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-xl border-t border-border/50 p-6 pb-10">

        {/* Booking closed banner */}
        {!isChatActive && (
          <div className="mb-4 flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-secondary/60 border border-border/50">
            <X size={14} className="text-muted-foreground opacity-60 shrink-0" />
            <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
              Chat closed — mission {missionData?.status || 'ended'}
            </span>
          </div>
        )}

        {/* Voice recording in-progress banner */}
        {isRecording && (
          <div className="mb-4 flex items-center gap-3 py-3 px-4 rounded-2xl bg-primary/10 border border-primary/30 animate-pulse">
            <div className="size-2 rounded-full bg-primary animate-ping" />
            <span className="text-[10px] font-black uppercase tracking-widest text-primary flex-1">
              Recording {fmtMs(durationMs)} / 1:00
            </span>
            <div className="w-20 h-1.5 rounded-full bg-primary/20 overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all"
                style={{ width: `${Math.min((durationMs / 60_000) * 100, 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Quick replies */}
        {isChatActive && !isRecording && (
          <div className="flex gap-2 mb-6 overflow-x-auto no-scrollbar pb-1">
            {amIProvider ? (
              ['On My Way', 'At Location', 'Mission Accomplished', 'Synchronized'].map(reply => (
                <button
                  key={reply}
                  onClick={() => handleSendMessage(reply)}
                  className="whitespace-nowrap h-9 px-5 rounded-full bg-primary/5 border border-primary/20 text-[9px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all active:scale-95 shadow-sm"
                >
                  {reply}
                </button>
              ))
            ) : (
              ['Status Update?', 'Almost Ready', 'Perfect Node', 'Acknowledged'].map(reply => (
                <button
                  key={reply}
                  onClick={() => handleSendMessage(reply)}
                  className="whitespace-nowrap h-9 px-5 rounded-full bg-secondary/50 border border-border/50 text-[9px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all active:scale-95 shadow-sm"
                >
                  {reply}
                </button>
              ))
            )}
          </div>
        )}

        {/* Input row */}
        <div className="flex items-center gap-3">

          {/* Location share */}
          <Button
            variant="ghost" size="icon"
            disabled={!isChatActive || isSharingLocation || isRecording}
            onClick={handleShareLocation}
            title="Share location"
            className="size-12 rounded-2xl bg-secondary/50 text-muted-foreground hover:bg-primary hover:text-white transition-all active:scale-90 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {isSharingLocation
              ? <Loader2 size={20} className="animate-spin" />
              : <MapPin size={20} />
            }
          </Button>

          {/* Text input */}
          <div className="flex-1 relative group">
            <Input
              ref={inputRef}
              value={newMessage}
              onChange={(e) => handleTypingInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(newMessage);
                }
              }}
              placeholder={
                !isChatActive ? 'Chat closed' :
                isRecording ? 'Recording voice note...' :
                isVoiceUploading ? 'Uploading voice note...' :
                'Enter message...'
              }
              disabled={!isChatActive || isRecording || isVoiceUploading}
              className="h-14 rounded-2xl bg-secondary/50 border-none pl-6 pr-4 font-medium text-sm focus-visible:ring-1 focus-visible:ring-primary/20 shadow-inner disabled:opacity-40 disabled:cursor-not-allowed"
            />
          </div>

          {/* Voice / Send button */}
          {isChatActive && newMessage.trim() === '' && !isVoiceUploading ? (
            isRecording ? (
              <div className="flex gap-2">
                {/* Cancel */}
                <Button
                  size="icon" variant="ghost"
                  onClick={cancelRecording}
                  className="size-12 rounded-2xl bg-secondary/50 text-muted-foreground hover:bg-destructive hover:text-white transition-all active:scale-90"
                >
                  <X size={20} />
                </Button>
                {/* Stop & send */}
                <Button
                  size="icon"
                  onClick={handleVoiceSend}
                  className="size-14 rounded-2xl bg-primary hover:bg-red-600 shadow-xl shadow-primary/30 active:scale-90 transition-all"
                >
                  <Square size={18} className="fill-white text-white" />
                </Button>
              </div>
            ) : (
              <Button
                size="icon"
                onClick={startRecording}
                disabled={!isChatActive}
                title="Record voice note"
                className="size-14 rounded-2xl bg-secondary/50 hover:bg-primary hover:text-white text-muted-foreground shadow-sm active:scale-90 transition-all disabled:opacity-30"
              >
                <Mic size={22} />
              </Button>
            )
          ) : (
            <Button
              size="icon"
              onClick={() => handleSendMessage(newMessage)}
              disabled={isSending || !newMessage.trim() || !isChatActive || isVoiceUploading}
              className="size-14 rounded-2xl bg-primary hover:bg-red-600 shadow-xl shadow-primary/30 active:scale-90 transition-all disabled:opacity-40"
            >
              {isSending || isVoiceUploading
                ? <Loader2 size={22} className="animate-spin" />
                : <Send size={22} />
              }
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
