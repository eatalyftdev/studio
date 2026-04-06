'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useFirestore, useDoc, useMemoFirebase, useCollection, useUser } from '@/firebase';
import { doc, serverTimestamp, collection, query, setDoc } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Mail, FileText, Send, ChevronRight, Sparkles, Zap, ShieldCheck,
  Key, Globe, AtSign, FlaskConical, CheckCircle2, XCircle, Eye,
  EyeOff, Loader2, RefreshCw, LayoutTemplate, Plus, Trash2,
  BookOpen, ExternalLink, Info, PlusCircle, Settings2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { apiClient } from '@/lib/api-client';
import { DEFAULT_SENDERS, type EmailSender, type SenderRecord, type SendersMap, type CustomSenderEntry } from '@/lib/mail/types';
import { nanoid } from 'nanoid';

// ─── Schemas ──────────────────────────────────────────────────────────────────

const mailgunSchema = z.object({
  apiKey: z.string().min(1, 'API Key required'),
  domain: z.string().min(1, 'Domain required'),
  fromEmail: z.string().email('Invalid sender format'),
  region: z.enum(['us', 'eu']).default('us'),
});

const templateSchema = z.object({
  subject: z.string().min(1, 'Subject is required'),
  htmlContent: z.string().min(10, 'Content is required'),
});

type MailgunFormValue = z.infer<typeof mailgunSchema>;
type TemplateFormValue = z.infer<typeof templateSchema>;

type EmailTemplate = {
  id: string;
  subject: string;
  htmlContent: string;
};

// ─── Sender icons + colours ───────────────────────────────────────────────────

const SENDER_META: Record<EmailSender, { emoji: string; color: string; bgColor: string }> = {
  noreply:    { emoji: '📨', color: 'text-slate-600',   bgColor: 'bg-slate-500/10' },
  verify:     { emoji: '🔐', color: 'text-violet-600',  bgColor: 'bg-violet-500/10' },
  promotions: { emoji: '🎯', color: 'text-orange-600',  bgColor: 'bg-orange-500/10' },
  support:    { emoji: '🎧', color: 'text-green-600',   bgColor: 'bg-green-500/10' },
  eatapay:    { emoji: '💳', color: 'text-yellow-700',  bgColor: 'bg-yellow-500/10' },
};

// ─── Edit template form ───────────────────────────────────────────────────────

function EditTemplateForm({ template, onFormSubmit }: { template: EmailTemplate; onFormSubmit: () => void }) {
  const { toast } = useToast();
  const firestore = useFirestore();

  const form = useForm<TemplateFormValue>({
    resolver: zodResolver(templateSchema),
    values: { subject: template?.subject || '', htmlContent: template?.htmlContent || '' },
  });

  const onSubmit = async (data: TemplateFormValue) => {
    if (!firestore) return;
    const templateRef = doc(firestore, 'system/settings/email_templates', template.id);
    setDocumentNonBlocking(templateRef, { ...data, updatedAt: serverTimestamp() }, { merge: true });
    toast({ title: 'Template Updated', description: 'Email template saved.' });
    onFormSubmit();
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
        <FormField control={form.control} name="subject" render={({ field }) => (
          <FormItem>
            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Subject</FormLabel>
            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold px-6" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <FormField control={form.control} name="htmlContent" render={({ field }) => (
          <FormItem>
            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">HTML Content</FormLabel>
            <FormControl><Textarea rows={12} className="bg-secondary/50 border-none rounded-2xl font-mono text-[10px] resize-none p-6 shadow-inner" {...field} /></FormControl>
            <FormMessage />
          </FormItem>
        )} />
        <Button type="submit" className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20">
          Save Template
        </Button>
      </form>
    </Form>
  );
}

// ─── Sender card ──────────────────────────────────────────────────────────────

function SenderCard({
  senderKey,
  record,
  domain,
  onUpdate,
  onTest,
  testing,
}: {
  senderKey: EmailSender;
  record: SenderRecord;
  domain: string;
  onUpdate: (key: EmailSender, updates: Partial<SenderRecord>) => void;
  onTest: (key: EmailSender) => void;
  testing: boolean;
}) {
  const meta = SENDER_META[senderKey];
  const address = domain ? `${senderKey}@${domain}` : `${senderKey}@yourdomain.com`;

  return (
    <div className={cn(
      'rounded-2xl border border-border/50 bg-card p-5 space-y-4 transition-all',
      !record.active && 'opacity-50'
    )}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={cn('size-10 rounded-xl flex items-center justify-center text-xl', meta.bgColor)}>
            {meta.emoji}
          </div>
          <div>
            <p className="font-black text-sm uppercase tracking-tight">{senderKey}</p>
            <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest opacity-60 font-mono">{address}</p>
          </div>
        </div>
        <Switch
          checked={record.active}
          onCheckedChange={val => onUpdate(senderKey, { active: val })}
          className="data-[state=checked]:bg-primary"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Display Name</label>
        <Input
          value={record.displayName}
          onChange={e => onUpdate(senderKey, { displayName: e.target.value })}
          className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-bold"
          placeholder={`e.g. ${DEFAULT_SENDERS[senderKey].displayName}`}
        />
      </div>

      <div className="flex items-center gap-2">
        <div className="flex-1 text-[9px] text-muted-foreground font-medium opacity-50 truncate">
          {record.description}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onTest(senderKey)}
          disabled={testing || !record.active}
          className="h-8 px-3 rounded-xl font-black text-[8px] uppercase tracking-widest gap-1 border-primary/20 text-primary hover:bg-primary hover:text-white transition-all"
        >
          {testing ? <Loader2 size={10} className="animate-spin" /> : <FlaskConical size={10} />}
          Test
        </Button>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function EmailSettingsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const { user } = useUser();

  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplate | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [savingSenders, setSavingSenders] = useState(false);
  const [testingKey, setTestingKey] = useState<EmailSender | null>(null);
  const [testEmailInput, setTestEmailInput] = useState('');
  const [testDialogSender, setTestDialogSender] = useState<EmailSender | null>(null);

  // Custom senders state
  const [customSenders, setCustomSenders] = useState<CustomSenderEntry[]>([]);
  const [savingCustom, setSavingCustom] = useState(false);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [newCustom, setNewCustom] = useState({ displayName: '', email: '', description: '' });

  // ── Firestore refs ────────────────────────────────────────────────────────
  const configRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system/settings/email', 'config') : null),
    [firestore]
  );
  const sendersRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system/settings/email', 'senders') : null),
    [firestore]
  );
  const customSendersRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system/settings/email', 'custom_senders') : null),
    [firestore]
  );
  const templatesQuery = useMemoFirebase(
    () => (firestore ? query(collection(firestore, 'system/settings/email_templates')) : null),
    [firestore]
  );

  const { data: emailSettings, isLoading: isConfigLoading } = useDoc<any>(configRef);
  const { data: storedSenders, isLoading: isSendersLoading } = useDoc<any>(sendersRef);
  const { data: storedCustomSenders } = useDoc<any>(customSendersRef);
  const { data: emailTemplates, isLoading: areTemplatesLoading } = useCollection<EmailTemplate>(templatesQuery);

  // ── Sender state (merge stored + defaults) ─────────────────────────────────
  const [senders, setSenders] = useState<SendersMap>({ ...DEFAULT_SENDERS });

  React.useEffect(() => {
    if (storedSenders) {
      setSenders(prev => {
        const merged = { ...prev };
        (Object.keys(DEFAULT_SENDERS) as EmailSender[]).forEach(key => {
          if (storedSenders[key]) {
            merged[key] = { ...DEFAULT_SENDERS[key], ...storedSenders[key] };
          }
        });
        return merged;
      });
    }
  }, [storedSenders]);

  React.useEffect(() => {
    if (storedCustomSenders?.entries) {
      setCustomSenders(storedCustomSenders.entries);
    }
  }, [storedCustomSenders]);

  // ── Mailgun form ──────────────────────────────────────────────────────────
  const mgForm = useForm<MailgunFormValue>({
    resolver: zodResolver(mailgunSchema),
    values: {
      apiKey:    emailSettings?.mailgun?.apiKey    || '',
      domain:    emailSettings?.mailgun?.domain    || '',
      fromEmail: emailSettings?.mailgun?.fromEmail || '',
      region:    emailSettings?.mailgun?.region    || 'us',
    },
  });

  const watchedDomain = mgForm.watch('domain');

  const handleSaveMailgun = async (data: MailgunFormValue) => {
    if (!configRef || !firestore) return;
    const baseUrl = data.region === 'eu' ? 'https://api.eu.mailgun.net' : 'https://api.mailgun.net';
    setDocumentNonBlocking(
      configRef,
      { mailgun: { ...data, baseUrl }, updatedAt: serverTimestamp(), provider: 'mailgun' },
      { merge: true }
    );

    // Auto-initialize senders document if it doesn't exist yet
    if (!storedSenders && sendersRef) {
      await setDoc(sendersRef, DEFAULT_SENDERS, { merge: true }).catch(() => {});
      setSenders({ ...DEFAULT_SENDERS });
    }

    toast({ title: 'Mailgun Config Saved', description: `API credentials updated. Region: ${data.region.toUpperCase()}` });
  };

  // ── Sender update ─────────────────────────────────────────────────────────
  const handleSenderUpdate = (key: EmailSender, updates: Partial<SenderRecord>) => {
    setSenders(prev => ({ ...prev, [key]: { ...prev[key], ...updates } }));
  };

  const handleSaveSenders = async () => {
    if (!sendersRef) return;
    setSavingSenders(true);
    try {
      await setDoc(sendersRef, senders, { merge: false });
      toast({ title: 'Sender Addresses Saved', description: 'All display names and states updated.' });
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    } finally {
      setSavingSenders(false);
    }
  };

  // ── Sender test ───────────────────────────────────────────────────────────
  const openTestDialog = (key: EmailSender) => {
    setTestDialogSender(key);
    setTestEmailInput('');
  };

  const handleRunSenderTest = async () => {
    if (!testDialogSender || !testEmailInput || !user) return;
    setTestingKey(testDialogSender);
    try {
      const token = await (user as any).getIdToken();
      const res = await apiClient('/api/email/verify-sender', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ testEmail: testEmailInput, senderKey: testDialogSender }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Test failed');
      toast({
        title: 'Test Email Sent!',
        description: `Sent from ${testDialogSender}@ to ${testEmailInput}`,
      });
      setTestDialogSender(null);
    } catch (err: any) {
      toast({ title: 'Test Failed', description: err.message, variant: 'destructive' });
    } finally {
      setTestingKey(null);
    }
  };

  const handleResetSenders = () => {
    setSenders({ ...DEFAULT_SENDERS });
    toast({ title: 'Reset to Defaults', description: 'Sender display names restored. Click Save to persist.' });
  };

  // ── Custom senders ─────────────────────────────────────────────────────────
  const saveCustomSenders = async (entries: CustomSenderEntry[]) => {
    if (!customSendersRef) return;
    setSavingCustom(true);
    try {
      await setDoc(customSendersRef, { entries, updatedAt: serverTimestamp() });
      toast({ title: 'Custom Senders Saved', description: `${entries.length} address${entries.length !== 1 ? 'es' : ''} saved.` });
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    } finally {
      setSavingCustom(false);
    }
  };

  const handleAddCustomSender = async () => {
    const { displayName, email, description } = newCustom;
    if (!displayName.trim() || !email.trim()) {
      toast({ title: 'Fill in Name and Email', variant: 'destructive' }); return;
    }
    if (!email.includes('@')) {
      toast({ title: 'Invalid Email Address', variant: 'destructive' }); return;
    }
    if (customSenders.find(s => s.email === email.trim())) {
      toast({ title: 'Address already registered', description: email, variant: 'destructive' }); return;
    }
    const entry: CustomSenderEntry = {
      id: nanoid(10),
      displayName: displayName.trim(),
      email: email.trim().toLowerCase(),
      description: description.trim() || 'Custom sender',
      active: true,
      createdAt: new Date().toISOString(),
    };
    const updated = [...customSenders, entry];
    setCustomSenders(updated);
    await saveCustomSenders(updated);
    setNewCustom({ displayName: '', email: '', description: '' });
    setShowAddCustom(false);
  };

  const handleToggleCustom = async (id: string, active: boolean) => {
    const updated = customSenders.map(s => s.id === id ? { ...s, active } : s);
    setCustomSenders(updated);
    await saveCustomSenders(updated);
  };

  const handleDeleteCustom = async (id: string) => {
    const updated = customSenders.filter(s => s.id !== id);
    setCustomSenders(updated);
    await saveCustomSenders(updated);
  };

  if (isConfigLoading || areTemplatesLoading || isSendersLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-8 p-4 pt-6 md:p-8 animate-in fade-in duration-1000">

      {/* Header */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
            <Mail size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Comms Hub</h2>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Mailgun Configuration & Sender Management</p>
          </div>
        </div>
        <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
          <Zap size={14} className="mr-2 animate-pulse" /> Mailgun API
        </Badge>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-8 space-y-10">

          {/* ── API Authorization ─────────────────────────────────────────── */}
          <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
              <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                <Key className="text-primary size-5" /> API Authorization
              </CardTitle>
            </CardHeader>
            <CardContent className="p-8">
              <Form {...mgForm}>
                <form onSubmit={mgForm.handleSubmit(handleSaveMailgun)} className="space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <FormField control={mgForm.control} name="domain" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Sending Domain</FormLabel>
                        <FormControl>
                          <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" {...field} placeholder="mg.yourdomain.com" />
                        </FormControl>
                        <FormDescription className="text-[9px] font-bold uppercase mt-2 opacity-60">Must have SPF, DKIM, and MX records verified in Mailgun.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={mgForm.control} name="fromEmail" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Default From Email</FormLabel>
                        <FormControl>
                          <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" {...field} placeholder="noreply@mg.yourdomain.com" />
                        </FormControl>
                        <FormDescription className="text-[9px] font-bold uppercase mt-2 opacity-60">Fallback when no sender is specified.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </div>

                  <FormField control={mgForm.control} name="region" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">
                        <Globe size={12} className="inline mr-1" /> Mailgun Region
                      </FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner">
                            <SelectValue placeholder="Select region" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="us">US — api.mailgun.net</SelectItem>
                          <SelectItem value="eu">EU — api.eu.mailgun.net</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription className="text-[9px] font-bold uppercase mt-2 opacity-60">
                        Wrong region = 401 Unauthorized. Must match where your domain was created.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <FormField control={mgForm.control} name="apiKey" render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Private API Key</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Input
                            type={showApiKey ? 'text' : 'password'}
                            className="h-14 rounded-2xl bg-secondary/50 border-none font-mono text-xs px-6 pr-14 shadow-inner"
                            {...field}
                            placeholder="key-xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                          />
                          <button
                            type="button"
                            onClick={() => setShowApiKey(p => !p)}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                          >
                            {showApiKey ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </FormControl>
                      <FormDescription className="text-[9px] font-bold uppercase mt-2">
                        Mailgun Dashboard → API Security → Private API Key. Stored encrypted in Firestore.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />

                  <Button type="submit" className="w-full h-16 rounded-2xl font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    Save Mailgun Config
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* ── Sender Addresses ──────────────────────────────────────────── */}
          <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  <AtSign className="text-primary size-5" /> Sender Addresses
                </CardTitle>
                <button
                  onClick={handleResetSenders}
                  className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
                >
                  <RefreshCw size={10} /> Reset to Defaults
                </button>
              </div>
              <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest mt-1.5 opacity-60">
                All senders use the same Mailgun API key — only the <code className="text-primary">from:</code> address changes per email type.
                Toggle active/inactive and customise display names. Click Save to persist.
              </p>
            </CardHeader>
            <CardContent className="p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {(Object.keys(DEFAULT_SENDERS) as EmailSender[]).map(key => (
                  <SenderCard
                    key={key}
                    senderKey={key}
                    record={senders[key]}
                    domain={watchedDomain || emailSettings?.mailgun?.domain || ''}
                    onUpdate={handleSenderUpdate}
                    onTest={openTestDialog}
                    testing={testingKey === key}
                  />
                ))}
              </div>

              <Button
                onClick={handleSaveSenders}
                disabled={savingSenders}
                className="w-full h-14 rounded-2xl font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 gap-2"
              >
                {savingSenders ? <Loader2 size={16} className="animate-spin" /> : <AtSign size={16} />}
                Save Sender Addresses
              </Button>
            </CardContent>
          </Card>

          {/* ── Custom Sending Addresses ──────────────────────────────────── */}
          <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 p-8">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  <PlusCircle className="text-primary size-5" /> Custom Sending Addresses
                </CardTitle>
                <button
                  onClick={() => setShowAddCustom(p => !p)}
                  className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-primary hover:underline"
                >
                  <Plus size={10} /> Add Address
                </button>
              </div>
              <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest mt-1.5 opacity-60">
                Register any full email address (e.g. invoices@yourcompany.com) to use as a sender. The address must be authorised in your Mailgun domain.
              </p>
            </CardHeader>
            <CardContent className="p-8 space-y-5">

              {/* Add form */}
              {showAddCustom && (
                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 space-y-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary">New Sender Address</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase tracking-widest opacity-60">Display Name</label>
                      <Input
                        value={newCustom.displayName}
                        onChange={e => setNewCustom(p => ({ ...p, displayName: e.target.value }))}
                        placeholder="EataLyft Invoices"
                        className="h-11 rounded-xl bg-background border-none font-bold"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black uppercase tracking-widest opacity-60">Email Address</label>
                      <Input
                        value={newCustom.email}
                        onChange={e => setNewCustom(p => ({ ...p, email: e.target.value }))}
                        placeholder="invoices@yourcompany.com"
                        type="email"
                        className="h-11 rounded-xl bg-background border-none font-mono text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="text-[9px] font-black uppercase tracking-widest opacity-60">Description (optional)</label>
                      <Input
                        value={newCustom.description}
                        onChange={e => setNewCustom(p => ({ ...p, description: e.target.value }))}
                        placeholder="Invoice and billing emails"
                        className="h-11 rounded-xl bg-background border-none font-medium"
                      />
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <Button variant="outline" onClick={() => { setShowAddCustom(false); setNewCustom({ displayName: '', email: '', description: '' }); }}
                      className="flex-1 h-12 rounded-xl font-black uppercase text-[10px]">Cancel</Button>
                    <Button onClick={handleAddCustomSender} disabled={savingCustom}
                      className="flex-1 h-12 rounded-xl font-black uppercase text-[10px] gap-2 shadow-lg shadow-primary/20">
                      {savingCustom ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                      Add Sender
                    </Button>
                  </div>
                </div>
              )}

              {/* List of custom senders */}
              {customSenders.length === 0 && !showAddCustom ? (
                <div className="text-center py-10 rounded-2xl border-2 border-dashed border-border space-y-3">
                  <AtSign size={28} className="mx-auto opacity-20" />
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">
                    No custom addresses yet
                  </p>
                  <Button onClick={() => setShowAddCustom(true)} variant="outline" size="sm"
                    className="rounded-xl font-black text-[9px] uppercase tracking-widest gap-1">
                    <Plus size={10} /> Add your first custom sender
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {customSenders.map(sender => (
                    <div key={sender.id} className={cn(
                      'flex items-center gap-4 p-5 rounded-2xl border border-border/50 bg-card transition-all',
                      !sender.active && 'opacity-50'
                    )}>
                      <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                        <AtSign size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-sm uppercase tracking-tight truncate">{sender.displayName}</p>
                        <p className="text-[9px] font-mono text-muted-foreground opacity-60 truncate">{sender.email}</p>
                        {sender.description && (
                          <p className="text-[9px] text-muted-foreground opacity-50 truncate">{sender.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Switch
                          checked={sender.active}
                          onCheckedChange={v => handleToggleCustom(sender.id, v)}
                          className="data-[state=checked]:bg-primary"
                        />
                        <button
                          onClick={() => handleDeleteCustom(sender.id)}
                          className="size-8 rounded-lg bg-destructive/10 flex items-center justify-center text-destructive hover:bg-destructive hover:text-white transition-all"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Mailgun note */}
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-5 flex gap-3">
                <Info size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-700">Important</p>
                  <p className="text-[10px] font-medium text-amber-700/80 leading-relaxed">
                    Each custom address must come from a domain verified in Mailgun. You can add any <code className="bg-amber-500/20 px-1 rounded">user@yourdomain.com</code> address as long as <code className="bg-amber-500/20 px-1 rounded">yourdomain.com</code> is an active sending domain in your Mailgun account with SPF and DKIM verified.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ── Email Templates quick list ─────────────────────────────────── */}
          <section className="space-y-6">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Email Templates</h3>
              <div className="flex items-center gap-3">
                <Badge variant="secondary" className="text-[8px] font-black uppercase">
                  {emailTemplates?.filter(t => t.id !== '_init').length || 0} Registered
                </Badge>
                <Link href="/admin/management/email-templates">
                  <Button variant="outline" size="sm" className="h-8 px-3 rounded-xl font-black text-[8px] uppercase tracking-widest gap-1 border-primary/20 text-primary">
                    <LayoutTemplate size={10} /> Open Builder
                  </Button>
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {emailTemplates?.filter(t => t.id !== '_init').map(template => (
                <div
                  key={template.id}
                  onClick={() => setSelectedTemplate(template)}
                  className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border/50 hover:border-primary/30 transition-all group cursor-pointer shadow-sm active:scale-[0.98]"
                >
                  <div className="flex items-center gap-5">
                    <div className="size-12 rounded-2xl bg-secondary flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-all shadow-inner">
                      <FileText size={22} />
                    </div>
                    <div>
                      <p className="font-black text-sm uppercase tracking-tighter truncate max-w-[150px]">{template.id.replace(/_/g, ' ')}</p>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase opacity-60 truncate max-w-[150px]">{template.subject}</p>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-muted-foreground opacity-20 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                </div>
              ))}
              {(!emailTemplates || emailTemplates.filter(t => t.id !== '_init').length === 0) && (
                <div className="col-span-2 p-10 rounded-[2rem] border-2 border-dashed border-border text-center space-y-2">
                  <Mail size={28} className="mx-auto opacity-20" />
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground opacity-60">No templates yet. Use the Template Builder to create some.</p>
                  <Link href="/admin/management/email-templates">
                    <Button variant="outline" size="sm" className="rounded-xl mt-2 font-black text-[9px] uppercase tracking-widest gap-1">
                      <LayoutTemplate size={10} /> Open Template Builder
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* ── Sidebar ──────────────────────────────────────────────────────── */}
        <div className="lg:col-span-4 space-y-8 lg:sticky lg:top-28">
          <Card className="border-none shadow-sm bg-primary text-white overflow-hidden rounded-[2.5rem] relative">
            <div className="absolute top-0 right-0 p-8 opacity-10 rotate-12 hover:rotate-0 transition-transform duration-700">
              <Send size={180} />
            </div>
            <CardContent className="p-10 space-y-8 relative z-10">
              <div className="size-14 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/10 shadow-xl">
                <Send size={28} className="animate-pulse" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-black uppercase tracking-tighter leading-tight">Domain Checklist</h3>
                <ul className="text-xs font-medium text-white/80 leading-relaxed space-y-1.5 list-disc list-inside">
                  <li>SPF record added to DNS</li>
                  <li>DKIM record added to DNS</li>
                  <li>MX record added to DNS</li>
                  <li>Domain verified in Mailgun dashboard</li>
                  <li>Region (US/EU) matches domain region</li>
                  <li>From email domain matches sending domain</li>
                  <li>All sender addresses use the same API key</li>
                </ul>
              </div>
              <Button variant="secondary" className="w-full h-14 rounded-xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl" asChild>
                <Link href="/admin/management/email-logs">View Email Logs</Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 px-8 py-6">
              <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                <AtSign size={14} className="text-primary" /> Sender Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-3">
              {(Object.keys(senders) as EmailSender[]).map(key => {
                const meta = SENDER_META[key];
                const domain = watchedDomain || emailSettings?.mailgun?.domain || 'yourdomain.com';
                return (
                  <div key={key} className="flex items-center gap-3">
                    <div className={cn('size-8 rounded-lg flex items-center justify-center text-sm shrink-0', meta.bgColor)}>
                      {meta.emoji}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-black uppercase truncate">{senders[key].displayName}</p>
                      <p className="text-[9px] text-muted-foreground font-mono opacity-60 truncate">{key}@{domain}</p>
                    </div>
                    <div className={cn(
                      'size-2 rounded-full shrink-0',
                      senders[key].active ? 'bg-green-500' : 'bg-red-500'
                    )} />
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Mailgun Setup Guide */}
          <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 px-8 py-6">
              <CardTitle className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
                <BookOpen size={14} className="text-primary" /> Mailgun Setup Guide
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-4 text-[10px] font-medium text-muted-foreground leading-relaxed">
              <div className="space-y-3">
                {[
                  { step: '1', title: 'Create Account', desc: 'Sign up at mailgun.com. Choose the US or EU region — you cannot change this later.' },
                  { step: '2', title: 'Add Domain', desc: 'Go to Sending → Domains → Add New Domain. Use a subdomain like mg.yourdomain.com.' },
                  { step: '3', title: 'Add DNS Records', desc: 'Mailgun will show you SPF, DKIM, and MX records. Add them all to your DNS registrar.' },
                  { step: '4', title: 'Verify Domain', desc: 'Click Verify DNS Settings in Mailgun. All records must show a green checkmark.' },
                  { step: '5', title: 'Get API Key', desc: 'Profile → API Security → Private API Keys → Add new key. Starts with "key-".' },
                  { step: '6', title: 'Fill In Above', desc: 'Paste your domain, API key, and region into the API Authorization form above.' },
                  { step: '7', title: 'Add Senders', desc: 'Any address @yourdomain.com works once the domain is verified. Add custom ones in the Custom Sending Addresses section.' },
                ].map(s => (
                  <div key={s.step} className="flex gap-3">
                    <span className="size-5 rounded-full bg-primary/10 text-primary text-[9px] font-black flex items-center justify-center shrink-0 mt-0.5">{s.step}</span>
                    <div>
                      <p className="font-black text-[10px] uppercase text-foreground">{s.title}</p>
                      <p className="opacity-60">{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              <a
                href="https://app.mailgun.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 h-11 rounded-xl bg-primary/10 text-primary font-black uppercase text-[9px] tracking-widest hover:bg-primary hover:text-white transition-all"
              >
                <ExternalLink size={12} /> Open Mailgun Dashboard
              </a>
            </CardContent>
          </Card>

          <div className="p-10 rounded-[3rem] bg-secondary/30 border border-border/50 text-center space-y-6 shadow-inner">
            <div className="size-16 rounded-3xl bg-background mx-auto flex items-center justify-center border border-border shadow-sm text-primary">
              <ShieldCheck size={32} />
            </div>
            <div className="space-y-2">
              <h4 className="text-lg font-black uppercase tracking-tighter">Security Active</h4>
              <p className="text-[10px] text-muted-foreground font-medium px-4 leading-relaxed uppercase tracking-widest opacity-60">
                API keys stored in Firestore are encrypted at rest. Keys are never exposed to client-side code.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── Edit template dialog ────────────────────────────────────────────── */}
      <Dialog open={!!selectedTemplate} onOpenChange={open => !open && setSelectedTemplate(null)}>
        <DialogContent className="max-w-2xl rounded-[3rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
            <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
              <Sparkles className="text-primary size-6 animate-pulse" /> Edit Template
            </DialogTitle>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">{selectedTemplate?.id}</p>
          </DialogHeader>
          <div className="p-8">
            {selectedTemplate && <EditTemplateForm template={selectedTemplate} onFormSubmit={() => setSelectedTemplate(null)} />}
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Sender test dialog ───────────────────────────────────────────────── */}
      <Dialog open={!!testDialogSender} onOpenChange={open => !open && setTestDialogSender(null)}>
        <DialogContent className="max-w-md rounded-3xl border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
              <FlaskConical className="text-primary size-5" /> Test Sender
            </DialogTitle>
            {testDialogSender && (
              <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                {testDialogSender}@ — {senders[testDialogSender]?.displayName}
              </p>
            )}
          </DialogHeader>
          <div className="py-2 space-y-4">
            <p className="text-xs text-muted-foreground font-medium leading-relaxed">
              A diagnostic test email will be sent from the <strong>{testDialogSender}</strong> sender address to confirm it is configured correctly in Mailgun.
            </p>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">Send Test To</label>
              <Input
                placeholder="you@example.com"
                value={testEmailInput}
                onChange={e => setTestEmailInput(e.target.value)}
                className="h-12 rounded-xl bg-secondary/50 border-none font-medium"
              />
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => setTestDialogSender(null)} className="flex-1 h-12 rounded-xl font-black uppercase text-[10px]">Cancel</Button>
            <Button
              onClick={handleRunSenderTest}
              disabled={!testEmailInput || !!testingKey}
              className="flex-1 h-12 rounded-xl font-black uppercase text-[10px] gap-2 shadow-lg shadow-primary/20"
            >
              {testingKey ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Send Test
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
