'use client';

/**
 * @fileOverview /admin/whatsapp — WhatsApp Management (Meta Cloud API)
 *
 * Sections:
 *   A — Meta API status (live check against Graph API)
 *   B — Manual send (free text or named template)
 *   C — Notification log (filterable, with resend)
 */

import React, { useState, useEffect, useCallback } from 'react';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import Link from 'next/link';
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  Loader2,
  Send,
  MessageSquare,
  Activity,
  Inbox,
  AlertTriangle,
  Zap,
  Megaphone,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ── Types ─────────────────────────────────────────────────────────────────── */

interface MetaStatus {
  ok: boolean;
  configured: boolean;
  provider: string;
  phoneNumber?: string;
  displayName?: string;
  quality?: string;
  error?: string;
  checkedAt?: string;
}

interface LogEntry {
  id: string;
  userId: string;
  event: string;
  channel: 'whatsapp' | 'fcm' | 'email';
  status: 'sent' | 'failed';
  provider: string;
  messageId: string | null;
  error: string | null;
  params: Record<string, unknown>;
  createdAt: string | null;
}

/* Template catalogue — matches buildTemplateMessage keys */
const TEMPLATES = [
  { value: 'orderConfirmed',     label: 'Order Confirmed',        fields: 'orderId, total, eta' },
  { value: 'orderDelivered',     label: 'Order Delivered',         fields: 'orderId' },
  { value: 'orderCancelled',     label: 'Order Cancelled',         fields: 'orderId, reason' },
  { value: 'rideAccepted',       label: 'Ride Accepted',           fields: 'driverName, plate, eta' },
  { value: 'rideCompleted',      label: 'Ride Completed',          fields: 'tripId, amount' },
  { value: 'rideCancelled',      label: 'Ride Cancelled',          fields: 'tripId, reason' },
  { value: 'busTicketBooked',    label: 'Bus Ticket Booked',       fields: 'route, departure, seat, ref' },
  { value: 'busTicketCancelled', label: 'Bus Ticket Cancelled',    fields: 'ref, reason' },
  { value: 'busQrCode',          label: 'Bus QR / Ticket Details', fields: 'ref, route, departure, seat, passengerName, ticketUrl' },
  { value: 'parcelBooked',       label: 'Parcel Booked',           fields: 'parcelId, pickup, dropoff, fare, eta' },
  { value: 'otpCode',            label: 'OTP Code',                fields: 'code, minutes' },
  { value: 'driverJobAlert',     label: 'Driver Job Alert',        fields: 'pickupAddress, distance, reward' },
  { value: 'tripStatusUpdate',   label: 'Trip Status Update',      fields: 'status, detail' },
  { value: 'walletCredited',     label: 'Wallet Credited',         fields: 'amount, newBalance, ref' },
  { value: 'walletDebited',      label: 'Wallet Debited',          fields: 'amount, newBalance, ref' },
  { value: 'walletTopup',        label: 'Wallet Top-up',           fields: 'amount, newBalance, ref, provider' },
  { value: 'vendorNewOrder',     label: 'Vendor New Order',        fields: 'orderId, total, items, deliveryAddress, prepTime' },
  { value: 'promoCode',          label: 'Promo / Campaign',        fields: 'code, message, discount, expiry, minOrder' },
] as const;

/* Quality rating pill */
function QualityBadge({ rating }: { rating?: string }) {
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

/* ══════════════════════════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════════════════════════ */

export default function WhatsAppAdminPage() {
  const { toast } = useToast();
  const { isAdmin, isLoading: adminLoading } = useAdmin();

  /* ── A: Meta API Status ──────────────────────────────────────────────────── */
  const [metaStatus, setMetaStatus]       = useState<MetaStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);

  const fetchMetaStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res  = await apiClient('/api/admin/whatsapp/meta-status');
      const data = await res.json();
      setMetaStatus(data);
    } catch {
      toast({ title: 'Error', description: 'Could not reach Meta API status endpoint.', variant: 'destructive' });
    } finally {
      setStatusLoading(false);
    }
  }, [toast]);

  /* ── C: Notification Logs ────────────────────────────────────────────────── */
  const [logs, setLogs]               = useState<LogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [filterChannel, setFilterChannel] = useState<string>('all');
  const [filterStatus, setFilterStatus]   = useState<string>('all');
  const [filterEvent, setFilterEvent]     = useState('');
  const [resendingId, setResendingId]     = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const p = new URLSearchParams();
      if (filterChannel !== 'all') p.set('channel', filterChannel);
      if (filterStatus  !== 'all') p.set('status',  filterStatus);
      if (filterEvent.trim())      p.set('event',   filterEvent.trim().toUpperCase());
      p.set('limit', '100');
      const res  = await apiClient(`/api/admin/waha/logs?${p}`);
      const data = await res.json();
      if (data.success && data.logs) setLogs(data.logs);
    } catch {
      toast({ title: 'Error', description: 'Could not load notification logs.', variant: 'destructive' });
    } finally {
      setLogsLoading(false);
    }
  }, [filterChannel, filterStatus, filterEvent, toast]);

  const handleResend = async (logId: string) => {
    setResendingId(logId);
    try {
      const res  = await apiClient('/api/admin/waha/resend', { method: 'POST', body: JSON.stringify({ logId }) });
      const data = await res.json();
      if (data.success) {
        toast({ title: 'Resent ✅', description: 'Notification resent successfully.' });
        fetchLogs();
      } else {
        toast({ title: 'Error', description: data.error || 'Resend failed', variant: 'destructive' });
      }
    } finally {
      setResendingId(null);
    }
  };

  /* ── B: Manual Send ──────────────────────────────────────────────────────── */
  const [sendPhone, setSendPhone]         = useState('');
  const [sendMode, setSendMode]           = useState<'free' | 'template'>('free');
  const [sendMessage, setSendMessage]     = useState('');
  const [sendTemplate, setSendTemplate]   = useState('');
  const [templateParams, setTemplateParams] = useState<Record<string, string>>({});
  const [sending, setSending]             = useState(false);
  const [sendResult, setSendResult]       = useState<{ messageId?: string } | null>(null);

  const selectedTemplate = TEMPLATES.find(t => t.value === sendTemplate);

  const handleParamChange = (key: string, val: string) =>
    setTemplateParams(prev => ({ ...prev, [key]: val }));

  const handleSend = async () => {
    if (!/^237[2-9]\d{8}$/.test(sendPhone)) {
      toast({ title: 'Invalid number', description: 'Format: 237XXXXXXXXX', variant: 'destructive' });
      return;
    }
    if (sendMode === 'free' && !sendMessage.trim()) {
      toast({ title: 'Message is empty', variant: 'destructive' });
      return;
    }
    if (sendMode === 'template' && !sendTemplate) {
      toast({ title: 'Please select a template', variant: 'destructive' });
      return;
    }

    setSending(true);
    setSendResult(null);
    try {
      const payload: Record<string, unknown> = { to: sendPhone };
      if (sendMode === 'free') {
        payload.body = sendMessage;
      } else {
        payload.body     = '';
        payload.template = sendTemplate;
        payload.params   = templateParams;
      }
      const res  = await apiClient('/api/whatsapp/send', { method: 'POST', body: JSON.stringify(payload) });
      const data = await res.json();
      if (data.success) {
        setSendResult({ messageId: data.messageId });
        toast({ title: 'Sent via Meta ✅', description: `Message ID: ${data.messageId ?? '—'}` });
      } else {
        toast({ title: 'Send failed', description: data.message ?? 'Unknown error', variant: 'destructive' });
      }
    } finally {
      setSending(false);
    }
  };

  /* ── Mount ───────────────────────────────────────────────────────────────── */
  useEffect(() => {
    fetchMetaStatus();
    fetchLogs();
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
          <h1 className="text-2xl font-bold">WhatsApp — Meta Cloud API</h1>
          <p className="text-muted-foreground text-sm">Notifications · Manual Send · Logs</p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/whatsapp/broadcast">
            <Button variant="outline" className="gap-2 border-green-200 text-green-700 hover:bg-green-50">
              <Megaphone className="w-4 h-4" />
              Broadcast
            </Button>
          </Link>
          <Link href="/admin/whatsapp/crm">
            <Button variant="outline" className="gap-2 border-green-200 text-green-700 hover:bg-green-50">
              <Inbox className="w-4 h-4" />
              CRM Inbox
            </Button>
          </Link>
        </div>
      </div>

      {/* ══ SECTION A — Meta API Status ══════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Meta Cloud API Status
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetchMetaStatus} disabled={statusLoading}>
              {statusLoading
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <RefreshCw className="w-4 h-4" />}
              <span className="ml-1">Check Now</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!metaStatus && statusLoading && (
            <div className="flex items-center gap-2 text-muted-foreground text-sm py-4">
              <Loader2 className="w-4 h-4 animate-spin" /> Checking Meta API…
            </div>
          )}

          {metaStatus && (
            <div className="space-y-4">
              {/* Status banner */}
              <div className={cn(
                'p-4 rounded-lg flex items-start gap-3 border',
                metaStatus.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : metaStatus.configured
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-red-50 border-red-200 text-red-900'
              )}>
                {metaStatus.ok
                  ? <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  : metaStatus.configured
                    ? <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    : <XCircle className="w-5 h-5 shrink-0 mt-0.5" />}
                <div>
                  <p className="font-semibold text-sm">
                    {metaStatus.ok
                      ? 'Meta Cloud API is live and operational'
                      : metaStatus.configured
                        ? 'Credentials present but API returned an error'
                        : 'Not configured — WHATSAPP_TOKEN or PHONE_NUMBER_ID missing'}
                  </p>
                  {metaStatus.error && (
                    <p className="text-xs mt-1 font-mono opacity-80">{metaStatus.error}</p>
                  )}
                </div>
              </div>

              {/* Detail grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">Provider</span>
                  <span className="font-semibold text-sm flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-green-600" /> Meta Cloud API
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">Phone Number</span>
                  <span className="font-mono text-sm">{metaStatus.displayName ?? metaStatus.phoneNumber ?? '—'}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">Quality</span>
                  <QualityBadge rating={metaStatus.quality} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">Last Checked</span>
                  <span className="text-xs text-muted-foreground">
                    {metaStatus.checkedAt
                      ? new Date(metaStatus.checkedAt).toLocaleString('en-GB')
                      : '—'}
                  </span>
                </div>
              </div>

              {/* Env var status */}
              <div className="flex gap-3 flex-wrap">
                <Badge variant={metaStatus.configured ? 'default' : 'destructive'} className="text-xs">
                  {metaStatus.configured ? '✓ WHATSAPP_TOKEN set' : '✗ WHATSAPP_TOKEN missing'}
                </Badge>
                <Badge variant={metaStatus.configured ? 'default' : 'destructive'} className="text-xs">
                  {metaStatus.configured ? '✓ PHONE_NUMBER_ID set' : '✗ PHONE_NUMBER_ID missing'}
                </Badge>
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
            Manual Send
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Phone + mode row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Recipient (237XXXXXXXXX)</Label>
              <Input
                placeholder="237670000000"
                value={sendPhone}
                onChange={e => setSendPhone(e.target.value)}
                className="font-mono"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Mode</Label>
              <Select value={sendMode} onValueChange={v => setSendMode(v as 'free' | 'template')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free text</SelectItem>
                  <SelectItem value="template">Named template</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Free text */}
          {sendMode === 'free' && (
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Message</Label>
              <Textarea
                placeholder="Type your message…"
                value={sendMessage}
                onChange={e => setSendMessage(e.target.value)}
                rows={4}
                maxLength={4096}
              />
              <p className="text-xs text-muted-foreground mt-1">{sendMessage.length}/4096</p>
            </div>
          )}

          {/* Template picker */}
          {sendMode === 'template' && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Template</Label>
                <Select value={sendTemplate} onValueChange={v => { setSendTemplate(v); setTemplateParams({}); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a template…" />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATES.map(t => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedTemplate && (
                <div className="p-3 bg-muted/50 rounded-lg">
                  <p className="text-xs text-muted-foreground mb-2">
                    Fields: <span className="font-mono text-foreground">{selectedTemplate.fields}</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedTemplate.fields.split(', ').map(field => (
                      <div key={field}>
                        <Label className="text-xs text-muted-foreground mb-0.5 block">{field}</Label>
                        <Input
                          placeholder={field}
                          value={templateParams[field] ?? ''}
                          onChange={e => handleParamChange(field, e.target.value)}
                          className="text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-4">
            <Button onClick={handleSend} disabled={sending} className="gap-2">
              {sending
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Send className="w-4 h-4" />}
              Send via Meta API
            </Button>
            {sendResult && (
              <p className="text-sm text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                Sent! ID: <span className="font-mono text-xs">{sendResult.messageId ?? '—'}</span>
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* ══ SECTION C — Notification Logs ════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Notification Logs
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetchLogs} disabled={logsLoading}>
              {logsLoading
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <RefreshCw className="w-4 h-4" />}
              <span className="ml-1">Refresh</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3">
            <Select value={filterChannel} onValueChange={setFilterChannel}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Channel" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All channels</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="fcm">FCM</SelectItem>
                <SelectItem value="email">Email</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>

            <Input
              placeholder="Filter by event…"
              value={filterEvent}
              onChange={e => setFilterEvent(e.target.value)}
              className="w-48"
            />

            <Button variant="secondary" size="sm" onClick={fetchLogs}>Apply</Button>
          </div>

          {/* Table */}
          {logsLoading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm py-8 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading logs…
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm">
              No logs found for the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-32">Time</TableHead>
                    <TableHead>Event</TableHead>
                    <TableHead className="w-24">Channel</TableHead>
                    <TableHead className="w-24">Provider</TableHead>
                    <TableHead className="w-20">Status</TableHead>
                    <TableHead>Error / ID</TableHead>
                    <TableHead className="w-20">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map(log => (
                    <TableRow key={log.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {log.createdAt
                          ? new Date(log.createdAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })
                          : '—'}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{log.event}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs capitalize">{log.channel}</Badge>
                      </TableCell>
                      <TableCell className="text-xs">{log.provider}</TableCell>
                      <TableCell>
                        <Badge
                          variant={log.status === 'sent' ? 'default' : 'destructive'}
                          className={cn(
                            'text-xs',
                            log.status === 'sent'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                              : ''
                          )}
                        >
                          {log.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono max-w-[200px] truncate">
                        {log.error ?? log.messageId ?? '—'}
                      </TableCell>
                      <TableCell>
                        {log.status === 'failed' && log.channel === 'whatsapp' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={resendingId === log.id}
                            onClick={() => handleResend(log.id)}
                          >
                            {resendingId === log.id
                              ? <Loader2 className="w-3 h-3 animate-spin" />
                              : 'Retry'}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="text-xs text-muted-foreground">{logs.length} entries (max 100)</p>
        </CardContent>
      </Card>

    </div>
  );
}
