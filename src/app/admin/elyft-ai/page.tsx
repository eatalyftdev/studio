'use client';

/**
 * @fileOverview EataLyft — Elyft AI Admin Panel (/admin/elyft-ai)
 *
 * Full-featured admin interface for the Elyft AI module:
 *   - Live chat with Elyft AI (with voice toggle)
 *   - Message history viewer (filterable by role / user / date)
 *   - System prompt editor
 *   - Template manager (CRUD)
 *   - Voice selector (male / female)
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Bot, Send, Mic, MicOff, Trash2, Plus, Save, RefreshCw,
  Volume2, VolumeX, MessageSquare, Settings, FileText, History,
  ChevronRight, User, Sparkles, CheckCircle2, XCircle, Eye,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useElyftVoice } from '@/hooks/use-elyft-voice';
import { cn } from '@/lib/utils';
import type { AITemplate, ElyftMessage, PanelRole } from '@/types/elyft-ai';
import { DEFAULT_META, ELYFT_VOICES } from '@/types/elyft-ai';
import { formatDistanceToNow } from 'date-fns';

const PANEL_ROLES: PanelRole[] = ['admin', 'driver', 'restaurant', 'customer', 'dispatcher', 'vendor', 'agency', 'creator'];

// ── Chat Tab ──────────────────────────────────────────────────────────────────

function ChatTab() {
  const { toast } = useToast();
  const { preference, setVoiceId, toggleVoice, speak, stop, isSpeaking, isSupported, voices } = useElyftVoice();
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string; id: string }[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [panelRole, setPanelRole] = useState<PanelRole>('admin');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [threadId, setThreadId] = useState<string | undefined>(undefined);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || sending) return;
    const content = input.trim();
    setInput('');
    setSending(true);
    const tempId = String(Date.now());
    setMessages(m => [...m, { role: 'user', content, id: tempId }]);

    try {
      const res = await fetch('/api/elyft/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content, panelRole, systemPrompt: systemPrompt || undefined, threadId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'request_failed');
      setThreadId(data.threadId);
      setMessages(m => [...m, { role: 'assistant', content: data.reply, id: data.messageId }]);
      if (preference.enabled) speak(data.reply);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Error', description: String(e) });
      setMessages(m => m.filter(x => x.id !== tempId));
    } finally {
      setSending(false);
    }
  };

  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } };

  return (
    <div className="grid gap-4 lg:grid-cols-4">
      {/* Sidebar */}
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Context</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Panel Role</Label>
              <Select value={panelRole} onValueChange={v => setPanelRole(v as PanelRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PANEL_ROLES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">System Prompt Override</Label>
              <Textarea rows={4} placeholder="Leave empty to use active template…" value={systemPrompt} onChange={e => setSystemPrompt(e.target.value)} className="text-xs" />
            </div>
            <Button variant="outline" size="sm" className="w-full gap-2" onClick={() => { setMessages([]); setThreadId(undefined); }}>
              <RefreshCw className="size-3.5" /> New Thread
            </Button>
          </CardContent>
        </Card>

        {/* Voice */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Volume2 className="size-4 text-primary" /> Voice</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {!isSupported && <p className="text-xs text-muted-foreground">Web Speech API not supported in this browser.</p>}
            <div className="flex items-center justify-between">
              <span className="text-sm">Enable TTS</span>
              <Switch checked={preference.enabled} onCheckedChange={toggleVoice} disabled={!isSupported} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Voice</Label>
              <Select value={preference.voiceId} onValueChange={v => setVoiceId(v as any)} disabled={!preference.enabled || !isSupported}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{voices.map(v => <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {isSpeaking && (
              <Button variant="outline" size="sm" className="w-full gap-2" onClick={stop}>
                <VolumeX className="size-3.5" /> Stop Speaking
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Chat area */}
      <div className="lg:col-span-3 flex flex-col gap-3">
        <Card className="flex-1 flex flex-col min-h-[500px]">
          <CardHeader className="pb-3 border-b flex-row items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2"><Bot className="size-5 text-primary" /> Elyft AI Chat</CardTitle>
            {threadId && <Badge variant="outline" className="font-mono text-[10px]">{threadId.slice(0, 8)}…</Badge>}
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-4 space-y-3 max-h-[420px]">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-48 text-muted-foreground gap-3">
                <Sparkles className="size-10 opacity-20" />
                <p className="text-sm">Start a conversation with Elyft AI</p>
              </div>
            )}
            {messages.map(msg => (
              <div key={msg.id} className={cn('flex gap-3 max-w-[85%]', msg.role === 'user' && 'ml-auto flex-row-reverse')}>
                <div className={cn('size-8 rounded-full flex items-center justify-center shrink-0', msg.role === 'assistant' ? 'bg-primary/10' : 'bg-secondary')}>
                  {msg.role === 'assistant' ? <Bot className="size-4 text-primary" /> : <User className="size-4" />}
                </div>
                <div className={cn('rounded-2xl px-4 py-2.5 text-sm leading-relaxed', msg.role === 'assistant' ? 'bg-muted' : 'bg-primary text-primary-foreground')}>
                  {msg.content}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex gap-3 max-w-[85%]">
                <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><Bot className="size-4 text-primary" /></div>
                <div className="rounded-2xl px-4 py-2.5 bg-muted flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="size-1.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="size-1.5 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </CardContent>
          <div className="p-4 border-t flex gap-2">
            <Input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={onKey}
              placeholder="Ask Elyft AI anything…"
              disabled={sending}
              className="flex-1"
            />
            <Button onClick={sendMessage} disabled={sending || !input.trim()} className="gap-2">
              <Send className="size-4" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ── Templates Tab ─────────────────────────────────────────────────────────────

function TemplatesTab() {
  const { toast } = useToast();
  const [templates, setTemplates] = useState<AITemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Partial<AITemplate> | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<AITemplate | null>(null);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/elyft/templates');
      const data = await res.json();
      setTemplates(data.templates ?? []);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Failed to load templates', description: String(e) });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      const method = editing.id ? 'PUT' : 'POST';
      const res = await fetch('/api/elyft/templates', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error ?? 'save_failed'); }
      toast({ title: editing.id ? 'Template updated' : 'Template created' });
      setEditing(null);
      fetchTemplates();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Save failed', description: String(e) });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Delete this template permanently?')) return;
    try {
      const res = await fetch(`/api/elyft/templates?id=${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('delete_failed');
      toast({ title: 'Template deleted' });
      fetchTemplates();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Delete failed', description: String(e) });
    }
  };

  const toggle = async (t: AITemplate) => {
    try {
      await fetch('/api/elyft/templates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: t.id, isActive: !t.isActive }),
      });
      fetchTemplates();
    } catch {}
  };

  const blank: Partial<AITemplate> = { name: '', role: 'admin', systemPrompt: '', metaTitle: '', metaDescription: '', metaKeywords: '', ogImage: '', isActive: true };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold">AI Templates</h2>
          <p className="text-sm text-muted-foreground">Manage system prompts and meta tags per role</p>
        </div>
        <Button onClick={() => setEditing(blank)} className="gap-2"><Plus className="size-4" /> New Template</Button>
      </div>

      {/* Editor */}
      {editing && (
        <Card className="border-primary/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{editing.id ? 'Edit Template' : 'New Template'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Name *</Label>
                <Input value={editing.name ?? ''} onChange={e => setEditing(p => ({ ...p!, name: e.target.value }))} placeholder="e.g. Driver Onboarding" />
              </div>
              <div className="space-y-1.5">
                <Label>Role *</Label>
                <Select value={editing.role ?? 'admin'} onValueChange={v => setEditing(p => ({ ...p!, role: v as PanelRole }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PANEL_ROLES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>System Prompt *</Label>
              <Textarea rows={5} value={editing.systemPrompt ?? ''} onChange={e => setEditing(p => ({ ...p!, systemPrompt: e.target.value }))} placeholder="You are Elyft AI, specialized for…" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Meta Title <span className="text-muted-foreground text-xs">({(editing.metaTitle ?? '').length}/60)</span></Label>
                <Input maxLength={60} value={editing.metaTitle ?? ''} onChange={e => setEditing(p => ({ ...p!, metaTitle: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>OG Image URL</Label>
                <Input value={editing.ogImage ?? ''} onChange={e => setEditing(p => ({ ...p!, ogImage: e.target.value }))} placeholder="https://…" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Meta Description <span className="text-muted-foreground text-xs">({(editing.metaDescription ?? '').length}/160)</span></Label>
              <Textarea maxLength={160} rows={2} value={editing.metaDescription ?? ''} onChange={e => setEditing(p => ({ ...p!, metaDescription: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Meta Keywords</Label>
              <Input value={editing.metaKeywords ?? ''} onChange={e => setEditing(p => ({ ...p!, metaKeywords: e.target.value }))} placeholder="eatalyft, driver, rides" />
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Switch checked={editing.isActive ?? true} onCheckedChange={v => setEditing(p => ({ ...p!, isActive: v }))} />
                <span className="text-sm">Active</span>
              </div>
              <div className="flex gap-2 ml-auto">
                <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button onClick={save} disabled={saving} className="gap-2"><Save className="size-4" />{saving ? 'Saving…' : 'Save'}</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Meta preview */}
      {preview && (
        <Card className="bg-muted/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><Eye className="size-4" /> Search Result Preview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <div className="text-blue-600 font-medium text-base truncate">{preview.metaTitle || DEFAULT_META[preview.role]?.title || 'Untitled'}</div>
            <div className="text-green-700 text-xs">https://eatalyft.cm/{preview.role}/dashboard</div>
            <div className="text-muted-foreground leading-relaxed">{preview.metaDescription || DEFAULT_META[preview.role]?.description || ''}</div>
            <Button variant="ghost" size="sm" onClick={() => setPreview(null)} className="mt-2">Close preview</Button>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      {loading ? (
        <Card><CardContent className="py-16 text-center text-muted-foreground">Loading…</CardContent></Card>
      ) : templates.length === 0 ? (
        <Card><CardContent className="py-16 text-center text-muted-foreground">No templates yet. Create one above.</CardContent></Card>
      ) : (
        <div className="space-y-2">
          {templates.map(t => (
            <Card key={t.id} className={cn('transition-all', !t.isActive && 'opacity-60')}>
              <CardContent className="p-4 flex items-start gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm">{t.name}</span>
                    <Badge variant="outline" className="text-[10px]">{t.role}</Badge>
                    {t.isActive ? <Badge className="bg-green-500/10 text-green-600 border-green-500/20 text-[10px]">Active</Badge> : <Badge variant="outline" className="text-[10px]">Inactive</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{t.systemPrompt}</p>
                  {t.metaTitle && <p className="text-xs text-blue-600 mt-0.5 truncate">{t.metaTitle}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="ghost" size="icon" onClick={() => setPreview(t)} title="Preview meta"><Eye className="size-4" /></Button>
                  <Switch checked={t.isActive} onCheckedChange={() => toggle(t)} />
                  <Button variant="ghost" size="icon" onClick={() => setEditing(t)}><Settings className="size-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(t.id)} className="text-destructive hover:text-destructive"><Trash2 className="size-4" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ── History Tab ───────────────────────────────────────────────────────────────

function HistoryTab() {
  const { toast } = useToast();
  const [threads, setThreads] = useState<any[]>([]);
  const [selectedThread, setSelectedThread] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [roleFilter, setRoleFilter] = useState<PanelRole | 'all'>('all');

  const fetchThreads = useCallback(async () => {
    setLoading(true);
    try {
      const params = roleFilter !== 'all' ? `?panelRole=${roleFilter}` : '';
      const res = await fetch(`/api/elyft/history${params}`);
      const data = await res.json();
      setThreads(data.threads ?? []);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Failed to load history', description: String(e) });
    } finally {
      setLoading(false);
    }
  }, [roleFilter, toast]);

  useEffect(() => { fetchThreads(); }, [fetchThreads]);

  const fetchMessages = async (threadId: string) => {
    setSelectedThread(threadId);
    try {
      const res = await fetch(`/api/elyft/history?threadId=${threadId}`);
      const data = await res.json();
      setMessages(data.messages ?? []);
    } catch {}
  };

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Select value={roleFilter} onValueChange={v => setRoleFilter(v as any)}>
            <SelectTrigger className="flex-1"><SelectValue placeholder="Filter by role" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {PANEL_ROLES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={fetchThreads}><RefreshCw className="size-4" /></Button>
        </div>
        {loading ? (
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Loading…</CardContent></Card>
        ) : threads.length === 0 ? (
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No threads found</CardContent></Card>
        ) : (
          <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1">
            {threads.map((t: any) => (
              <button key={t.id} onClick={() => fetchMessages(t.id)} className={cn('w-full text-left rounded-lg border p-3 hover:bg-muted/50 transition-colors', selectedThread === t.id && 'border-primary bg-primary/5')}>
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-[10px]">{t.panelRole ?? '—'}</Badge>
                  <span className="text-[10px] text-muted-foreground">{t.messageCount ?? 0} msgs</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1 font-mono truncate">{(t.id ?? '').slice(0, 12)}…</p>
                {t.updatedAt?.seconds && (
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {formatDistanceToNow(new Date(t.updatedAt.seconds * 1000), { addSuffix: true })}
                  </p>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="lg:col-span-2">
        {!selectedThread ? (
          <Card className="h-full flex items-center justify-center min-h-[300px]">
            <CardContent className="text-center text-muted-foreground">
              <History className="size-10 mx-auto opacity-20 mb-3" />
              <p className="text-sm">Select a thread to view messages</p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-sm font-mono">{selectedThread.slice(0, 20)}…</CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3 max-h-[480px] overflow-y-auto">
              {messages.map((m: any) => (
                <div key={m.id} className={cn('flex gap-2', m.role === 'user' && 'flex-row-reverse')}>
                  <div className={cn('size-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold', m.role === 'assistant' ? 'bg-primary/10 text-primary' : 'bg-secondary')}>
                    {m.role === 'assistant' ? 'AI' : 'U'}
                  </div>
                  <div className={cn('rounded-xl px-3 py-2 text-xs max-w-[80%] leading-relaxed', m.role === 'assistant' ? 'bg-muted' : 'bg-primary text-primary-foreground')}>
                    {m.content}
                  </div>
                </div>
              ))}
              {messages.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">No messages in this thread</p>}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function ElyftAIAdminPage() {
  return (
    <div className="space-y-6 p-6 max-w-screen-2xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2">
            <Bot className="text-primary" /> Elyft AI Command Center
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage AI conversations, templates, and voice settings across all panels.
          </p>
        </div>
        <Badge variant="outline" className="text-xs">Powered by Gemini</Badge>
      </div>

      <Tabs defaultValue="chat">
        <TabsList className="grid grid-cols-3 w-full max-w-lg">
          <TabsTrigger value="chat" className="gap-2"><MessageSquare className="size-4" /> Chat</TabsTrigger>
          <TabsTrigger value="templates" className="gap-2"><FileText className="size-4" /> Templates</TabsTrigger>
          <TabsTrigger value="history" className="gap-2"><History className="size-4" /> History</TabsTrigger>
        </TabsList>

        <TabsContent value="chat" className="mt-6"><ChatTab /></TabsContent>
        <TabsContent value="templates" className="mt-6"><TemplatesTab /></TabsContent>
        <TabsContent value="history" className="mt-6"><HistoryTab /></TabsContent>
      </Tabs>
    </div>
  );
}
