'use client';

/**
 * @fileOverview /admin/whatsapp/crm — WhatsApp CRM Dashboard
 *
 * Two-column layout:
 *   LEFT  — searchable conversation list, real-time via socket
 *   RIGHT — chat thread with bubble UI + send form
 *
 * Real-time: wa:message:new / wa:message:status from Socket.IO 'admin' room.
 */

import React, {
  useState, useEffect, useRef, useCallback, useLayoutEffect,
} from 'react';
import { formatDistanceToNow } from 'date-fns';
import { useAdmin } from '@/hooks/use-admin';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  MessageSquare,
  Send,
  Loader2,
  Search,
  RefreshCw,
  CheckCheck,
  Check,
  Circle,
  ArrowLeft,
  User,
  Phone,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ── Types ──────────────────────────────────────────────────────────────────── */

type MessageDirection = 'incoming' | 'outgoing';
type MessageType = 'text' | 'image' | 'audio' | 'video' | 'document' | 'interactive' | 'unknown';
type MessageStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
type ConversationStatus = 'open' | 'pending' | 'resolved';

interface WaMessage {
  id: string;
  wa_id: string;
  wam_id: string | null;
  direction: MessageDirection;
  type: MessageType;
  text: string | null;
  status: MessageStatus;
  timestamp: string;
  createdAt: string;
}

interface WaConversation {
  id: string;
  wa_id: string;
  display_name: string | null;
  last_message: string;
  last_message_at: string;
  unread_count: number;
  assigned_agent: string | null;
  tags: string[];
  status: ConversationStatus;
}

/* ── Status icons ────────────────────────────────────────────────────────────── */

function StatusIcon({ status }: { status: MessageStatus }) {
  if (status === 'read')      return <CheckCheck className="w-3.5 h-3.5 text-blue-500" />;
  if (status === 'delivered') return <CheckCheck className="w-3.5 h-3.5 text-muted-foreground" />;
  if (status === 'sent')      return <Check className="w-3.5 h-3.5 text-muted-foreground" />;
  if (status === 'failed')    return <Circle className="w-3.5 h-3.5 text-red-500" />;
  return null;
}

/* ── Conversation status badge ──────────────────────────────────────────────── */

const STATUS_MAP: Record<ConversationStatus, { label: string; cls: string }> = {
  open:     { label: 'Open',     cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-200' },
  pending:  { label: 'Pending',  cls: 'bg-amber-500/15   text-amber-700   border-amber-200'   },
  resolved: { label: 'Resolved', cls: 'bg-slate-500/15   text-slate-600   border-slate-200'   },
};

function ConvStatusBadge({ status }: { status: ConversationStatus }) {
  const m = STATUS_MAP[status] ?? STATUS_MAP.open;
  return <Badge className={cn('border text-[10px] px-1.5 py-0 h-4', m.cls)}>{m.label}</Badge>;
}

/* ── Relative time ───────────────────────────────────────────────────────────── */

function relTime(iso: string): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: false });
  } catch {
    return '';
  }
}

/* ── Contact display name ────────────────────────────────────────────────────── */

function contactName(conv: WaConversation): string {
  return conv.display_name || conv.wa_id;
}

/* ══════════════════════════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════════════════════════ */

export default function WhatsAppCrmPage() {
  const { isAdmin, isLoading: adminLoading } = useAdmin();
  const { toast } = useToast();

  /* ── Conversations ───────────────────────────────────────────────────────── */
  const [conversations, setConversations]   = useState<WaConversation[]>([]);
  const [convsLoading, setConvsLoading]     = useState(false);
  const [search, setSearch]                 = useState('');
  const [statusFilter, setStatusFilter]     = useState<string>('all');

  /* ── Selected conversation / thread ─────────────────────────────────────── */
  const [selected, setSelected]             = useState<WaConversation | null>(null);
  const [messages, setMessages]             = useState<WaMessage[]>([]);
  const [threadLoading, setThreadLoading]   = useState(false);

  /* ── Send ────────────────────────────────────────────────────────────────── */
  const [draft, setDraft]                   = useState('');
  const [sending, setSending]               = useState(false);

  /* ── Mobile panel toggle ─────────────────────────────────────────────────── */
  const [showThread, setShowThread]         = useState(false);

  const bottomRef  = useRef<HTMLDivElement>(null);
  const inputRef   = useRef<HTMLTextAreaElement>(null);

  /* ── Fetch conversations ─────────────────────────────────────────────────── */
  const fetchConversations = useCallback(async () => {
    setConvsLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await apiClient(`/api/whatsapp/conversations?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success) setConversations(data.conversations ?? []);
    } catch {
      toast({ title: 'Error', description: 'Could not load conversations.', variant: 'destructive' });
    } finally {
      setConvsLoading(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => { fetchConversations(); }, [fetchConversations]);

  /* ── Fetch thread ────────────────────────────────────────────────────────── */
  const fetchThread = useCallback(async (wa_id: string) => {
    setThreadLoading(true);
    try {
      const res = await apiClient(`/api/whatsapp/conversations/${encodeURIComponent(wa_id)}/messages`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success) setMessages(data.messages ?? []);
    } catch {
      toast({ title: 'Error', description: 'Could not load messages.', variant: 'destructive' });
    } finally {
      setThreadLoading(false);
    }
  }, [toast]);

  /* ── Select conversation ─────────────────────────────────────────────────── */
  const selectConversation = useCallback(async (conv: WaConversation) => {
    setSelected(conv);
    setMessages([]);
    setShowThread(true);
    await fetchThread(conv.wa_id);

    /* Mark read */
    apiClient(`/api/whatsapp/conversations/${encodeURIComponent(conv.wa_id)}/read`, {
      method: 'POST',
    }).catch(() => {});

    setConversations(prev =>
      prev.map(c => c.wa_id === conv.wa_id ? { ...c, unread_count: 0 } : c)
    );
  }, [fetchThread]);

  /* ── Auto-scroll to bottom ────────────────────────────────────────────────── */
  useLayoutEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  /* ── Send message ────────────────────────────────────────────────────────── */
  const handleSend = async () => {
    if (!selected || !draft.trim() || sending) return;
    const text = draft.trim();
    setDraft('');
    setSending(true);

    /* Optimistic UI */
    const optimistic: WaMessage = {
      id: `opt_${Date.now()}`,
      wa_id: selected.wa_id,
      wam_id: null,
      direction: 'outgoing',
      type: 'text',
      text,
      status: 'pending',
      timestamp: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimistic]);

    try {
      const res = await apiClient(
        `/api/whatsapp/conversations/${encodeURIComponent(selected.wa_id)}/messages`,
        { method: 'POST', body: JSON.stringify({ text }) },
      );
      const data = await res.json();
      if (data.success && data.message) {
        setMessages(prev => prev.map(m => m.id === optimistic.id ? data.message : m));
        setConversations(prev =>
          prev.map(c => c.wa_id === selected.wa_id
            ? { ...c, last_message: text, last_message_at: new Date().toISOString() }
            : c
          )
        );
      } else {
        setMessages(prev => prev.map(m => m.id === optimistic.id ? { ...m, status: 'failed' } : m));
        toast({ title: 'Send failed', description: data.error ?? 'Unknown error', variant: 'destructive' });
      }
    } catch {
      setMessages(prev => prev.map(m => m.id === optimistic.id ? { ...m, status: 'failed' } : m));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  /* ── Update conversation status ──────────────────────────────────────────── */
  const handleStatusChange = async (newStatus: ConversationStatus) => {
    if (!selected) return;
    try {
      await apiClient(
        `/api/whatsapp/conversations/${encodeURIComponent(selected.wa_id)}/status`,
        { method: 'PATCH', body: JSON.stringify({ status: newStatus }) },
      );
      setSelected(prev => prev ? { ...prev, status: newStatus } : prev);
      setConversations(prev =>
        prev.map(c => c.wa_id === selected.wa_id ? { ...c, status: newStatus } : c)
      );
    } catch {
      toast({ title: 'Error', description: 'Could not update status.', variant: 'destructive' });
    }
  };

  /* ── Socket.IO real-time ─────────────────────────────────────────────────── */
  useEffect(() => {
    let socket: import('socket.io-client').Socket | null = null;

    (async () => {
      try {
        const { getSocket } = await import('@/lib/socket');
        socket = getSocket();
        if (!socket) return;

        socket.on('wa:message:new', (payload: { conversation_id: string; message: WaMessage }) => {
          const { conversation_id, message } = payload;

          /* Append to thread if open */
          setSelected(current => {
            if (current?.wa_id === conversation_id) {
              setMessages(prev => {
                if (prev.some(m => m.id === message.id)) return prev;
                return [...prev, message];
              });
            }
            return current;
          });

          /* Update conversation list */
          setConversations(prev => {
            const idx = prev.findIndex(c => c.wa_id === conversation_id);
            if (idx === -1) {
              fetchConversations();
              return prev;
            }
            const updated = [...prev];
            updated[idx] = {
              ...updated[idx],
              last_message: message.text ?? `[${message.type}]`,
              last_message_at: message.createdAt,
              unread_count: message.direction === 'incoming'
                ? (updated[idx].unread_count + 1)
                : updated[idx].unread_count,
            };
            return [updated[idx], ...updated.filter((_, i) => i !== idx)];
          });
        });

        socket.on('wa:message:status', (payload: { wam_id: string; status: MessageStatus }) => {
          setMessages(prev =>
            prev.map(m => m.wam_id === payload.wam_id ? { ...m, status: payload.status } : m)
          );
        });
      } catch { /* Socket optional */ }
    })();

    return () => {
      socket?.off('wa:message:new');
      socket?.off('wa:message:status');
    };
  }, [fetchConversations]);

  /* ── Keyboard send (Ctrl+Enter / Cmd+Enter) ─────────────────────────────── */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSend();
    }
  };

  /* ── Filtered conversations ──────────────────────────────────────────────── */
  const filtered = conversations.filter(c => {
    const q = search.toLowerCase();
    return (
      !q ||
      (c.display_name ?? '').toLowerCase().includes(q) ||
      c.wa_id.includes(q) ||
      c.last_message.toLowerCase().includes(q)
    );
  });

  /* ── Auth guard ──────────────────────────────────────────────────────────── */
  if (adminLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Access denied — administrator account required.
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════════════════ */
  return (
    <div className="flex flex-col h-[calc(100vh-64px)] overflow-hidden">

      {/* ── Page header ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-4 py-3 border-b bg-background shrink-0">
        <div className="p-2 rounded-xl bg-green-500/10 border border-green-200">
          <MessageSquare className="w-5 h-5 text-green-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-bold leading-none">WhatsApp CRM</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Live conversation inbox</p>
        </div>
        <Button variant="ghost" size="icon" onClick={fetchConversations} disabled={convsLoading} title="Refresh">
          {convsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
        </Button>
      </div>

      {/* ── Two-column body ───────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ════ LEFT — Conversation List ════════════════════════════════════ */}
        <div className={cn(
          'flex flex-col border-r bg-background w-full md:w-80 lg:w-96 shrink-0',
          showThread && 'hidden md:flex',
        )}>

          {/* Search + filter */}
          <div className="p-3 space-y-2 border-b">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search conversations…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8 h-8 text-sm"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto">
            {convsLoading && conversations.length === 0 && (
              <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading…
              </div>
            )}
            {!convsLoading && filtered.length === 0 && (
              <div className="flex flex-col items-center justify-center h-40 text-muted-foreground text-sm gap-2">
                <MessageSquare className="w-8 h-8 opacity-30" />
                <span>No conversations yet</span>
              </div>
            )}
            {filtered.map(conv => (
              <button
                key={conv.wa_id}
                onClick={() => selectConversation(conv)}
                className={cn(
                  'w-full text-left px-4 py-3 border-b hover:bg-muted/50 transition-colors',
                  selected?.wa_id === conv.wa_id && 'bg-muted',
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="shrink-0 w-9 h-9 rounded-full bg-green-500/15 flex items-center justify-center mt-0.5">
                    <User className="w-4 h-4 text-green-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium text-sm truncate">{contactName(conv)}</span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {relTime(conv.last_message_at)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">{conv.last_message}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <ConvStatusBadge status={conv.status} />
                      {conv.unread_count > 0 && (
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-green-500 text-white text-[10px] font-bold">
                          {conv.unread_count > 9 ? '9+' : conv.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* ════ RIGHT — Chat Thread ═════════════════════════════════════════ */}
        <div className={cn(
          'flex flex-col flex-1 overflow-hidden bg-[#f0f0f0] dark:bg-muted/30',
          !showThread && 'hidden md:flex',
        )}>

          {/* No conversation selected */}
          {!selected && (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
              <MessageSquare className="w-14 h-14 opacity-20" />
              <p className="text-sm font-medium">Select a conversation to start</p>
            </div>
          )}

          {selected && (
            <>
              {/* Thread header */}
              <div className="flex items-center gap-3 px-4 py-3 border-b bg-background shrink-0">
                <button
                  className="md:hidden p-1 rounded hover:bg-muted"
                  onClick={() => setShowThread(false)}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-8 h-8 rounded-full bg-green-500/15 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-green-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm leading-none truncate">{contactName(selected)}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <Phone className="w-3 h-3 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground font-mono">{selected.wa_id}</span>
                  </div>
                </div>
                <Select
                  value={selected.status}
                  onValueChange={v => handleStatusChange(v as ConversationStatus)}
                >
                  <SelectTrigger className="h-7 w-28 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
                {threadLoading && (
                  <div className="flex items-center justify-center h-20 text-muted-foreground text-sm">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading messages…
                  </div>
                )}
                {!threadLoading && messages.length === 0 && (
                  <div className="flex items-center justify-center h-20 text-muted-foreground text-sm">
                    No messages yet
                  </div>
                )}
                {messages.map(msg => (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex',
                      msg.direction === 'outgoing' ? 'justify-end' : 'justify-start',
                    )}
                  >
                    <div className={cn(
                      'max-w-[75%] rounded-2xl px-3.5 py-2 shadow-sm',
                      msg.direction === 'outgoing'
                        ? 'bg-green-500 text-white rounded-br-sm'
                        : 'bg-white dark:bg-card text-foreground rounded-bl-sm',
                    )}>
                      {msg.text ? (
                        <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>
                      ) : (
                        <p className="text-sm italic opacity-70">[{msg.type}]</p>
                      )}
                      <div className={cn(
                        'flex items-center gap-1 mt-1',
                        msg.direction === 'outgoing' ? 'justify-end' : 'justify-start',
                      )}>
                        <span className={cn(
                          'text-[10px]',
                          msg.direction === 'outgoing' ? 'text-green-100' : 'text-muted-foreground',
                        )}>
                          {new Date(msg.timestamp).toLocaleTimeString('en-GB', {
                            hour: '2-digit', minute: '2-digit',
                          })}
                        </span>
                        {msg.direction === 'outgoing' && <StatusIcon status={msg.status} />}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>

              {/* Send form */}
              <div className="px-4 py-3 border-t bg-background shrink-0">
                <div className="flex gap-2 items-end">
                  <Textarea
                    ref={inputRef}
                    placeholder="Type a message… (Ctrl+Enter to send)"
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    rows={2}
                    className="flex-1 resize-none text-sm min-h-[60px] max-h-32"
                    disabled={sending}
                  />
                  <Button
                    onClick={handleSend}
                    disabled={!draft.trim() || sending}
                    size="icon"
                    className="h-10 w-10 shrink-0 bg-green-600 hover:bg-green-700"
                  >
                    {sending
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Send className="w-4 h-4" />
                    }
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1 text-right">Ctrl+Enter to send</p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
