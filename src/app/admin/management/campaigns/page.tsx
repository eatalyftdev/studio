'use client';

/**
 * @fileOverview Email Campaign Manager — Growth Engine Terminal.
 * Create, schedule, and dispatch email campaigns to segmented audiences.
 * Integrated with Mailgun via the platform's communication node.
 */

import React, { useState } from 'react';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, orderBy, doc, serverTimestamp } from 'firebase/firestore';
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
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import {
  Mail, Plus, Send, Users, Zap, CheckCircle2, Clock, XCircle,
  BarChart3, Eye, MousePointer, Megaphone, FileText, Loader2,
  Play, Sparkles, ArrowRight, Target
} from 'lucide-react';

type Campaign = {
  id: string;
  name: string;
  subject: string;
  htmlContent: string;
  audience: 'all' | 'customer' | 'driver' | 'vendor';
  status: 'DRAFT' | 'SENDING' | 'SENT' | 'SCHEDULED' | 'FAILED';
  recipientCount?: number;
  sentCount?: number;
  openCount?: number;
  clickCount?: number;
  createdAt: any;
  sentAt?: any;
};

type EmailTemplate = {
  id: string;
  name: string;
  subject: string;
  htmlContent: string;
  category: string;
};

const AUDIENCE_OPTIONS = [
  { value: 'all', label: 'All Users', desc: 'Everyone on the platform', icon: Users },
  { value: 'customer', label: 'Customers', desc: 'Riders & food order users', icon: Target },
  { value: 'driver', label: 'Drivers', desc: 'LyftGo pilot network', icon: Zap },
  { value: 'vendor', label: 'Vendors', desc: 'Restaurant & shop partners', icon: Megaphone },
];

const PRESET_TEMPLATES: EmailTemplate[] = [
  {
    id: 'welcome_sequence',
    name: 'Welcome Sequence',
    category: 'Onboarding',
    subject: 'Welcome to EataLyft — Your City Awaits 🚀',
    htmlContent: `<h2>Hi {{user_name}},</h2><p>Welcome to EataLyft — your all-in-one platform for transportation, delivery, and earning opportunities.</p><p>With EataLyft, you can:</p><ul><li>🚗 Book rides instantly</li><li>🍔 Order food and groceries</li><li>📦 Send parcels across Cameroon</li><li>💰 Earn money on your own schedule</li></ul><p><a href="https://eatalyft.cm/dashboard">Get started now →</a></p><p>— The EataLyft Team</p>`,
  },
  {
    id: 'earn_sequence',
    name: 'Earn with EataLyft',
    category: 'Growth',
    subject: 'Earn Daily Income with EataLyft — Apply Now',
    htmlContent: `<h2>Hi {{user_name}},</h2><p>Did you know you can earn daily income with EataLyft?</p><p>Here's how:</p><ul><li>🚗 Drive with LyftGo</li><li>📦 Deliver packages</li><li>📢 Share your promo code</li></ul><p>The more you use EataLyft, the more you earn.</p><p><a href="https://eatalyft.cm/launch#driver">Apply now →</a></p><p>— EataLyft Team</p>`,
  },
  {
    id: 'retention_winback',
    name: 'We Miss You',
    category: 'Retention',
    subject: 'We miss you! Here\'s a special offer just for you',
    htmlContent: `<h2>Hi {{user_name}},</h2><p>We noticed you haven't been around lately — we miss having you!</p><p>Come back and enjoy:</p><ul><li>🎁 A special discount on your next ride</li><li>🍔 Free delivery on your next food order</li><li>⭐ Bonus loyalty points</li></ul><p><a href="https://eatalyft.cm">Claim your offer →</a></p><p>— EataLyft Team</p>`,
  },
  {
    id: 'promo_broadcast',
    name: 'Promo Broadcast',
    category: 'Promotion',
    subject: '🔥 Exclusive Offer — Limited Time Only!',
    htmlContent: `<h2>Hi {{user_name}},</h2><p>We have an exclusive offer just for you!</p><p>Use code <strong>EATALYFT</strong> for 20% off your next service.</p><p><a href="https://eatalyft.cm">Book now →</a></p><p>— EataLyft Team</p>`,
  },
  {
    id: 'new_feature',
    name: 'New Feature Announcement',
    category: 'Announcement',
    subject: '🆕 Exciting New Feature on EataLyft!',
    htmlContent: `<h2>Hi {{user_name}},</h2><p>We've just launched an exciting new feature on EataLyft that we think you'll love.</p><p><a href="https://eatalyft.cm">Discover it now →</a></p><p>— EataLyft Team</p>`,
  },
  {
    id: 'driver_onboard',
    name: 'Driver Welcome',
    category: 'Onboarding',
    subject: 'You\'re Now a LyftGo Pilot — Here\'s What\'s Next',
    htmlContent: `<h2>Welcome to the Fleet, {{user_name}}!</h2><p>Your LyftGo pilot account is now active. Here's how to start earning:</p><ul><li>✅ Complete your profile verification</li><li>📱 Download the driver app</li><li>🚗 Accept your first mission</li></ul><p><a href="https://eatalyft.cm/driver/dashboard">Access Driver Dashboard →</a></p><p>— EataLyft Fleet Command</p>`,
  },
];

function StatusBadge({ status }: { status: Campaign['status'] }) {
  const config: Record<string, { label: string; className: string; Icon: any }> = {
    DRAFT: { label: 'Draft', className: 'bg-secondary text-muted-foreground border-border', Icon: FileText },
    SENDING: { label: 'Sending...', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20', Icon: Loader2 },
    SENT: { label: 'Sent', className: 'bg-green-500/10 text-green-500 border-green-500/20', Icon: CheckCircle2 },
    SCHEDULED: { label: 'Scheduled', className: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20', Icon: Clock },
    FAILED: { label: 'Failed', className: 'bg-destructive/10 text-destructive border-destructive/20', Icon: XCircle },
  };
  const { label, className, Icon } = config[status] || config.DRAFT;
  return (
    <Badge variant="outline" className={cn('h-6 text-[9px] font-black uppercase tracking-widest px-2.5 gap-1.5', className)}>
      <Icon size={9} className={status === 'SENDING' ? 'animate-spin' : ''} /> {label}
    </Badge>
  );
}

export default function CampaignManagerPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSending, setIsSending] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('campaigns');
  const [form, setForm] = useState({
    name: '',
    subject: '',
    htmlContent: '',
    audience: 'all' as Campaign['audience'],
  });

  const campaignsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'email_campaigns'), orderBy('createdAt', 'desc'));
  }, [firestore]);

  const { data: campaigns, isLoading } = useCollection<Campaign>(campaignsQuery);

  const handleLoadTemplate = (template: EmailTemplate) => {
    setForm(f => ({ ...f, name: template.name, subject: template.subject, htmlContent: template.htmlContent }));
    toast({ title: 'Template Loaded', description: template.name });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firestore || !form.name || !form.subject || !form.htmlContent) return;
    const col = collection(firestore, 'email_campaigns');
    await addDocumentNonBlocking(col, {
      ...form,
      status: 'DRAFT',
      createdAt: serverTimestamp(),
      recipientCount: 0,
      sentCount: 0,
      openCount: 0,
      clickCount: 0,
    });
    toast({ title: 'Campaign Created', description: 'Saved as draft. Review and launch when ready.' });
    setIsCreateOpen(false);
    setForm({ name: '', subject: '', htmlContent: '', audience: 'all' });
  };

  const handleSend = async (campaign: Campaign) => {
    if (!firestore) return;
    setIsSending(campaign.id);
    try {
      const res = await fetch('/api/email/campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

  const stats = {
    total: campaigns?.filter(c => c.id !== '_init').length || 0,
    sent: campaigns?.filter(c => c.status === 'SENT').length || 0,
    totalDelivered: campaigns?.reduce((a, c) => a + (c.sentCount || 0), 0) || 0,
  };

  if (isLoading) return <LoadingSpinner />;

  return (
    <div className="space-y-8 animate-in fade-in duration-700">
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Campaigns', value: stats.total, icon: Mail, color: 'text-blue-500' },
          { label: 'Sent Campaigns', value: stats.sent, icon: CheckCircle2, color: 'text-green-500' },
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

        <TabsContent value="campaigns" className="m-0 space-y-4">
          {campaigns?.filter(c => c.id !== '_init').length === 0 ? (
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
                          {isSending === campaign.id ? (
                            <><Loader2 size={12} className="mr-2 animate-spin" /> Sending...</>
                          ) : (
                            <><Play size={12} className="mr-2" /> Launch</>
                          )}
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="templates" className="m-0">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {PRESET_TEMPLATES.map(template => (
              <Card key={template.id} className="border-none shadow-sm bg-card rounded-[2rem] overflow-hidden hover:shadow-md hover:border-primary/20 border border-border/50 transition-all group cursor-pointer" onClick={() => { handleLoadTemplate(template); setIsCreateOpen(true); }}>
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest">{template.category}</Badge>
                    <ArrowRight size={14} className="text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                  </div>
                  <div>
                    <p className="font-black text-sm uppercase tracking-tight mb-1">{template.name}</p>
                    <p className="text-xs text-muted-foreground font-medium truncate">{template.subject}</p>
                  </div>
                  <div className="text-[9px] font-bold font-mono text-muted-foreground/40 bg-secondary/40 rounded-xl p-3 line-clamp-2 leading-relaxed">
                    {template.htmlContent.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)}...
                  </div>
                  <Button variant="ghost" size="sm" className="w-full h-9 font-black uppercase tracking-widest text-[9px] rounded-xl border border-border/50 hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
                    Use Template
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="sequences" className="m-0">
          <div className="space-y-4">
            {[
              {
                name: 'User Welcome Sequence',
                trigger: 'New signup',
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
                color: 'text-orange-500',
                bgColor: 'bg-orange-500/10',
                steps: [
                  { day: 3, label: 'We Miss You' },
                  { day: 5, label: 'Discount Offer' },
                  { day: 7, label: 'Come Back Bonus' },
                ],
              },
            ].map(seq => (
              <Card key={seq.name} className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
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
                    <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest border-border">
                      {seq.steps.length} Emails
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="px-8 pb-8">
                  <div className="flex items-center gap-0">
                    {seq.steps.map((step, i) => (
                      <React.Fragment key={step.day}>
                        <div className="flex flex-col items-center gap-2 flex-shrink-0">
                          <div className={cn('size-10 rounded-2xl flex items-center justify-center text-white font-black text-[10px]', i === 0 ? 'bg-primary' : 'bg-secondary text-muted-foreground')}>
                            D{step.day}
                          </div>
                          <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground text-center max-w-[70px] leading-tight">{step.label}</p>
                        </div>
                        {i < seq.steps.length - 1 && (
                          <div className="flex-1 h-0.5 bg-border/50 mx-2 mb-8" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                  <div className="mt-6 flex gap-3">
                    <Button variant="outline" size="sm" className="h-9 px-4 font-black uppercase tracking-widest text-[9px] rounded-xl border-border hover:border-primary/30">
                      <Sparkles size={12} className="mr-2" /> Automate Sequence
                    </Button>
                    <Button
                      size="sm"
                      className="h-9 px-4 font-black uppercase tracking-widest text-[9px] rounded-xl"
                      onClick={() => {
                        setForm(f => ({
                          ...f,
                          name: seq.name,
                          subject: `[${seq.name}] Email Campaign`,
                          htmlContent: seq.steps.map(s => `<p><strong>Day ${s.day}:</strong> ${s.label}</p>`).join(''),
                        }));
                        setIsCreateOpen(true);
                      }}
                    >
                      <Send size={12} className="mr-2" /> Launch Now
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={isCreateOpen} onOpenChange={open => { setIsCreateOpen(open); if (!open) setForm({ name: '', subject: '', htmlContent: '', audience: 'all' }); }}>
        <DialogContent className="max-w-3xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background max-h-[90vh] overflow-y-auto">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
              <Mail className="text-primary size-6" /> Create Campaign
            </DialogTitle>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Design and dispatch your email campaign</p>
          </DialogHeader>
          <form onSubmit={handleCreate} className="p-8 space-y-7">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Campaign Name</Label>
                <Input
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Welcome Sequence — Week 1"
                  required
                  className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Target Audience</Label>
                <Select value={form.audience} onValueChange={v => setForm(f => ({ ...f, audience: v as any }))}>
                  <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-none shadow-xl">
                    {AUDIENCE_OPTIONS.map(opt => (
                      <SelectItem key={opt.value} value={opt.value} className="rounded-xl font-bold">
                        <div className="flex items-center gap-3">
                          <opt.icon size={14} className="text-primary" />
                          <div>
                            <p className="font-black text-xs uppercase tracking-wide">{opt.label}</p>
                            <p className="text-[9px] text-muted-foreground">{opt.desc}</p>
                          </div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Email Subject Line</Label>
              <Input
                value={form.subject}
                onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                placeholder="e.g. Welcome to EataLyft — Your City Awaits 🚀"
                required
                className="h-12 bg-secondary/50 border-none rounded-xl font-bold"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between ml-1">
                <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Email Content (HTML)</Label>
                <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-50">
                  Use {'{{user_name}}'} for personalization
                </span>
              </div>
              <Textarea
                value={form.htmlContent}
                onChange={e => setForm(f => ({ ...f, htmlContent: e.target.value }))}
                rows={10}
                required
                className="bg-secondary/50 border-none rounded-2xl font-mono text-[11px] resize-none shadow-inner p-4 leading-relaxed"
                placeholder="<h2>Hi {{user_name}},</h2><p>Your message here...</p>"
              />
            </div>
            <div className="flex items-center gap-3 p-5 rounded-2xl bg-primary/5 border border-primary/10">
              <div className="size-8 rounded-xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
                <BarChart3 size={14} />
              </div>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                Campaign will be saved as a draft. Open rate & click tracking are recorded automatically in Email Registry.
              </p>
            </div>
            <DialogFooter>
              <Button type="submit" className="w-full h-14 font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 rounded-2xl">
                <Plus size={16} className="mr-2" /> Save Campaign Draft
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
