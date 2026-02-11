'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useUser, useFirestore, useCollection, useDoc } from '@/firebase';
import {
  collection,
  query,
  orderBy,
  doc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { ArrowLeft, Info, Phone, Send, Smile, Plus, Check, CheckCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { sendChatNotification } from '@/ai/flows/chat-flow';
import { VerifiedBadge } from '@/components/ui/verified-badge';
import { playNotificationSound } from '@/lib/sound';


type Message = {
  id: string;
  senderId: string;
  text: string;
  timestamp: any;
  read: boolean;
};

type Participant = {
    name: string;
    avatarUrl?: string;
    isVerified?: boolean;
}

type ChatSession = {
    id: string;
    rideId: string;
    userId: string;
    driverId?: string; // For rides
    agentId?: string; // For deliveries
    participants: {
        [key: string]: Participant;
    }
}

const quickReplies = ["I'm here", "Where are you?", "Be there soon", "Ok, thanks"];

export default function ChatPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const params = useParams();
  const chatId = params.chatId as string;
  const firestore = useFirestore();

  const [newMessage, setNewMessage] = useState('');
  const [chatSession, setChatSession] = useState<ChatSession | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const chatRef = doc(firestore, 'chats', chatId);
  const { data: chatData, isLoading: isChatLoading } = useDoc<ChatSession>(chatRef);

  const messagesQuery = query(
    collection(firestore, 'chats', chatId, 'messages'),
    orderBy('timestamp', 'asc')
  );
  const { data: messages, isLoading: areMessagesLoading } = useCollection<Message>(messagesQuery);
  
  useEffect(() => {
    if (chatData) {
      setChatSession(chatData);
    }
  }, [chatData]);

  // Handle incoming message sound
  useEffect(() => {
    if (!messages || messages.length === 0) return;
    
    const lastMessage = messages[messages.length - 1];
    // If the last message is new and not from the current user, play the sound
    if (lastMessage.senderId !== user?.uid && lastMessage.id !== '_init') {
        playNotificationSound();
    }
  }, [messages?.length, user?.uid]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || !user || !chatSession) return;
    
    const messageData = {
      senderId: user.uid,
      text: text,
      timestamp: serverTimestamp(),
      read: false,
    };
    
    const messagesCol = collection(firestore, 'chats', chatId, 'messages');
    await addDoc(messagesCol, messageData);
    setNewMessage('');

    // Send notification to the other user
    const recipientId = Object.keys(chatSession.participants).find(id => id !== user.uid);
    if (!recipientId) return;

    const senderName = user.displayName || 'Eatalyft User';
    
    // We don't await this, let it run in the background
    sendChatNotification({
        recipientId,
        senderName,
        message: text,
        chatId: chatId,
    }).catch(console.error);

  };

  const isSentByCurrentUser = (senderId: string) => user?.uid === senderId;
  
  const otherParticipantId = user && chatSession ? Object.keys(chatSession.participants).find(id => id !== user.uid) : null;
  const otherParticipant = otherParticipantId ? chatSession?.participants[otherParticipantId] : null;

  if (isUserLoading || isChatLoading) {
    return <div className="flex h-screen items-center justify-center bg-background">Loading chat...</div>;
  }
  
  if (!user) {
    router.push('/login');
    return null;
  }
  
  if (!chatSession && !isChatLoading) {
     return <div className="flex h-screen items-center justify-center bg-background">Chat not found.</div>;
  }


  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background font-body antialiased">
      <header className="z-20 flex shrink-0 items-center justify-between gap-4 border-b border-border bg-background p-4">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>

        {otherParticipant && (
            <div className="flex flex-1 items-center gap-3 overflow-hidden">
                <div className="relative shrink-0">
                <Avatar className="size-12 border-2 border-border">
                    <AvatarImage src={otherParticipant.avatarUrl} alt={otherParticipant.name} />
                    <AvatarFallback>{otherParticipant.name[0]}</AvatarFallback>
                </Avatar>
                {otherParticipant.isVerified && <VerifiedBadge className="absolute -bottom-1 -right-1" />}
                <div className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-background bg-green-500"></div>
                </div>
                <div className="flex min-w-0 flex-col">
                    <h2 className="truncate text-lg font-bold leading-tight text-foreground">{otherParticipant.name}</h2>
                    <p className="truncate text-sm text-muted-foreground">Active now</p>
                </div>
            </div>
        )}
        
        <a href="tel:+237676998732" className="flex items-center justify-center size-10 rounded-full hover:bg-accent text-muted-foreground transition-colors">
          <Phone />
        </a>
      </header>

      <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-6 w-full max-w-3xl mx-auto">
        {areMessagesLoading && <p>Loading messages...</p>}
        {messages?.map((msg, index) => {
            const isSent = isSentByCurrentUser(msg.senderId);
            const prevMsg = messages[index-1];
            // Check if we should show the avatar (if the sender is different from the previous one)
            const showAvatar = !prevMsg || prevMsg.senderId !== msg.senderId;

            return (
                 <div key={msg.id} className={cn("flex items-end gap-3 w-full", isSent && 'flex-row-reverse')}>
                    { !isSent && (
                        <div className="size-8 shrink-0">
                         {showAvatar && otherParticipant && (
                            <Avatar className="size-8">
                                <AvatarImage src={otherParticipant.avatarUrl} />
                                <AvatarFallback>{otherParticipant.name[0]}</AvatarFallback>
                            </Avatar>
                        )}
                        </div>
                    )}
                    <div className={cn("flex flex-col gap-1 max-w-[80%]", isSent && 'items-end')}>
                        <div className={cn(
                            "p-3.5 rounded-2xl text-base leading-relaxed shadow-sm",
                             isSent ? 'bg-primary text-primary-foreground rounded-br-none' : 'bg-secondary text-secondary-foreground rounded-bl-none'
                        )}>
                            <p>{msg.text}</p>
                        </div>
                        <div className="flex items-center gap-1">
                            <span className="text-xs text-muted-foreground">
                                {msg.timestamp ? format(msg.timestamp.toDate(), 'p') : 'sending...'}
                            </span>
                            {isSent && (
                                msg.read ? <CheckCheck className="text-primary h-4 w-4"/> : <Check className="h-4 w-4 text-muted-foreground"/>
                            )}
                        </div>
                    </div>
                 </div>
            )
        })}
        <div ref={messagesEndRef} />
      </main>

      <footer className="shrink-0 z-20 border-t border-border bg-background pb-safe">
        <div className="flex gap-2 px-4 py-3 overflow-x-auto no-scrollbar">
          {quickReplies.map(reply => (
            <button key={reply} onClick={() => handleSendMessage(reply)} className="shrink-0 h-8 px-4 rounded-full bg-secondary border border-transparent hover:border-primary/50 text-foreground text-sm font-medium transition-all whitespace-nowrap">
              {reply}
            </button>
          ))}
        </div>
        <div className="px-4 pb-4 pt-1 flex items-end gap-2">
          <Button variant="secondary" size="icon" className="size-12 shrink-0 rounded-full">
            <Plus />
          </Button>
          <div className="flex-1 min-h-[48px] bg-secondary rounded-2xl flex items-center px-4 py-2 gap-2 border border-transparent focus-within:border-primary/50 transition-colors">
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSendMessage(newMessage)}
              className="bg-transparent border-none placeholder:text-muted-foreground/80 flex-1 focus:ring-0 text-base p-0 font-body h-auto"
              placeholder="Type a message..."
            />
            <button className="text-muted-foreground hover:text-foreground transition-colors p-1">
              <Smile />
            </button>
          </div>
          <Button size="icon" onClick={() => handleSendMessage(newMessage)} className="size-12 shrink-0 rounded-full shadow-lg shadow-primary/25 transition-transform active:scale-95">
            <Send />
          </Button>
        </div>
      </footer>
    </div>
  );
}
