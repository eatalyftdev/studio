'use client';

/**
 * @fileOverview /admin/whatsapp/broadcast — WhatsApp Bulk Broadcast Campaign Builder
 *
 * Sections:
 *   A — Campaign history (from wa_campaigns Firestore collection)
 *   B — New campaign wizard:
 *         1. Audience selector (role group or manual CSV)
 *         2. Message builder (free text or named template with live preview)
 *         3. Delivery — Send Now or Schedule for Later + real-time progress
 */

import React, { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { useAdmin } from '@/hooks/use-admin';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import { buildTemplateMessage } from '@/lib/meta-whatsapp';
import type { WaTemplate } from '@/lib/meta-whatsapp';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import {
  MessageSquare, Send, Users, Loader2, CheckCircle2, XCircle,
  Plus, ArrowLeft, Eye, Radio, Megaphone, FileText,
  Smartphone, Zap, ChevronRight, Clock, CalendarCheck,
} from 'lucide-react';

/* ── Constants ─────────────────────────────────────────────────────────────── */

const AUDIENCE_OPTIONS = [
  { value: 'riders',          label: 'Riders',           desc: 'All active customer accounts',   icon: Users },
  { value: 'drivers',         label: 'Drivers',          desc: 'All active Lyft pilots',         icon: Smartphone },
  { value: 'delivery_agents', label: 'Delivery Agents',  desc: 'All active fleet agents',        icon: Send },
  { value: 'vendors',         label: 'Vendors',          desc: 'All active restaurant partners', icon: Zap },
  { value: 'handymen',        label: 'Handymen',         desc: 'All active technicians',         icon: Zap },
  { value: 'all',             label: 'Everyone',         desc: 'All roles combined',             icon: Radio },
  { value: 'csv',             label: 'Custom List',      desc: 'Paste specific phone numbers',   icon: FileText },
];

const TEMPLATES: { value: WaTemplate; label: string; fields: string[] }[] = [
  { value: 'promoCode',        label: 'Promo / Campaign',  fields: ['code', 'message', 'discount', 'expiry', 'minOrder'] },
  { value: 'orderConfirmed',   label: 'Order Confirmed',   fields: ['orderId', 'total', 'eta'] },
  { value: 'rideAccepted',     label: 'Ride Accepted',     fields: ['driverName', 'plate', 'eta'] },
  { value: 'busTicketBooked',  label: 'Bus Ticket Booked', fields: ['route', 'departure', 'seat', 'ref'] },
  { value: 'walletCredited',   label: 'Wallet Credited',   fields: ['amount', 'newBalance', 'ref'] },
  { value: 'walletTopup',      label: 'Wallet Top-up',     fields: ['amount', 'newBalance', 'ref', 'provider'] },
  { value: 'otpCode',          label: 'OTP Code',          fields: ['code', 'minutes'] },
  { value: 'tripStatusUpdate', label: 'Trip Update',       fields: ['status', 'detail'] },
  { value: 'driverJobAlert',   label: 'Driver Job Alert',  fields: ['pickupAddress', 'distance', 'reward'] },
];

/* ── Types ─────────────────────────────────────────────────────────────────── */

interface WaCampaign {
  id: string;
  campaignName: string;
  audience: string;
  template: string | null;
  message: string;
  total: number;
  sent: number;
  failed: number;
  status: 'sending' | 'sent' | 'failed' | 'scheduled';
  createdAt: any;
  sentAt?: any;
  scheduledAt?: any;
}

interface SendProgress {
  phase: 'resolving' | 'sending' | 'done' | 'scheduled' | 'error';
  sent: number;
  failed: number;
  total: number;
  campaignId?: string;
  scheduledAt?: string;
  error?: string;
}

/* ── Sub-components ─────────────────────────────────────────────────────────── */

function StatusPill({ status }: { status: WaCampaign['status'] }) {
  const map: Record<string, string> = {
    sending:   'bg-blue-100 text-blue-700 border-blue-200',
    sent:      'bg-emerald-100 text-emerald-700 border-emerald-200',
    failed:    'bg-red-100 text-red-700 border-red-200',
    scheduled: 'bg-amber-100 text-amber-700 border-amber-200',
  };
  const icons: Record<string, React.ElementType> = {
    sending:   Loader2,
    sent:      CheckCircle2,
    failed:    XCircle,
    scheduled: Clock,
  };
  const Icon = icons[status] ?? CheckCircle2;
  return (
    <Badge className={cn('border text-[10px] font-black uppercase tracking-widest gap-1 h-5', map[status] ?? map.sent)}>
      <Icon size={9} className={status === 'sending' ? 'animate-spin' : ''} />
      {status}
    </Badge>
  );
}

/* ── Page ───────────────────────────────────────────────────────────────────── */

export default function WhatsAppBroadcastPage() {
  const { isAdmin, isLoading: adminLoading } = useAdmin();
  const { user } = useUser();
  const { toast } = useToast();
  const firestore = useFirestore();

  /* campaign history */
  const campaignsQ = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'wa_campaigns'), orderBy('createdAt', 'desc')) : null,
    [firestore]
  );
  const { data: campaigns, isLoading: campaignsLoading } = useCollection<WaCampaign>(campaignsQ);

  /* wizard state */
  const [isOpen, setIsOpen]             = useState(false);
  const [step, setStep]                 = useState<1 | 2 | 3>(1);
  const [audience, setAudience]         = useState('riders');
  const [csvText, setCsvText]           = useState('');
  const [mode, setMode]                 = useState<'free' | 'template'>('free');
  const [campaignName, setCampaignName] = useState('');
  const [freeMessage, setFreeMessage]   = useState('');
  const [template, setTemplate]         = useState<WaTemplate>('promoCode');
  const [tplParams, setTplParams]       = useState<Record<string, string>>({});
  const [preview, setPreview]           = useState('');
  const [progress, setProgress]         = useState<SendProgress | null>(null);
  const [sending, setSending]           = useState(false);

  /* scheduling state */
  const [scheduleMode, setScheduleMode] = useState<'now' | 'later'>('now');
  const [scheduledAt, setScheduledAt]   = useState('');

  /* live template preview */
  useEffect(() => {
    if (mode === 'template') {
      setPreview(buildTemplateMessage(template, tplParams));
    } else {
      setPreview(freeMessage);
    }
  }, [mode, template, tplParams, freeMessage]);

  const resetWizard = () => {
    setStep(1); setAudience('riders'); setCsvText('');
    setMode('free'); setCampaignName(''); setFreeMessage('');
    setTemplate('promoCode'); setTplParams({}); setProgress(null);
    setScheduleMode('now'); setScheduledAt('');
  };

  const handleOpen  = () => { resetWizard(); setIsOpen(true); };
  const handleClose = () => { if (!sending) { setIsOpen(false); resetWizard(); } };

  const handleParamChange = (key: string, val: string) =>
    setTplParams(prev => ({ ...prev, [key]: val }));

  /* min datetime value — 5 minutes from now */
  const minScheduledAt = new Date(Date.now() + 5 * 60 * 1000).toISOString().slice(0, 16);

  const handleSend = useCallback(async () => {
    if (!user) return;
    const message = mode === 'template'
      ? buildTemplateMessage(template, tplParams)
      : freeMessage.trim();

    if (!message) { toast({ title: 'Message cannot be empty', variant: 'destructive' }); return; }
    if (!campaignName.trim()) { toast({ title: 'Please enter a campaign name', variant: 'destructive' }); return; }

    if (scheduleMode === 'later') {
      if (!scheduledAt) { toast({ title: 'Please pick a date & time to schedule', variant: 'destructive' }); return; }
      const d = new Date(scheduledAt);
      if (isNaN(d.getTime()) || d <= new Date()) {
        toast({ title: 'Scheduled time must be in the future', variant: 'destructive' }); return;
      }
    }

    setSending(true);
    setProgress({ phase: 'resolving', sent: 0, failed: 0, total: 0 });

    try {
      const token = await (user as any).getIdToken();
      const csvNumbers = audience === 'csv'
        ? csvText.split(/[\n,]+/).map(s => s.trim()).filter(Boolean)
        : [];

      setProgress(p => p ? { ...p, phase: 'sending' } : p);

      const body: Record<string, any> = {
        audience,
        csvNumbers,
        template:       mode === 'template' ? template : undefined,
        templateParams: mode === 'template' ? tplParams : undefined,
        customMessage:  mode === 'free' ? message : undefined,
        campaignName:   campaignName.trim(),
      };

      if (scheduleMode === 'later' && scheduledAt) {
        body.scheduledAt = new Date(scheduledAt).toISOString();
      }

      const res  = await apiClient('/api/admin/whatsapp/broadcast', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body:    JSON.stringify(body),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        if (data.scheduled) {
          setProgress({
            phase: 'scheduled', sent: 0, failed: 0, total: 0,
            campaignId: data.campaignId, scheduledAt: data.scheduledAt,
          });
          toast({
            title:       'Campaign Scheduled ✅',
            description: `Will be sent on ${format(new Date(data.scheduledAt), 'MMM d, yyyy · HH:mm')}`,
          });
        } else {
          setProgress({ phase: 'done', sent: data.sent, failed: data.failed, total: data.total, campaignId: data.campaignId });
          toast({ title: 'Broadcast Complete ✅', description: `${data.sent} sent · ${data.failed} failed out of ${data.total} recipients` });
        }
      } else {
        setProgress({ phase: 'error', sent: 0, failed: 0, total: 0, error: data.error || 'Unknown error' });
        toast({ title: 'Broadcast failed', description: data.error || 'Unknown error', variant: 'destructive' });
      }
    } catch (err: any) {
      setProgress({ phase: 'error', sent: 0, failed: 0, total: 0, error: err.message });
      toast({ title: 'Network error', description: err.message, variant: 'destructive' });
    } finally {
      setSending(false);
    }
  }, [user, mode, template, tplParams, freeMessage, campaignName, audience, csvText, scheduleMode, scheduledAt, toast]);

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
      <div className="flex items-center justify-center h-64 text-muted-foreground text-sm">
        Access denied — administrator account required.
      </div>
    );
  }

  /* ── Stats ───────────────────────────────────────────────────────────────── */
  const allCampaigns  = (campaigns || []).filter(c => c.id !== '_init');
  const totalSent     = allCampaigns.reduce((s, c) => s + (c.sent    || 0), 0);
  const totalFailed   = allCampaigns.reduce((s, c) => s + (c.failed  || 0), 0);
  const totalScheduled = allCampaigns.filter(c => c.status === 'scheduled').length;

  const selectedTpl = TEMPLATES.find(t => t.value === template);

  const isSendDisabled = sending ||
    (scheduleMode === 'later' && (!scheduledAt || new Date(scheduledAt) <= new Date()));

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-7xl mx-auto">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 flex-wrap">
        <Link href="/admin/whatsapp">
          <Button variant="ghost" size="icon" className="rounded-xl">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div className="p-2 rounded-xl bg-green-500/10 border border-green-200">
          <Megaphone className="w-6 h-6 text-green-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold">WhatsApp Broadcast Campaigns</h1>
          <p className="text-muted-foreground text-sm">Bulk message any audience segment via Meta Cloud API</p>
        </div>
        <Button onClick={handleOpen} className="gap-2 bg-green-600 hover:bg-green-700 text-white">
          <Plus className="w-4 h-4" /> New Campaign
        </Button>
      </div>

      {/* ── Stats ──────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Campaigns',    value: allCampaigns.length,                                                                         color: 'text-green-600' },
          { label: 'Total Sent',   value: totalSent.toLocaleString(),                                                                  color: 'text-emerald-600' },
          { label: 'Failed',       value: totalFailed.toLocaleString(),                                                                color: 'text-red-500' },
          { label: 'Scheduled',    value: totalScheduled,                                                                              color: 'text-amber-500' },
          { label: 'Success Rate', value: totalSent + totalFailed > 0 ? `${Math.round(totalSent / (totalSent + totalFailed) * 100)}%` : '—', color: 'text-blue-600' },
        ].map(({ label, value, color }) => (
          <Card key={label} className="rounded-2xl border-border/50">
            <CardContent className="p-4">
              <p className={cn('text-2xl font-black', color)}>{value}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mt-0.5">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Campaign History ────────────────────────────────────────────────── */}
      <Card className="rounded-2xl border-border/50">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg font-black uppercase tracking-tight">
              <Radio className="w-5 h-5 text-green-600" /> Broadcast History
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {campaignsLoading ? (
            <div className="flex items-center gap-2 py-8 text-muted-foreground text-sm">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading campaigns…
            </div>
          ) : allCampaigns.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Megaphone className="w-10 h-10 text-muted-foreground/30 mb-3" />
              <p className="text-sm font-bold text-muted-foreground">No campaigns yet</p>
              <p className="text-xs text-muted-foreground/60 mt-1">Create your first WhatsApp broadcast to get started.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {allCampaigns.map(c => (
                <div key={c.id} className="flex items-center gap-4 p-4 rounded-xl border border-border/50 bg-secondary/20 hover:bg-secondary/40 transition-colors">
                  <div className={cn(
                    'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                    c.status === 'scheduled' ? 'bg-amber-500/10' : 'bg-green-500/10'
                  )}>
                    {c.status === 'scheduled'
                      ? <Clock className="w-5 h-5 text-amber-600" />
                      : <MessageSquare className="w-5 h-5 text-green-600" />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-0.5">
                      <span className="font-bold text-sm truncate">{c.campaignName}</span>
                      <StatusPill status={c.status} />
                      <Badge variant="outline" className="text-[9px] font-black uppercase h-5 px-2">
                        {AUDIENCE_OPTIONS.find(a => a.value === c.audience)?.label || c.audience}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground truncate max-w-md">{c.message}</p>
                    {c.status === 'scheduled' && c.scheduledAt ? (
                      <p className="text-[10px] text-amber-600 font-black uppercase tracking-widest mt-0.5">
                        Scheduled: {format(c.scheduledAt?.toDate?.() || new Date(c.scheduledAt), 'MMM d, yyyy · HH:mm')}
                      </p>
                    ) : c.createdAt ? (
                      <p className="text-[10px] text-muted-foreground/60 mt-0.5 font-black uppercase tracking-widest">
                        {format(c.createdAt?.toDate?.() || new Date(), 'MMM d, yyyy · HH:mm')}
                      </p>
                    ) : null}
                  </div>
                  <div className="text-right shrink-0 space-y-0.5">
                    {c.status === 'scheduled' ? (
                      <p className="text-sm font-black text-amber-600">Pending</p>
                    ) : (
                      <>
                        <p className="text-sm font-black text-emerald-600">{(c.sent   || 0).toLocaleString()} sent</p>
                        {(c.failed || 0) > 0 && (
                          <p className="text-xs font-bold text-red-500">{c.failed} failed</p>
                        )}
                      </>
                    )}
                    <p className="text-[10px] text-muted-foreground/60 font-medium">{(c.total || 0).toLocaleString()} total</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ══════════════════════════════════════════════════════════════════════
         CAMPAIGN WIZARD DIALOG
      ══════════════════════════════════════════════════════════════════════ */}
      <Dialog open={isOpen} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-black uppercase tracking-tight">
              <Megaphone className="w-5 h-5 text-green-600" /> New WhatsApp Campaign
            </DialogTitle>
          </DialogHeader>

          {/* Step indicator */}
          <div className="flex items-center gap-2 mb-2">
            {([1, 2, 3] as const).map(s => (
              <React.Fragment key={s}>
                <div className={cn(
                  'flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest px-3 h-7 rounded-full transition-all',
                  step === s ? 'bg-green-600 text-white' : step > s ? 'bg-green-100 text-green-700' : 'bg-secondary text-muted-foreground'
                )}>
                  {step > s ? <CheckCircle2 size={10} /> : null}
                  {s === 1 ? 'Audience' : s === 2 ? 'Message' : 'Delivery'}
                </div>
                {s < 3 && <ChevronRight size={12} className="text-muted-foreground shrink-0" />}
              </React.Fragment>
            ))}
          </div>

          {/* ── Step 1: Audience ─────────────────────────────────────────── */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">Campaign Name</Label>
                <Input
                  placeholder="Summer Sale Promo · June 2026"
                  value={campaignName}
                  onChange={e => setCampaignName(e.target.value)}
                  className="h-12 rounded-xl"
                />
              </div>

              <div>
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">Target Audience</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {AUDIENCE_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => setAudience(opt.value)}
                      className={cn(
                        'flex items-center gap-3 p-3 rounded-xl border text-left transition-all',
                        audience === opt.value
                          ? 'border-green-600 bg-green-50 dark:bg-green-950/30'
                          : 'border-border/50 bg-secondary/20 hover:border-green-300'
                      )}
                    >
                      <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', audience === opt.value ? 'bg-green-600 text-white' : 'bg-secondary text-muted-foreground')}>
                        <opt.icon size={14} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black uppercase tracking-wide">{opt.label}</p>
                        <p className="text-[10px] text-muted-foreground leading-none mt-0.5">{opt.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {audience === 'csv' && (
                <div>
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">
                    Phone Numbers (237XXXXXXXXX, one per line or comma-separated)
                  </Label>
                  <Textarea
                    placeholder="237670000001&#10;237670000002&#10;237680000003"
                    value={csvText}
                    onChange={e => setCsvText(e.target.value)}
                    rows={6}
                    className="font-mono text-xs rounded-xl"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {csvText.split(/[\n,]+/).filter(s => /^237[2-9]\d{8}$/.test(s.trim())).length} valid numbers detected
                  </p>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <Button
                  onClick={() => setStep(2)}
                  disabled={!campaignName.trim() || (audience === 'csv' && csvText.split(/[\n,]+/).filter(s => /^237[2-9]\d{8}$/.test(s.trim())).length === 0)}
                  className="gap-2 bg-green-600 hover:bg-green-700 text-white"
                >
                  Next: Message <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          )}

          {/* ── Step 2: Message Builder ─────────────────────────────────── */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">Message Type</Label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setMode('free')}
                    className={cn('flex-1 py-2.5 rounded-xl text-xs font-black uppercase border transition-all', mode === 'free' ? 'bg-green-600 text-white border-green-600' : 'border-border bg-secondary/30 text-muted-foreground hover:border-green-400')}
                  >
                    Free Text
                  </button>
                  <button
                    onClick={() => setMode('template')}
                    className={cn('flex-1 py-2.5 rounded-xl text-xs font-black uppercase border transition-all', mode === 'template' ? 'bg-green-600 text-white border-green-600' : 'border-border bg-secondary/30 text-muted-foreground hover:border-green-400')}
                  >
                    Named Template
                  </button>
                </div>
              </div>

              {mode === 'free' && (
                <div>
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">Message</Label>
                  <Textarea
                    placeholder="Type your message in English…"
                    value={freeMessage}
                    onChange={e => setFreeMessage(e.target.value)}
                    rows={6}
                    maxLength={4096}
                    className="rounded-xl text-sm"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">{freeMessage.length}/4096</p>
                </div>
              )}

              {mode === 'template' && (
                <div className="space-y-3">
                  <div>
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">Template</Label>
                    <Select value={template} onValueChange={v => { setTemplate(v as WaTemplate); setTplParams({}); }}>
                      <SelectTrigger className="h-12 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TEMPLATES.map(t => (
                          <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedTpl && selectedTpl.fields.length > 0 && (
                    <div className="p-3 bg-secondary/30 rounded-xl space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Template Fields</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedTpl.fields.map(field => (
                          <div key={field}>
                            <Label className="text-[10px] text-muted-foreground mb-0.5 block">{field}</Label>
                            <Input
                              placeholder={field}
                              value={tplParams[field] ?? ''}
                              onChange={e => handleParamChange(field, e.target.value)}
                              className="h-9 text-sm rounded-lg"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live preview */}
              {preview && (
                <div className="rounded-xl border border-green-200 bg-green-50 dark:bg-green-950/20 dark:border-green-900 p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-green-700 dark:text-green-400 mb-2 flex items-center gap-1">
                    <Eye size={10} /> Live Preview
                  </p>
                  <pre className="text-xs text-foreground whitespace-pre-wrap font-sans leading-relaxed">{preview}</pre>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <Button variant="outline" onClick={() => setStep(1)} className="rounded-xl">Back</Button>
                <Button
                  onClick={() => setStep(3)}
                  disabled={mode === 'free' ? !freeMessage.trim() : false}
                  className="gap-2 bg-green-600 hover:bg-green-700 text-white"
                >
                  Delivery Options <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          )}

          {/* ── Step 3: Delivery ────────────────────────────────────────── */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Summary */}
              <div className="rounded-xl border border-border/50 bg-secondary/20 divide-y divide-border/40">
                {[
                  { label: 'Campaign', value: campaignName },
                  { label: 'Audience', value: AUDIENCE_OPTIONS.find(a => a.value === audience)?.label ?? audience },
                  { label: 'Mode',     value: mode === 'template' ? `Template: ${TEMPLATES.find(t => t.value === template)?.label}` : 'Free text' },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between px-4 py-3">
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{label}</span>
                    <span className="text-sm font-bold">{value}</span>
                  </div>
                ))}
              </div>

              {/* Message preview */}
              <div className="rounded-xl border border-border/50 bg-secondary/20 p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Message Preview</p>
                <pre className="text-xs text-foreground whitespace-pre-wrap font-sans leading-relaxed max-h-40 overflow-y-auto">{preview}</pre>
              </div>

              {/* ── Schedule toggle ─────────────────────────────────────── */}
              {!progress && (
                <div className="space-y-3">
                  <div>
                    <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">
                      When to Send
                    </Label>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setScheduleMode('now')}
                        className={cn(
                          'flex-1 py-3 rounded-xl text-xs font-black uppercase border transition-all flex items-center justify-center gap-2',
                          scheduleMode === 'now'
                            ? 'bg-green-600 text-white border-green-600'
                            : 'border-border bg-secondary/30 text-muted-foreground hover:border-green-400'
                        )}
                      >
                        <Send size={13} /> Send Now
                      </button>
                      <button
                        onClick={() => setScheduleMode('later')}
                        className={cn(
                          'flex-1 py-3 rounded-xl text-xs font-black uppercase border transition-all flex items-center justify-center gap-2',
                          scheduleMode === 'later'
                            ? 'bg-amber-500 text-white border-amber-500'
                            : 'border-border bg-secondary/30 text-muted-foreground hover:border-amber-400'
                        )}
                      >
                        <Clock size={13} /> Schedule Later
                      </button>
                    </div>
                  </div>

                  {scheduleMode === 'later' && (
                    <div>
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2 block">
                        Date &amp; Time
                      </Label>
                      <Input
                        type="datetime-local"
                        value={scheduledAt}
                        onChange={e => setScheduledAt(e.target.value)}
                        min={minScheduledAt}
                        className="h-12 rounded-xl"
                      />
                      <p className="text-[10px] text-muted-foreground mt-1">
                        The broadcast will be dispatched automatically by the scheduler job.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Progress / result */}
              {progress && (
                <div className="rounded-xl border border-border/50 p-4 space-y-3">
                  {progress.phase === 'resolving' && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin" /> Resolving recipients…
                    </div>
                  )}
                  {progress.phase === 'sending' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <Loader2 className="w-4 h-4 animate-spin text-green-600" />
                        <span className="font-medium">Sending broadcast…</span>
                      </div>
                      <Progress value={progress.total > 0 ? ((progress.sent + progress.failed) / progress.total) * 100 : 10} className="h-2" />
                    </div>
                  )}
                  {progress.phase === 'done' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-emerald-700 font-bold">
                        <CheckCircle2 className="w-5 h-5" /> Campaign complete!
                      </div>
                      <div className="flex gap-4 text-sm">
                        <span className="text-emerald-600 font-bold">{progress.sent} sent</span>
                        {progress.failed > 0 && <span className="text-red-500 font-bold">{progress.failed} failed</span>}
                        <span className="text-muted-foreground">of {progress.total} total</span>
                      </div>
                      {progress.total > 0 && (
                        <Progress value={(progress.sent / progress.total) * 100} className="h-2" />
                      )}
                    </div>
                  )}
                  {progress.phase === 'scheduled' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-amber-700 font-bold">
                        <CalendarCheck className="w-5 h-5" /> Campaign Scheduled!
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Will be sent on{' '}
                        <span className="font-bold text-foreground">
                          {progress.scheduledAt
                            ? format(new Date(progress.scheduledAt), 'EEEE, MMMM d · HH:mm')
                            : scheduledAt}
                        </span>
                        . The WA Broadcast Scheduler job will pick it up automatically.
                      </p>
                    </div>
                  )}
                  {progress.phase === 'error' && (
                    <div className="flex items-start gap-2 text-sm text-red-600">
                      <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <span>{progress.error || 'An error occurred'}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between pt-2 gap-3">
                <Button variant="outline" onClick={() => setStep(2)} disabled={sending} className="rounded-xl">
                  Back
                </Button>
                {(progress?.phase === 'done' || progress?.phase === 'scheduled') ? (
                  <Button
                    onClick={handleClose}
                    className={cn('gap-2 text-white rounded-xl', progress.phase === 'scheduled' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-600 hover:bg-emerald-700')}
                  >
                    <CheckCircle2 size={14} /> Done
                  </Button>
                ) : (
                  <Button
                    onClick={handleSend}
                    disabled={isSendDisabled}
                    className={cn(
                      'gap-2 text-white rounded-xl flex-1',
                      scheduleMode === 'later'
                        ? 'bg-amber-500 hover:bg-amber-600'
                        : 'bg-green-600 hover:bg-green-700'
                    )}
                  >
                    {sending ? (
                      <><Loader2 size={14} className="animate-spin" /> {scheduleMode === 'later' ? 'Scheduling…' : 'Sending…'}</>
                    ) : scheduleMode === 'later' ? (
                      <><Clock size={14} /> Schedule Campaign</>
                    ) : (
                      <><Send size={14} /> Send Broadcast</>
                    )}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
