'use client';

import React, { useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import {
  Mail, Plus, Send, Users, Zap, CheckCircle2, Clock, XCircle,
  BarChart3, Eye, MousePointer, Megaphone, FileText, Loader2,
  Play, Sparkles, ArrowRight, Target, LayoutTemplate, Variable,
  RefreshCw, AlertCircle,
} from 'lucide-react';
import { DEFAULT_SENDERS } from '@/lib/mail/types';
import { apiClient } from '@/lib/api-client';

type Campaign = {
  id: string;
  name: string;
  subject: string;
  htmlContent: string;
  audience: string;
  status: 'DRAFT' | 'SENDING' | 'SENT' | 'SCHEDULED' | 'FAILED';
  templateId?: string;
  fromSender?: string;
  recipientCount?: number;
  sentCount?: number;
  openCount?: number;
  clickCount?: number;
  createdAt: any;
  sentAt?: any;
};

type EmailTemplate = {
  id: string;
  name?: string;
  subject: string;
  htmlContent: string;
  category?: string;
  fromSender?: string;
};

type EmailSequence = {
  id: string;
  name: string;
  trigger: string;
  audience: string;
  status: 'draft' | 'active' | 'paused';
  steps: { day: number; label: string; templateId?: string }[];
  color: string;
  bgColor: string;
  createdAt: any;
};

const AUDIENCE_OPTIONS = [
  { value: 'all',      label: 'All Users',   desc: 'Everyone on the platform',     icon: Users },
  { value: 'customer', label: 'Customers',   desc: 'Riders & food order users',    icon: Target },
  { value: 'driver',   label: 'Drivers',     desc: 'LyftGo pilot network',         icon: Zap },
  { value: 'vendor',   label: 'Vendors',     desc: 'Restaurant & shop partners',   icon: Megaphone },
];

const DEFAULT_SEQUENCES = [
  {
    name: 'User Welcome Sequence',
    trigger: 'New signup',
    audience: 'all',
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
    steps: [
      { day: 0, label: 'Welcome to EataLyft' },
      { day: 1, label: 'How to Book a Ride' },
      { day: 2, label: 'Explore All Services' },
      { day: 3, label: 'First Order Incentive' },
    ],
  },
  {
    name: 'Earn with EataLyft',
    trigger: 'User clicks "Earn"',
    audience: 'all',
    color: 'text-green-500',
    bgColor: 'bg-green-500/10',
    steps: [
      { day: 0, label: 'Start Earning Today' },
      { day: 1, label: 'Driver & Delivery Guide' },
      { day: 2, label: 'Earnings Potential' },
      { day: 3, label: 'Apply Now CTA' },
    ],
  },
  {
    name: 'Re-engagement / Retention',
    trigger: 'User inactive for 3+ days',
    audience: 'all',
    color: 'text-orange-500',
    bgColor: 'bg-orange-500/10',
    steps: [
      { day: 3, label: 'We Miss You' },
      { day: 5, label: 'Discount Offer' },
      { day: 7, label: 'Come Back Bonus' },
    ],
  },
];

function StatusBadge({ status }: { status: Campaign['status'] }) {
  const config: Record<string, { label: string; className: string; Icon: any }> = {
    DRAFT:     { label: 'Draft',      className: 'bg-secondary text-muted-foreground border-border',         Icon: FileText },
    SENDING:   { label: 'Sending...', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20',           Icon: Loader2 },
    SENT:      { label: 'Sent',       className: 'bg-green-500/10 text-green-500 border-green-500/20',        Icon: CheckCircle2 },
    SCHEDULED: { label: 'Scheduled',  className: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',     Icon: Clock },
    FAILED:    { label: 'Failed',     className: 'bg-destructive/10 text-destructive border-destructive/20',  Icon: XCircle },
  };
  const { label, className, Icon } = config[status] || config.DRAFT;
  return (
    <Badge variant="outline" className={cn('h-6 text-[9px] font-black uppercase tracking-widest px-2.5 gap-1.5', className)}>
      <Icon size={9} className={status === 'SENDING' ? 'animate-spin' : ''} /> {label}
    </Badge>
  );
}

function applyPreview(html: string): string {
  return html.replace(/\{\{(\w+)\}\}/g,
    (_, k) => `<span style="background:#fef3c7;color:#92400e;padding:1px 4px;border-radius:3px;font-size:10px">{{${k}}}</span>`
  );
}

export default function CampaignManagerPage() {
  const firestore  = useFirestore();
  const { toast }  = useToast();
  const { user } = useUser();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSending, setIsSending]       = useState<string | null>(null);
  const [activeTab, setActiveTab]       = useState('campaigns');
  const [savingSeq, setSavingSeq]       = useState<string | null>(null);

  const [form, setForm] = useState({
    name:        '',
    subject:     '',
    htmlContent: '',
    audience:    'all' as string,
    fromSender:  'promotions',
    templateId:  '',
  });
  const [dialogTab, setDialogTab]   = useState<'template' | 'custom'>('template');
  const [previewMode, setPreviewMode] = useState(false);

  // ── Firestore data ─────────────────────────────────────────────────────────
  const campaignsQ = useMemoFirebase(() =>
    firestore ? query(collection(firestore, 'email_campaigns'), orderBy('createdAt', 'desc')) : null,
    [firestore]
  );
  const templatesQ = useMemoFirebase(() =>
    firestore ? query(collection(firestore, 'system/settings/email_templates')) : null,
    [firestore]
  );
  const sequencesQ = useMemoFirebase(() =>
    firestore ? query(collection(firestore, 'email_sequences'), orderBy('createdAt', 'desc')) : null,
    [firestore]
  );

  const { data: campaigns,  isLoading: campaignsLoading }  = useCollection<Campaign>(campaignsQ);
  const { data: fsTemplates } = useCollection<EmailTemplate>(templatesQ);
  const { data: dbSequences } = useCollection<EmailSequence>(sequencesQ);

  const templates = (fsTemplates || []).filter(t => t.id !== '_init');

  // Merge: DB sequences take priority; fill in any defaults not yet saved
  const displaySequences: (EmailSequence & { isDefault?: boolean })[] = React.useMemo(() => {
    if (!dbSequences) return DEFAULT_SEQUENCES.map(s => ({ ...s, id: '', status: 'draft' as const, createdAt: null, isDefault: true }));
    const names = new Set(dbSequences.map(s => s.name));
    const defaults = DEFAULT_SEQUENCES
      .filter(d => !names.has(d.name))
      .map(d => ({ ...d, id: '', status: 'draft' as const, createdAt: null, isDefault: true }));
    return [...dbSequences, ...defaults];
  }, [dbSequences]);

  // ── Campaign handlers ──────────────────────────────────────────────────────
  const handleLoadTemplate = (t: EmailTemplate) => {
    setForm(f => ({
      ...f,
      templateId:  t.id,
      name:        t.name || t.id,
      subject:     t.subject || f.subject,
      htmlContent: t.htmlContent || f.htmlContent,
      fromSender:  t.fromSender || f.fromSender,
    }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firestore || !form.name || !form.subject || !form.htmlContent) return;
    const col = collection(firestore, 'email_campaigns');
    await addDocumentNonBlocking(col, {
      name:          form.name,
      subject:       form.subject,
      htmlContent:   form.htmlContent,
      audience:      form.audience,
      fromSender:    form.fromSender,
      templateId:    form.templateId || null,
      status:        'DRAFT',
      createdAt:     serverTimestamp(),
      recipientCount: 0,
      sentCount:      0,
      openCount:      0,
      clickCount:     0,
    });
    toast({ title: 'Campaign Created', description: 'Saved as draft. Review and launch when ready.' });
    setIsCreateOpen(false);
    setForm({ name: '', subject: '', htmlContent: '', audience: 'all', fromSender: 'promotions', templateId: '' });
    setPreviewMode(false);
    setDialogTab('template');
  };

  const handleSend = async (campaign: Campaign) => {
    if (!firestore || !user) return;
    setIsSending(campaign.id);
    try {
      const token = await (user as any).getIdToken();
      const res = await apiClient('/api/email/campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ campaignId: campaign.id }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: 'Campaign Sent!', description: `${data.sent} emails dispatched successfully.` });
      } else {
        toast({ title: 'Send Failed', description: data.error || 'Unknown error', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Network Error', variant: 'destructive' });
    }
    setIsSending(null);
  };

  // ── Sequence handlers ──────────────────────────────────────────────────────
  const handleSaveSequence = async (seq: typeof displaySequences[0]) => {
    if (!firestore) return;
    const id = seq.id || seq.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    setSavingSeq(id);
    try {
      await setDoc(doc(firestore, 'email_sequences', id), {
        name:      seq.name,
        trigger:   seq.trigger,
        audience:  seq.audience,
        color:     seq.color,
        bgColor:   seq.bgColor,
        steps:     seq.steps,
        status:    'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      toast({ title: 'Sequence Activated', description: `${seq.name} is now live.` });
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    }
    setSavingSeq(null);
  };

  const handleLaunchSequence = async (seq: typeof displaySequences[0]) => {
    if (!firestore || !user) return;
    const firstStep = seq.steps[0];
    if (!firstStep) { toast({ title: 'No steps defined', variant: 'destructive' }); return; }

    setSavingSeq(seq.id || seq.name);
    try {
      // Save sequence to Firestore first if needed
      await handleSaveSequence(seq);

      // Find a matching template for the first step
      const tpl = templates.find(t =>
        t.name?.toLowerCase().includes(firstStep.label.toLowerCase().split(' ')[0]) ||
        firstStep.templateId === t.id
      );

      if (!tpl && templates.length === 0) {
        toast({ title: 'No templates available', description: 'Create an email template first in Template Builder.', variant: 'destructive' });
        setSavingSeq(null);
        return;
      }

      const campCol = collection(firestore, 'email_campaigns');
      const campDoc = await addDocumentNonBlocking(campCol, {
        name:        `[SEQ] ${seq.name} — Day ${firstStep.day}`,
        subject:     tpl?.subject || `[${seq.name}] ${firstStep.label}`,
        htmlContent: tpl?.htmlContent || `<h2>${firstStep.label}</h2><p>Hi {{name}},</p><p>This is the first email in the ${seq.name} sequence.</p>`,
        audience:    seq.audience === 'all' ? 'all' : seq.audience,
        fromSender:  tpl?.fromSender || 'promotions',
        templateId:  tpl?.id || null,
        status:      'DRAFT',
        createdAt:   serverTimestamp(),
        recipientCount: 0, sentCount: 0, openCount: 0, clickCount: 0,
      });

      if (campDoc?.id) {
        const token = await (user as any).getIdToken();
        const res = await apiClient('/api/email/campaign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ campaignId: campDoc.id }),
        });
        const data = await res.json();
        if (data.success) {
          toast({ title: 'Sequence Launched!', description: `Day ${firstStep.day} email sent to ${data.sent} recipients.` });
        } else {
          toast({ title: 'Send Failed', description: data.error, variant: 'destructive' });
        }
      }
    } catch (err: any) {
      toast({ title: 'Launch Failed', description: err.message, variant: 'destructive' });
    }
    setSavingSeq(null);
  };

  const handlePauseSequence = async (seq: EmailSequence) => {
    if (!firestore) return;
    setSavingSeq(seq.id);
    try {
      await setDoc(doc(firestore, 'email_sequences', seq.id), {
        status: seq.status === 'active' ? 'paused' : 'active',
        updatedAt: serverTimestamp(),
      }, { merge: true });
      toast({ title: seq.status === 'active' ? 'Sequence Paused' : 'Sequence Resumed' });
    } catch (err: any) {
      toast({ title: 'Failed', description: err.message, variant: 'destructive' });
    }
    setSavingSeq(null);
  };

  const stats = {
    total:         (campaigns?.filter(c => c.id !== '_init') || []).length,
    sent:          (campaigns?.filter(c => c.status === 'SENT') || []).length,
    totalDelivered: (campaigns || []).reduce((a, c) => a + (c.sentCount || 0), 0),
  };

  const selectedTpl = templates.find(t => t.id === form.templateId);

  if (campaignsLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-8 animate-in fade-in duration-700">

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
            <Megaphone size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Campaign Engine</h2>
            <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Email Growth & Automation Hub</p>
          </div>
        </div>
        <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-7 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20 rounded-xl">
          <Plus size={16} className="mr-2" /> New Campaign
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Campaigns', value: stats.total, icon: Mail, color: 'text-blue-500' },
          { label: 'Sent Campaigns',  value: stats.sent,  icon: CheckCircle2, color: 'text-green-500' },
          { label: 'Emails Delivered', value: stats.totalDelivered.toLocaleString(), icon: Send, color: 'text-primary' },
        ].map(stat => (
          <Card key={stat.label} className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden">
            <CardContent className="p-6 flex items-center gap-5">
              <div className={cn('size-12 rounded-2xl bg-secondary flex items-center justify-center', stat.color)}>
                <stat.icon size={22} />
              </div>
              <div>
                <p className="text-2xl font-black">{stat.value}</p>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">{stat.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-secondary/30 h-12 p-1.5 rounded-2xl border border-border/50 inline-flex gap-1 mb-6">
          <TabsTrigger value="campaigns" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-6 data-[state=active]:bg-card data-[state=active]:shadow h-full">
            Campaigns
          </TabsTrigger>
          <TabsTrigger value="templates" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-6 data-[state=active]:bg-card data-[state=active]:shadow h-full">
            Templates
          </TabsTrigger>
          <TabsTrigger value="sequences" className="rounded-xl font-black text-[10px] uppercase tracking-widest px-6 data-[state=active]:bg-card data-[state=active]:shadow h-full">
            Sequences
          </TabsTrigger>
        </TabsList>

        {/* ── CAMPAIGNS ────────────────────────────────────────────────────── */}
        <TabsContent value="campaigns" className="m-0 space-y-4">
          {(campaigns?.filter(c => c.id !== '_init') || []).length === 0 ? (
            <div className="rounded-[2.5rem] border border-dashed border-border bg-secondary/20 p-20 text-center">
              <Megaphone size={48} className="mx-auto mb-6 opacity-20" />
              <h3 className="text-xl font-black uppercase tracking-tight">No campaigns yet</h3>
              <p className="text-muted-foreground text-sm mt-2 font-medium">Create your first email campaign to start reaching your users.</p>
              <Button onClick={() => setIsCreateOpen(true)} className="mt-6 font-black uppercase tracking-widest text-xs h-12 px-8 rounded-xl">
                <Plus size={14} className="mr-2" /> Create Campaign
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns?.filter(c => c.id !== '_init').map(campaign => (
                <Card key={campaign.id} className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden hover:shadow-md transition-all">
                  <CardContent className="p-6">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <div className="size-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
                        <Mail size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <p className="font-black text-sm uppercase tracking-tight">{campaign.name}</p>
                          <StatusBadge status={campaign.status} />
                          <Badge variant="secondary" className="text-[8px] font-black uppercase h-5">
                            {AUDIENCE_OPTIONS.find(a => a.value === campaign.audience)?.label || campaign.audience}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground font-medium truncate">{campaign.subject}</p>
                        {campaign.fromSender && (
                          <p className="text-[9px] font-mono text-muted-foreground opacity-50 mt-0.5">{campaign.fromSender}@eatalyft.cm</p>
                        )}
                        {campaign.sentAt && (
                          <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50 mt-1">
                            Sent {format(campaign.sentAt?.toDate?.() || new Date(), 'MMM d, yyyy · HH:mm')}
                          </p>
                        )}
                        {campaign.status === 'SENT' && (
                          <div className="flex items-center gap-4 mt-3">
                            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                              <Send size={10} className="text-green-500" /> {campaign.sentCount || 0} Sent
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                              <Eye size={10} className="text-blue-500" /> {campaign.openCount || 0} Opens
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                              <MousePointer size={10} className="text-primary" /> {campaign.clickCount || 0} Clicks
                            </div>
                          </div>
                        )}
                      </div>
                      {campaign.status === 'DRAFT' && (
                        <Button
                          onClick={() => handleSend(campaign)}
                          disabled={isSending === campaign.id}
                          className="h-10 px-5 font-black uppercase tracking-widest text-[10px] rounded-xl shadow-lg shadow-primary/20 flex-shrink-0"
                        >
                          {isSending === campaign.id
                            ? <><Loader2 size={12} className="mr-2 animate-spin" /> Sending...</>
                            : <><Play size={12} className="mr-2" /> Launch</>}
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── TEMPLATES ────────────────────────────────────────────────────── */}
        <TabsContent value="templates" className="m-0">
          {templates.length === 0 ? (
            <div className="rounded-[2.5rem] border border-dashed border-border bg-secondary/20 p-20 text-center">
              <LayoutTemplate size={48} className="mx-auto mb-6 opacity-20" />
              <h3 className="text-xl font-black uppercase tracking-tight">No templates yet</h3>
              <p className="text-muted-foreground text-sm mt-2 font-medium">Build email templates in the Template Builder to use them in campaigns.</p>
              <a href="/admin/management/email-templates" className="inline-flex items-center gap-2 mt-6 font-black uppercase tracking-widest text-xs h-12 px-8 rounded-xl bg-primary text-white shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all">
                <LayoutTemplate size={14} /> Open Template Builder
              </a>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {templates.map(template => (
                <Card
                  key={template.id}
                  className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden hover:shadow-md hover:border-primary/20 border border-border/50 transition-all group cursor-pointer"
                  onClick={() => { handleLoadTemplate(template); setIsCreateOpen(true); }}
                >
                  <CardContent className="p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest">{template.category || 'General'}</Badge>
                      <ArrowRight size={14} className="text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                    </div>
                    <div>
                      <p className="font-black text-sm uppercase tracking-tight mb-1">{template.name || template.id}</p>
                      <p className="text-xs text-muted-foreground font-medium truncate">{template.subject}</p>
                    </div>
                    {template.htmlContent && (
                      <div className="text-[9px] font-bold font-mono text-muted-foreground/40 bg-secondary/40 rounded-xl p-3 line-clamp-2 leading-relaxed">
                        {template.htmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)}…
                      </div>
                    )}
                    {template.fromSender && (
                      <p className="text-[9px] font-mono text-muted-foreground opacity-50">{template.fromSender}@eatalyft.cm</p>
                    )}
                    <Button variant="ghost" size="sm" className="w-full h-9 font-black uppercase tracking-widest text-[9px] rounded-xl border border-border/50 hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
                      Use in Campaign
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── SEQUENCES ────────────────────────────────────────────────────── */}
        <TabsContent value="sequences" className="m-0 space-y-4">
          {displaySequences.map(seq => (
            <Card key={seq.id || seq.name} className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
              <CardHeader className="p-8 pb-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={cn('size-12 rounded-2xl flex items-center justify-center', seq.bgColor, seq.color)}>
                      <Zap size={20} />
                    </div>
                    <div>
                      <CardTitle className="text-base font-black uppercase tracking-tight">{seq.name}</CardTitle>
                      <CardDescription className="text-[10px] font-black uppercase tracking-widest mt-0.5">
                        Trigger: {seq.trigger}
                      </CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {!seq.isDefault && (seq as EmailSequence).status && (
                      <Badge variant="outline" className={cn(
                        'text-[9px] font-black uppercase tracking-widest border-border h-6',
                        (seq as EmailSequence).status === 'active'  && 'bg-green-500/10 text-green-600 border-green-500/20',
                        (seq as EmailSequence).status === 'paused'  && 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
                        (seq as EmailSequence).status === 'draft'   && 'bg-secondary text-muted-foreground',
                      )}>
                        {(seq as EmailSequence).status}
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest border-border">
                      {seq.steps.length} Emails
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-8 pb-8">
                <div className="flex items-center gap-0 overflow-x-auto pb-2">
                  {seq.steps.map((step, i) => (
                    <React.Fragment key={step.day}>
                      <div className="flex flex-col items-center gap-2 flex-shrink-0">
                        <div className={cn('size-10 rounded-2xl flex items-center justify-center text-white font-black text-[10px]',
                          i === 0 ? 'bg-primary' : 'bg-secondary text-muted-foreground')}>
                          D{step.day}
                        </div>
                        <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground text-center max-w-[70px] leading-tight">{step.label}</p>
                        {step.templateId && (
                          <p className="text-[7px] text-primary/60 font-mono">linked</p>
                        )}
                      </div>
                      {i < seq.steps.length - 1 && (
                        <div className="flex-1 h-0.5 bg-border/50 mx-2 mb-8 min-w-[20px]" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  {/* Automate / pause toggle */}
                  {!seq.isDefault && (seq as EmailSequence).status ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 px-4 font-black uppercase tracking-widest text-[9px] rounded-xl border-border hover:border-primary/30"
                      disabled={savingSeq === (seq as EmailSequence).id}
                      onClick={() => handlePauseSequence(seq as EmailSequence)}
                    >
                      {savingSeq === (seq as EmailSequence).id
                        ? <Loader2 size={12} className="mr-2 animate-spin" />
                        : (seq as EmailSequence).status === 'active'
                          ? <><RefreshCw size={12} className="mr-2" /> Pause Sequence</>
                          : <><Sparkles size={12} className="mr-2" /> Resume Sequence</>
                      }
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 px-4 font-black uppercase tracking-widest text-[9px] rounded-xl border-border hover:border-primary/30"
                      disabled={savingSeq === (seq.id || seq.name)}
                      onClick={() => handleSaveSequence(seq)}
                    >
                      {savingSeq === (seq.id || seq.name)
                        ? <Loader2 size={12} className="mr-2 animate-spin" />
                        : <><Sparkles size={12} className="mr-2" /> Activate Sequence</>
                      }
                    </Button>
                  )}

                  {/* Launch first email now */}
                  <Button
                    size="sm"
                    className="h-9 px-4 font-black uppercase tracking-widest text-[9px] rounded-xl shadow-lg shadow-primary/20"
                    disabled={savingSeq === (seq.id || seq.name)}
                    onClick={() => handleLaunchSequence(seq)}
                  >
                    {savingSeq === (seq.id || seq.name)
                      ? <Loader2 size={12} className="mr-2 animate-spin" />
                      : <><Send size={12} className="mr-2" /> Send Day 0 Now</>
                    }
                  </Button>
                </div>

                {templates.length === 0 && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 p-3">
                    <AlertCircle size={14} className="text-amber-600 shrink-0" />
                    <p className="text-[10px] font-bold text-amber-700">No templates found — create email templates in the Template Builder to power each sequence step.</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>

      {/* ── Create Campaign Dialog ────────────────────────────────────────── */}
      <Dialog open={isCreateOpen} onOpenChange={open => {
        setIsCreateOpen(open);
        if (!open) {
          setForm({ name: '', subject: '', htmlContent: '', audience: 'all', fromSender: 'promotions', templateId: '' });
          setPreviewMode(false);
          setDialogTab('template');
        }
      }}>
        <DialogContent className="max-w-4xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background max-h-[90vh] overflow-y-auto">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
              <Mail className="text-primary size-6" /> Create Campaign
            </DialogTitle>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Design and dispatch your email campaign to real Firestore users</p>
          </DialogHeader>

          <form onSubmit={handleCreate} className="p-8 space-y-7">
            {/* Name + Audience + Sender row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1 space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Campaign Name</Label>
                <Input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Summer Promo — Week 1"
                  required
                  className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Audience</Label>
                <Select value={form.audience} onValueChange={v => setForm(f => ({ ...f, audience: v }))}>
                  <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-none shadow-xl">
                    {AUDIENCE_OPTIONS.map(opt => (
                      <SelectItem key={opt.value} value={opt.value} className="rounded-xl font-bold">
                        <div className="flex items-center gap-2">
                          <opt.icon size={12} className="text-primary" />
                          <span className="font-black text-xs uppercase">{opt.label}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Send From</Label>
                <Select value={form.fromSender} onValueChange={v => setForm(f => ({ ...f, fromSender: v }))}>
                  <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-none shadow-xl">
                    {Object.entries(DEFAULT_SENDERS).map(([key, val]) => (
                      <SelectItem key={key} value={key} className="rounded-xl font-bold">
                        <span className="font-mono text-xs">{key}@eatalyft.cm</span>
                        <span className="text-muted-foreground text-xs ml-2">— {val.displayName}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Subject */}
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Email Subject</Label>
              <Input
                value={form.subject}
                onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                placeholder="Welcome to EataLyft — Your City Awaits"
                required
                className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
              />
            </div>

            {/* Template picker vs raw HTML */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Email Content</Label>
                <div className="flex items-center gap-1 bg-secondary/50 rounded-xl p-1">
                  {(['template', 'custom'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDialogTab(t)}
                      className={cn(
                        'text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg transition-all',
                        dialogTab === t ? 'bg-card shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {t === 'template' ? 'Pick Template' : 'Write HTML'}
                    </button>
                  ))}
                </div>
              </div>

              {dialogTab === 'template' ? (
                <div className="space-y-3">
                  {templates.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-border p-8 text-center space-y-3">
                      <LayoutTemplate size={28} className="mx-auto opacity-20" />
                      <p className="text-[10px] font-bold uppercase opacity-50">No templates yet — write HTML directly or create templates in Template Builder.</p>
                      <button type="button" onClick={() => setDialogTab('custom')} className="text-[10px] font-black text-primary hover:underline">
                        Switch to HTML editor →
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-56 overflow-y-auto pr-1">
                      {templates.map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleLoadTemplate(t)}
                          className={cn(
                            'flex items-center gap-3 p-4 rounded-2xl border-2 transition-all text-left',
                            form.templateId === t.id
                              ? 'border-primary/50 bg-primary/5 shadow-sm'
                              : 'border-border/50 hover:border-primary/20 bg-card'
                          )}
                        >
                          <div className={cn('size-9 rounded-xl flex items-center justify-center shrink-0',
                            form.templateId === t.id ? 'bg-primary text-white' : 'bg-secondary text-primary')}>
                            <Mail size={14} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-black text-xs truncate">{t.name || t.id}</p>
                            <p className="text-[9px] text-muted-foreground truncate opacity-60">{t.subject}</p>
                          </div>
                          {form.templateId === t.id && <CheckCircle2 size={14} className="text-primary shrink-0" />}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Preview toggle */}
                  {selectedTpl && (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => setPreviewMode(p => !p)}
                        className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-primary hover:underline"
                      >
                        <Eye size={10} /> {previewMode ? 'Hide Preview' : 'Show Preview'}
                      </button>
                      {previewMode && (
                        <iframe
                          srcDoc={applyPreview(selectedTpl.htmlContent || '')}
                          className="w-full rounded-2xl border border-border/50 bg-white"
                          style={{ height: 400 }}
                          sandbox="allow-same-origin"
                          title="Template Preview"
                        />
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Textarea
                    value={form.htmlContent}
                    onChange={e => setForm(f => ({ ...f, htmlContent: e.target.value }))}
                    rows={10}
                    required={dialogTab === 'custom'}
                    className="bg-secondary/50 border-none rounded-2xl font-mono text-[11px] resize-none shadow-inner p-4 leading-relaxed"
                    placeholder="<h2>Hi {{name}},</h2><p>Your message here…</p>"
                  />
                  <p className="text-[9px] opacity-50 ml-1">Use {'{{name}}'}, {'{{firstName}}'}, {'{{email}}'} for personalisation — replaced per recipient automatically.</p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 p-5 rounded-2xl bg-primary/5 border border-primary/10">
              <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
                <BarChart3 size={14} />
              </div>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                Emails sent to real Firestore users — {'{{name}}'} and other variables are auto-populated per recipient. Open and click tracking recorded in Email Registry.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="submit"
                disabled={!form.name || !form.subject || (dialogTab === 'template' ? !form.templateId && !form.htmlContent : !form.htmlContent)}
                className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 rounded-2xl"
              >
                <Plus size={16} className="mr-2" /> Save Campaign Draft
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
