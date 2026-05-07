'use client';

/**
 * @fileOverview /admin/whatsapp — WhatsApp Cloud API Management
 *
 * Sections:
 *   A — Health status card (v23.0 env vars, token validity, webhook URL)
 *   B — Manual send (Mode A: Meta template | Mode B: free text 24h window)
 *   C — WhatsApp message log (whatsapp_messages collection, filterable, CSV export)
 *   D — Quick links (CRM Inbox, Broadcast, Seed Templates)
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import { useAdmin } from '@/hooks/use-admin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import Link from 'next/link';
import {
  RefreshCw, CheckCircle2, XCircle, Loader2, Send, MessageSquare, Activity,
  Inbox, AlertTriangle, Zap, Megaphone, Shield, Database, Download,
  ArrowUpRight, ArrowDownLeft, RotateCcw, Webhook,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ── Types ──────────────────────────────────────────────────────────────────── */

interface HealthStatus {
  status: 'ok' | 'error';
  provider: string;
  apiVersion: string;
  phoneNumberId: string | null;
  wabaId: string | null;
  tokenSet: boolean;
  tokenValid: boolean;
  displayName: string | null;
  qualityRating: string | null;
  error: string | null;
  webhookUrl: string;
  checkedAt: string;
  envVars: Record<string, boolean>;
}

interface WaMessage {
  id: string;
  wamid: string | null;
  direction: 'inbound' | 'outbound';
  fromNumber: string;
  toNumber: string;
  messageType: string;
  templateName?: string | null;
  bodyText?: string | null;
  status: string;
  errorMessage?: string | null;
  relatedService?: string | null;
  relatedId?: string | null;
  sentByAdmin: boolean;
  createdAt: any;
}

interface WhatsAppTemplate {
  id: string;
  metaTemplateName: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
  serviceType: string;
  variables: Record<string, string>;
  bodyText: string;
}

/* ── Helpers ─────────────────────────────────────────────────────────────────── */

function QualityBadge({ rating }: { rating?: string | null }) {
  if (!rating) return null;
  const map: Record<string, string> = {
    GREEN:  'bg-emerald-100 text-emerald-800 border-emerald-300',
    YELLOW: 'bg-amber-100 text-amber-800 border-amber-300',
    RED:    'bg-red-100 text-red-800 border-red-300',
  };
  return (
    <Badge className={cn('border text-xs font-medium', map[rating] ?? 'bg-slate-100 text-slate-700 border-slate-300')}>
      Quality: {rating}
    </Badge>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    sent:      'bg-blue-100 text-blue-800',
    delivered: 'bg-indigo-100 text-indigo-800',
    read:      'bg-emerald-100 text-emerald-800',
    failed:    'bg-red-100 text-red-800',
    queued:    'bg-slate-100 text-slate-700',
  };
  return <Badge className={cn('text-xs', map[status] ?? 'bg-slate-100 text-slate-700')}>{status}</Badge>;
}

function fmtDate(ts: any): string {
  if (!ts) return '—';
  try {
    const d = ts?.toDate ? ts.toDate() : typeof ts === 'string' ? new Date(ts) : ts instanceof Date ? ts : null;
    if (!d) return '—';
    return d.toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });
  } catch { return '—'; }
}

function downloadCsv(rows: WaMessage[]) {
  const header = 'Date,Direction,From,To,Type,Template,Status,Service,Error';
  const lines = rows.map(r => [
    fmtDate(r.createdAt), r.direction, r.fromNumber, r.toNumber,
    r.messageType, r.templateName ?? '', r.status,
    r.relatedService ?? '', r.errorMessage ?? '',
  ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `wa_messages_${Date.now()}.csv`;
  a.click();
}

/* ══════════════════════════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════════════════════════ */

export default function WhatsAppAdminPage() {
  const { toast } = useToast();
  const { isAdmin, isLoading: adminLoading } = useAdmin();

  /* ── A: Health status ────────────────────────────────────────────────────── */
  const [health, setHealth]             = useState<HealthStatus | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const fetchHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res  = await apiClient('/api/admin/whatsapp/health');
      const data = await res.json();
      setHealth(data);
    } catch {
      toast({ title: 'Error', description: 'Could not reach health endpoint.', variant: 'destructive' });
    } finally {
      setHealthLoading(false);
    }
  }, [toast]);

  /* ── B: Manual send ──────────────────────────────────────────────────────── */
  const [templates, setTemplates]         = useState<WhatsAppTemplate[]>([]);
  const [sendPhone, setSendPhone]         = useState('');
  const [sendMode, setSendMode]           = useState<'template' | 'text'>('template');
  const [selectedTpl, setSelectedTpl]     = useState('');
  const [tplVars, setTplVars]             = useState<Record<string, string>>({});
  const [freeText, setFreeText]           = useState('');
  const [sending, setSending]             = useState(false);
  const [sendResult, setSendResult]       = useState<string | null>(null);

  const fetchTemplates = useCallback(async () => {
    try {
      const res  = await apiClient('/api/admin/whatsapp/templates');
      const data = await res.json();
      if (data.templates) setTemplates(data.templates);
    } catch { /* falls back to empty */ }
  }, []);

  const currentTpl = templates.find(t => t.metaTemplateName === selectedTpl);

  const handleSend = async () => {
    if (!/^\d{7,15}$/.test(sendPhone)) {
      toast({ title: 'Invalid number', description: 'Use international format without +, e.g. 237670000000', variant: 'destructive' });
      return;
    }

    setSending(true);
    setSendResult(null);
    try {
      if (sendMode === 'template') {
        if (!selectedTpl) { toast({ title: 'Select a template', variant: 'destructive' }); return; }
        const res  = await apiClient('/api/admin/whatsapp/send-template', {
          method: 'POST',
          body: JSON.stringify({ to: sendPhone, templateName: selectedTpl, variables: tplVars }),
        });
        const data = await res.json();
        if (data.ok) {
          setSendResult(data.wamid ?? 'sent');
          toast({ title: 'Template sent ✅', description: `WAMID: ${data.wamid ?? '—'}` });
          fetchMessages();
        } else {
          toast({ title: 'Send failed', description: data.error ?? 'Unknown error', variant: 'destructive' });
        }
      } else {
        if (!freeText.trim()) { toast({ title: 'Message is empty', variant: 'destructive' }); return; }
        const res  = await apiClient('/api/admin/whatsapp/send-text', {
          method: 'POST',
          body: JSON.stringify({ to: sendPhone, body: freeText }),
        });
        const data = await res.json();
        if (data.ok) {
          setSendResult(data.wamid ?? 'sent');
          toast({ title: 'Message sent ✅', description: `WAMID: ${data.wamid ?? '—'}` });
          setFreeText('');
          fetchMessages();
        } else {
          if (data.error === '24h_window_expired') {
            toast({ title: '24h window expired', description: data.message, variant: 'destructive' });
          } else {
            toast({ title: 'Send failed', description: data.error ?? 'Unknown error', variant: 'destructive' });
          }
        }
      }
    } finally {
      setSending(false);
    }
  };

  /* ── C: Message log ──────────────────────────────────────────────────────── */
  const [messages, setMessages]         = useState<WaMessage[]>([]);
  const [msgLoading, setMsgLoading]     = useState(false);
  const [filterDir, setFilterDir]       = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterService, setFilterService] = useState('all');
  const [searchPhone, setSearchPhone]   = useState('');
  const [resendingId, setResendingId]   = useState<string | null>(null);

  const fetchMessages = useCallback(async () => {
    setMsgLoading(true);
    try {
      const p = new URLSearchParams({ limit: '100' });
      if (filterDir !== 'all')     p.set('direction', filterDir);
      if (filterStatus !== 'all')  p.set('status', filterStatus);
      if (filterService !== 'all') p.set('relatedService', filterService);
      if (searchPhone.trim())      p.set('phone', searchPhone.trim());
      const res  = await apiClient(`/api/admin/whatsapp/messages?${p}`);
      const data = await res.json();
      if (data.messages) setMessages(data.messages);
    } catch {
      toast({ title: 'Error', description: 'Could not load message log.', variant: 'destructive' });
    } finally {
      setMsgLoading(false);
    }
  }, [filterDir, filterStatus, filterService, searchPhone, toast]);

  const handleSeedTemplates = async () => {
    try {
      const res  = await apiClient('/api/admin/whatsapp/seed-templates', { method: 'POST' });
      const data = await res.json();
      toast({
        title: data.ok ? 'Templates seeded ✅' : 'Seed warnings',
        description: `${data.seeded} template(s) seeded${data.errors?.length ? '. Errors: ' + data.errors.join(', ') : ''}`,
        variant: data.ok ? 'default' : 'destructive',
      });
      fetchTemplates();
    } catch {
      toast({ title: 'Error', description: 'Seed failed', variant: 'destructive' });
    }
  };

  /* ── Mount ───────────────────────────────────────────────────────────────── */
  useEffect(() => {
    fetchHealth();
    fetchMessages();
    fetchTemplates();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    <div className="space-y-6 p-6 max-w-7xl mx-auto">

      {/* ── Page header ───────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="p-2 rounded-xl bg-green-500/10 border border-green-200">
          <MessageSquare className="w-6 h-6 text-green-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold">WhatsApp Cloud API</h1>
          <p className="text-muted-foreground text-sm">Meta v23.0 · Templates · Message Log · Opt-in Compliance</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={handleSeedTemplates} className="gap-2">
            <Database className="w-4 h-4" /> Seed Templates
          </Button>
          <Link href="/admin/whatsapp/broadcast">
            <Button variant="outline" size="sm" className="gap-2 border-green-200 text-green-700 hover:bg-green-50">
              <Megaphone className="w-4 h-4" /> Broadcast
            </Button>
          </Link>
          <Link href="/admin/whatsapp/crm">
            <Button variant="outline" size="sm" className="gap-2 border-green-200 text-green-700 hover:bg-green-50">
              <Inbox className="w-4 h-4" /> CRM Inbox
            </Button>
          </Link>
        </div>
      </div>

      {/* ══ SECTION A — Health Status ══════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              WhatsApp API Health
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetchHealth} disabled={healthLoading}>
              {healthLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span className="ml-1">Check</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!health && healthLoading && (
            <div className="flex items-center gap-2 text-muted-foreground text-sm py-4">
              <Loader2 className="w-4 h-4 animate-spin" /> Checking Meta API…
            </div>
          )}
          {health && (
            <div className="space-y-4">
              {/* Status banner */}
              <div className={cn(
                'p-4 rounded-lg flex items-start gap-3 border',
                health.status === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900',
              )}>
                {health.status === 'ok'
                  ? <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  : <XCircle className="w-5 h-5 shrink-0 mt-0.5" />}
                <div>
                  <p className="font-semibold text-sm">
                    {health.status === 'ok'
                      ? `Meta Cloud API operational — ${health.displayName ?? health.phoneNumberId ?? 'connected'}`
                      : 'Meta Cloud API error or not configured'}
                  </p>
                  {health.error && <p className="text-xs mt-1 font-mono opacity-80">{health.error}</p>}
                </div>
              </div>

              {/* Detail grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">API Version</span>
                  <span className="font-mono font-semibold">{health.apiVersion}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">Phone Number</span>
                  <span className="font-mono">{health.displayName ?? health.phoneNumberId ?? '—'}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">WABA ID</span>
                  <span className="font-mono text-xs">{health.wabaId ?? '—'}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">Quality</span>
                  <QualityBadge rating={health.qualityRating} />
                </div>
              </div>

              {/* Webhook URL */}
              <div className="flex items-center gap-2 p-3 bg-muted/40 rounded-lg border">
                <Webhook className="w-4 h-4 text-muted-foreground shrink-0" />
                <div>
                  <p className="text-xs text-muted-foreground">Webhook URL (paste in Meta Dashboard)</p>
                  <p className="font-mono text-xs font-semibold break-all">{health.webhookUrl}</p>
                </div>
              </div>

              {/* Env var status */}
              <div className="flex flex-wrap gap-2">
                {Object.entries(health.envVars ?? {}).map(([key, set]) => (
                  <Badge key={key} variant={set ? 'default' : 'destructive'} className="text-xs gap-1">
                    {set ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                    {key}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ══ SECTION B — Manual Send ══════════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" />
            Compose & Send
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Recipient (international format)</Label>
              <Input
                placeholder="237670000000"
                value={sendPhone}
                onChange={e => setSendPhone(e.target.value)}
                className="font-mono"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Mode</Label>
              <Select value={sendMode} onValueChange={v => setSendMode(v as 'template' | 'text')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="template">MODE A — Template Message</SelectItem>
                  <SelectItem value="text">MODE B — Free Text (24h window)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* MODE A: Template */}
          {sendMode === 'template' && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Template</Label>
                <Select value={selectedTpl} onValueChange={v => { setSelectedTpl(v); setTplVars({}); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a template…" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map(t => (
                      <SelectItem key={t.metaTemplateName} value={t.metaTemplateName}>
                        <span className="font-mono text-xs">{t.metaTemplateName}</span>
                        <Badge className={cn('ml-2 text-xs', t.category === 'MARKETING' ? 'bg-orange-100 text-orange-800' : 'bg-blue-100 text-blue-800')}>
                          {t.category}
                        </Badge>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {currentTpl && (
                <div className="p-3 bg-muted/40 rounded-lg space-y-3 border">
                  <p className="text-xs text-muted-foreground leading-relaxed">{currentTpl.bodyText}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(currentTpl.variables).sort((a, b) => Number(a[0]) - Number(b[0])).map(([num, varName]) => (
                      <div key={num}>
                        <Label className="text-xs text-muted-foreground mb-0.5 block">
                          {`{{${num}}}`} — {varName}
                        </Label>
                        <Input
                          placeholder={varName}
                          value={tplVars[varName] ?? ''}
                          onChange={e => setTplVars(prev => ({ ...prev, [varName]: e.target.value }))}
                          className="text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODE B: Free text */}
          {sendMode === 'text' && (
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">
                Message <span className="text-amber-600">(only available within 24h of last inbound)</span>
              </Label>
              <Textarea
                placeholder="Type your message…"
                value={freeText}
                onChange={e => setFreeText(e.target.value)}
                rows={4}
                maxLength={4096}
              />
              <p className="text-xs text-muted-foreground mt-1">{freeText.length}/4096</p>
            </div>
          )}

          <div className="flex items-center gap-4">
            <Button onClick={handleSend} disabled={sending} className="gap-2">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Send
            </Button>
            {sendResult && (
              <p className="text-sm text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                Sent — WAMID: <span className="font-mono text-xs">{sendResult}</span>
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ══ SECTION C — Message Log ══════════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Message Log
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => downloadCsv(messages)} disabled={messages.length === 0}>
                <Download className="w-4 h-4 mr-1" /> CSV
              </Button>
              <Button variant="outline" size="sm" onClick={fetchMessages} disabled={msgLoading}>
                {msgLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span className="ml-1">Refresh</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3">
            <Select value={filterDir} onValueChange={v => setFilterDir(v)}>
              <SelectTrigger className="w-36"><SelectValue placeholder="Direction" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All directions</SelectItem>
                <SelectItem value="inbound">Inbound</SelectItem>
                <SelectItem value="outbound">Outbound</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={v => setFilterStatus(v)}>
              <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="delivered">Delivered</SelectItem>
                <SelectItem value="read">Read</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="queued">Queued</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterService} onValueChange={v => setFilterService(v)}>
              <SelectTrigger className="w-40"><SelectValue placeholder="Service" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All services</SelectItem>
                {['food_order','ride','bus','delivery','handyman','parcel','vendor','promo','admin'].map(s => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="Search phone…"
              value={searchPhone}
              onChange={e => setSearchPhone(e.target.value)}
              className="w-44 font-mono"
            />
            <Button variant="secondary" size="sm" onClick={fetchMessages}>Apply</Button>
          </div>

          {/* Table */}
          {msgLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm py-8 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading messages…
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No messages found. Messages will appear here once the webhook receives traffic.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-28">Date</TableHead>
                    <TableHead className="w-20">Dir</TableHead>
                    <TableHead>From / To</TableHead>
                    <TableHead className="w-24">Type</TableHead>
                    <TableHead>Template / Body</TableHead>
                    <TableHead className="w-24">Status</TableHead>
                    <TableHead className="w-24">Service</TableHead>
                    <TableHead>Error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {messages.map(msg => (
                    <TableRow key={msg.id} className={msg.status === 'failed' ? 'bg-red-50/50' : undefined}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {fmtDate(msg.createdAt)}
                      </TableCell>
                      <TableCell>
                        {msg.direction === 'inbound'
                          ? <Badge className="bg-emerald-100 text-emerald-800 text-xs gap-1"><ArrowDownLeft className="w-3 h-3" />In</Badge>
                          : <Badge className="bg-blue-100 text-blue-800 text-xs gap-1"><ArrowUpRight className="w-3 h-3" />Out</Badge>}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        <div>{msg.fromNumber}</div>
                        <div className="text-muted-foreground">→ {msg.toNumber}</div>
                      </TableCell>
                      <TableCell className="text-xs">{msg.messageType}</TableCell>
                      <TableCell className="text-xs max-w-xs">
                        {msg.templateName && (
                          <span className="font-mono text-indigo-700 block">{msg.templateName}</span>
                        )}
                        {msg.bodyText && (
                          <span className="text-muted-foreground line-clamp-2">{msg.bodyText}</span>
                        )}
                      </TableCell>
                      <TableCell><StatusBadge status={msg.status} /></TableCell>
                      <TableCell>
                        {msg.relatedService && (
                          <Badge variant="outline" className="text-xs">
                            {msg.relatedService}
                            {msg.relatedId && <span className="ml-1 text-muted-foreground">#{msg.relatedId.slice(0, 6)}</span>}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-red-600 max-w-xs">
                        {msg.errorMessage && (
                          <span className="line-clamp-2" title={msg.errorMessage}>{msg.errorMessage}</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
