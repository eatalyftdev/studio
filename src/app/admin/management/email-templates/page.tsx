'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useFirestore, useCollection, useMemoFirebase, useUser } from '@/firebase';
import { collection, query, doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
  Mail, PlusCircle, Trash2, Send, Eye, Code2, Variable,
  ChevronRight, Sparkles, Save, FlaskConical, CheckCircle2, XCircle,
  Copy, LayoutTemplate,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { apiClient } from '@/lib/api-client';
// ─── Constants ────────────────────────────────────────────────────────────────

const SENDER_OPTIONS = [
  { value: 'noreply',     label: 'noreply@domain',     description: 'General transactional' },
  { value: 'verify',      label: 'verify@domain',      description: 'Account verification' },
  { value: 'promotions',  label: 'promotions@domain',  description: 'Marketing & campaigns' },
  { value: 'support',     label: 'support@domain',     description: 'Support replies' },
  { value: 'eatapay',     label: 'eatapay@domain',     description: 'Wallet & payments' },
];

const CATEGORY_OPTIONS = [
  { value: 'transactional', label: 'Transactional' },
  { value: 'verification',  label: 'Verification' },
  { value: 'marketing',     label: 'Marketing' },
  { value: 'support',       label: 'Support' },
  { value: 'payment',       label: 'Payment / EataPay' },
  { value: 'onboarding',    label: 'Onboarding' },
];

const CATEGORY_COLORS: Record<string, string> = {
  transactional: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  verification:  'bg-violet-500/10 text-violet-500 border-violet-500/20',
  marketing:     'bg-orange-500/10 text-orange-500 border-orange-500/20',
  support:       'bg-green-500/10 text-green-500 border-green-500/20',
  payment:       'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
  onboarding:    'bg-primary/10 text-primary border-primary/20',
};

const STARTER_TEMPLATES: Record<string, string> = {
  verification: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{box-sizing:border-box}body{font-family:Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f0f4f8}.wrapper{padding:40px 16px}.container{max-width:600px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0}.header{padding:40px;text-align:center;background:#1c2434}.logo{font-size:22px;font-weight:900;color:#fff;text-transform:uppercase}.sub{color:rgba(255,255,255,.5);font-size:10px;margin:8px 0 0;text-transform:uppercase;letter-spacing:.2em}.content{padding:40px;line-height:1.7}.badge{display:inline-block;padding:5px 14px;background:#fef2f2;color:#f20d0d;border-radius:8px;font-size:10px;font-weight:900;text-transform:uppercase;margin-bottom:20px}h2{font-size:26px;font-weight:900;margin:0 0 16px;color:#1c2434}p{margin:0 0 16px;color:#475569;font-size:15px}.btn{display:inline-block;padding:16px 36px;background:#f20d0d;color:#fff!important;text-decoration:none;border-radius:12px;font-weight:900;font-size:12px;text-transform:uppercase;margin-top:28px}.footer{padding:24px;text-align:center;font-size:10px;color:#64748b;background:#f8fafc;border-top:1px solid #e2e8f0;text-transform:uppercase;letter-spacing:.1em}</style>
</head><body><div class="wrapper"><div class="container">
<div class="header"><div class="logo">⚡ EATALYFT</div><p class="sub">Account Verification</p></div>
<div class="content">
<div class="badge">Verify Your Account</div>
<h2>Hey {{name}}, confirm your email.</h2>
<p>Click the button below to verify your EataLyft account and unlock all features.</p>
<a href="{{link}}" class="btn">Verify My Account →</a>
<p style="margin-top:24px;font-size:13px;color:#94a3b8">Link expires in 24 hours. If you didn't sign up, ignore this email.</p>
</div>
<div class="footer">© {{year}} EataLyft Technologies Ltd</div>
</div></div></body></html>`,

  payment: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{box-sizing:border-box}body{font-family:Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f0f4f8}.wrapper{padding:40px 16px}.container{max-width:600px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0}.header{padding:40px;text-align:center;background:#1c2434}.logo{font-size:22px;font-weight:900;color:#fff;text-transform:uppercase}.content{padding:40px;line-height:1.7}h2{font-size:24px;font-weight:900;margin:0 0 16px;color:#1c2434}p{margin:0 0 16px;color:#475569;font-size:15px}.table{width:100%;border-collapse:collapse;margin:24px 0;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}.table td{padding:14px 20px;font-size:13px;border-bottom:1px solid #f1f5f9}.label{font-weight:900;color:#64748b;text-transform:uppercase;font-size:10px}.value{text-align:right;font-weight:800}.total td{background:#fef2f2;font-weight:900}.footer{padding:24px;text-align:center;font-size:10px;color:#64748b;background:#f8fafc;border-top:1px solid #e2e8f0;text-transform:uppercase}</style>
</head><body><div class="wrapper"><div class="container">
<div class="header"><div class="logo">⚡ EATAPAY</div></div>
<div class="content">
<h2>Payment Receipt, {{name}}</h2>
<p>Your payment of <strong>₣{{amount}}</strong> has been processed successfully.</p>
<table class="table">
<tr><td class="label">Reference</td><td class="value">{{reference}}</td></tr>
<tr><td class="label">Service</td><td class="value">{{service}}</td></tr>
<tr><td class="label">Date</td><td class="value">{{date}}</td></tr>
<tr class="total"><td class="label">Total Paid</td><td class="value">₣{{amount}}</td></tr>
</table>
<p style="font-size:13px;color:#94a3b8">Questions? Contact support@eatalyft.cm</p>
</div>
<div class="footer">© {{year}} EataLyft Technologies Ltd — EataPay</div>
</div></div></body></html>`,

  marketing: `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>*{box-sizing:border-box}body{font-family:Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f0f4f8}.wrapper{padding:40px 16px}.container{max-width:600px;margin:0 auto;background:#fff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0}.header{padding:60px 40px;text-align:center;background:linear-gradient(135deg,#1c2434,#f20d0d)}.logo{font-size:22px;font-weight:900;color:#fff;text-transform:uppercase}.headline{font-size:32px;font-weight:900;color:#fff;margin:16px 0 0;line-height:1.2}.content{padding:40px;line-height:1.7}p{margin:0 0 16px;color:#475569;font-size:15px}.btn{display:inline-block;padding:16px 40px;background:#f20d0d;color:#fff!important;text-decoration:none;border-radius:12px;font-weight:900;font-size:12px;text-transform:uppercase;margin-top:28px}.promo-box{background:#fef2f2;border-radius:16px;padding:24px;text-align:center;margin:24px 0}.promo-code{font-size:28px;font-weight:900;color:#f20d0d;letter-spacing:.1em}.footer{padding:24px;text-align:center;font-size:10px;color:#64748b;background:#f8fafc;border-top:1px solid #e2e8f0}.unsubscribe{color:#94a3b8;text-decoration:underline}</style>
</head><body><div class="wrapper"><div class="container">
<div class="header"><div class="logo">⚡ EATALYFT</div><div class="headline">{{headline}}</div></div>
<div class="content">
<p>Hi {{name}},</p>
<p>{{message}}</p>
<div class="promo-box"><p style="margin:0 0 8px;font-weight:900;text-transform:uppercase;font-size:11px;color:#64748b">Your Promo Code</p><div class="promo-code">{{promoCode}}</div><p style="margin:8px 0 0;font-size:12px;color:#94a3b8">Valid until {{expiry}}</p></div>
<a href="{{ctaLink}}" class="btn">{{ctaText}} →</a>
</div>
<div class="footer">© {{year}} EataLyft · <a href="{{unsubscribeLink}}" class="unsubscribe">Unsubscribe</a></div>
</div></div></body></html>`,
};

// ─── Schema ───────────────────────────────────────────────────────────────────

const templateSchema = z.object({
  name:        z.string().min(2, 'Name required (min 2 chars)').max(60),
  subject:     z.string().min(2, 'Subject required'),
  category:    z.string().min(1, 'Category required'),
  fromSender:  z.string().min(1, 'Sender required'),
  htmlContent: z.string().min(10, 'HTML content required'),
});

type TemplateForm = z.infer<typeof templateSchema>;

// ─── Template type ────────────────────────────────────────────────────────────

type EmailTemplate = {
  id: string;
  name: string;
  subject: string;
  category: string;
  fromSender: string;
  htmlContent: string;
  updatedAt?: any;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function extractVariables(html: string): string[] {
  const matches = html.match(/\{\{(\w+)\}\}/g) || [];
  return [...new Set(matches.map(m => m.replace(/[{}]/g, '')))];
}

// ─── Preview panel ────────────────────────────────────────────────────────────

function TemplatePreview({ html, variables }: { html: string; variables: Record<string, string> }) {
  const preview = html.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    key in variables ? variables[key] : `<span style="background:#fef3c7;color:#92400e;padding:2px 4px;border-radius:4px;font-size:11px">{{${key}}}</span>`
  );
  return (
    <iframe
      srcDoc={preview}
      className="w-full rounded-2xl border border-border/50 bg-white"
      style={{ height: 600, minHeight: 400 }}
      sandbox="allow-same-origin"
      title="Email Preview"
    />
  );
}

// ─── Test Send Dialog ─────────────────────────────────────────────────────────

function TestSendDialog({
  template,
  open,
  onClose,
}: { template: EmailTemplate | null; open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  const { user } = useUser();
  const [testEmail, setTestEmail] = useState('');
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  const variables = template ? extractVariables(template.htmlContent) : [];

  useEffect(() => {
    if (template) {
      const defaults: Record<string, string> = {};
      variables.forEach(v => {
        defaults[v] = v === 'name'   ? 'John Doe'
                    : v === 'link'   ? 'https://eatalyft.cm'
                    : v === 'amount' ? '5000'
                    : v === 'year'   ? String(new Date().getFullYear())
                    : `[${v}]`;
      });
      setVarValues(defaults);
    }
  }, [template]);

  const handleSend = async () => {
    if (!testEmail || !template || !user) return;
    setSending(true);
    try {
      const token = await (user as any).getIdToken();
      const res = await apiClient('/api/email/test-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          testEmail,
          templateId: template.id,
          variables: varValues,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Send failed');
      toast({ title: 'Test Sent!', description: `Preview email sent to ${testEmail}` });
      onClose();
    } catch (err: any) {
      toast({ title: 'Send Failed', description: err.message, variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg rounded-3xl border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
            <FlaskConical className="text-primary size-5" /> Test Send
          </DialogTitle>
          <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest">{template?.name}</p>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div>
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5 block">Send To</label>
            <Input
              placeholder="your@email.com"
              value={testEmail}
              onChange={e => setTestEmail(e.target.value)}
              className="h-12 rounded-xl bg-secondary/50 border-none font-medium"
            />
          </div>

          {variables.length > 0 && (
            <div className="space-y-3">
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                <Variable size={12} /> Test Variable Values
              </label>
              <div className="grid grid-cols-2 gap-3 max-h-60 overflow-y-auto pr-1">
                {variables.map(v => (
                  <div key={v}>
                    <label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground/60 mb-1 block">
                      {'{{'}{v}{'}}'}
                    </label>
                    <Input
                      value={varValues[v] || ''}
                      onChange={e => setVarValues(prev => ({ ...prev, [v]: e.target.value }))}
                      className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-medium"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-xl font-black uppercase text-[10px]">Cancel</Button>
          <Button onClick={handleSend} disabled={!testEmail || sending} className="rounded-xl font-black uppercase text-[10px] gap-2 shadow-lg shadow-primary/20">
            {sending ? <LoadingSpinner /> : <><Send size={14} /> Send Test</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function EmailTemplatesPage() {
  const { toast } = useToast();
  const firestore = useFirestore();

  const [selected, setSelected] = useState<EmailTemplate | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [previewVars, setPreviewVars] = useState<Record<string, string>>({});
  const [testOpen, setTestOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'edit' | 'preview' | 'variables'>('edit');
  const [saving, setSaving] = useState(false);

  const tplQuery = useMemoFirebase(
    () => firestore ? query(collection(firestore, 'system/settings/email_templates')) : null,
    [firestore]
  );
  const { data: templates, isLoading } = useCollection<EmailTemplate>(tplQuery);

  const filteredTemplates = templates?.filter(t => t.id !== '_init') || [];

  // Editor form
  const form = useForm<TemplateForm>({
    resolver: zodResolver(templateSchema),
    defaultValues: { name: '', subject: '', category: 'transactional', fromSender: 'noreply', htmlContent: '' },
  });

  const watchedHtml = form.watch('htmlContent');
  const detectedVars = extractVariables(watchedHtml);

  // Auto-populate preview var defaults when variables change
  useEffect(() => {
    setPreviewVars(prev => {
      const updated = { ...prev };
      detectedVars.forEach(v => {
        if (!(v in updated)) {
          updated[v] = v === 'name'   ? 'John Doe'
                     : v === 'link'   ? 'https://eatalyft.cm'
                     : v === 'amount' ? '5000'
                     : v === 'year'   ? String(new Date().getFullYear())
                     : `[${v}]`;
        }
      });
      return updated;
    });
  }, [watchedHtml]);

  const openCreate = (starterKey?: string) => {
    form.reset({
      name: '',
      subject: '',
      category: starterKey || 'transactional',
      fromSender: starterKey === 'verification' ? 'verify'
                : starterKey === 'payment'      ? 'eatapay'
                : starterKey === 'marketing'    ? 'promotions'
                : 'noreply',
      htmlContent: starterKey ? (STARTER_TEMPLATES[starterKey] || '') : '',
    });
    setSelected(null);
    setIsCreating(true);
    setIsEditing(true);
    setActiveTab('edit');
  };

  const openEdit = (tpl: EmailTemplate) => {
    form.reset({
      name:        tpl.name || tpl.id,
      subject:     tpl.subject,
      category:    tpl.category || 'transactional',
      fromSender:  tpl.fromSender || 'noreply',
      htmlContent: tpl.htmlContent,
    });
    setSelected(tpl);
    setIsCreating(false);
    setIsEditing(true);
    setActiveTab('edit');
  };

  const handleSave = async (data: TemplateForm) => {
    if (!firestore) return;
    setSaving(true);
    try {
      const docId = isCreating
        ? data.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '')
        : selected!.id;

      await setDoc(
        doc(firestore, 'system/settings/email_templates', docId),
        { ...data, id: docId, updatedAt: serverTimestamp() },
        { merge: true }
      );

      toast({ title: isCreating ? 'Template Created' : 'Template Saved', description: `"${data.name}" has been saved.` });
      setIsEditing(false);
      setIsCreating(false);
      setSelected(null);
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tpl: EmailTemplate) => {
    if (!firestore) return;
    try {
      await deleteDoc(doc(firestore, 'system/settings/email_templates', tpl.id));
      toast({ title: 'Template Deleted', description: `"${tpl.name || tpl.id}" removed.` });
      if (selected?.id === tpl.id) { setIsEditing(false); setSelected(null); }
    } catch (err: any) {
      toast({ title: 'Delete Failed', description: err.message, variant: 'destructive' });
    }
  };

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id);
    toast({ title: 'Copied!', description: `Template ID: ${id}` });
  };

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
            <LayoutTemplate size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter">Email Template Builder</h2>
            <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">Create, edit & test responsive email templates</p>
          </div>
        </div>
        <Button onClick={() => openCreate()} className="h-12 px-6 rounded-2xl font-black uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20 gap-2">
          <PlusCircle size={16} /> New Template
        </Button>
      </div>

      {/* Quick starters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { key: 'verification', label: 'Verification',  emoji: '🔐', color: 'bg-violet-500/10 border-violet-500/20 text-violet-600' },
          { key: 'payment',      label: 'EataPay',       emoji: '💳', color: 'bg-yellow-500/10 border-yellow-500/20 text-yellow-700' },
          { key: 'marketing',    label: 'Promotion',     emoji: '🎯', color: 'bg-orange-500/10 border-orange-500/20 text-orange-600' },
        ].map(s => (
          <button
            key={s.key}
            onClick={() => openCreate(s.key)}
            className={cn('rounded-2xl border p-4 text-left transition-all hover:scale-[1.02] active:scale-[0.98]', s.color)}
          >
            <div className="text-2xl mb-2">{s.emoji}</div>
            <p className="font-black text-xs uppercase tracking-widest">{s.label}</p>
            <p className="text-[9px] opacity-60 mt-0.5">Use starter template</p>
          </button>
        ))}
        <button
          onClick={() => openCreate()}
          className="rounded-2xl border border-border p-4 text-left transition-all hover:scale-[1.02] active:scale-[0.98] hover:border-primary/30"
        >
          <div className="text-2xl mb-2">✏️</div>
          <p className="font-black text-xs uppercase tracking-widest text-foreground">Custom</p>
          <p className="text-[9px] opacity-60 mt-0.5">Start from scratch</p>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Template list */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Templates</h3>
            <Badge variant="secondary" className="text-[8px] font-black uppercase">{filteredTemplates.length} total</Badge>
          </div>

          {isLoading ? (
            <div className="py-16 flex justify-center"><LoadingSpinner /></div>
          ) : filteredTemplates.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-border p-10 text-center space-y-3">
              <Mail size={32} className="mx-auto opacity-20" />
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground opacity-60">No templates yet. Create your first one above.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[calc(100vh-400px)] overflow-y-auto pr-1">
              {filteredTemplates.map(tpl => (
                <div
                  key={tpl.id}
                  onClick={() => openEdit(tpl)}
                  className={cn(
                    'group flex items-center justify-between p-4 rounded-2xl border transition-all cursor-pointer',
                    selected?.id === tpl.id && isEditing
                      ? 'border-primary/30 bg-primary/5 shadow-md'
                      : 'border-border/50 bg-card hover:border-primary/20 hover:shadow-sm'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-10 rounded-xl bg-secondary flex items-center justify-center shrink-0 text-primary group-hover:bg-primary group-hover:text-white transition-all">
                      <Mail size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-sm truncate">{tpl.name || tpl.id}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Badge
                          variant="outline"
                          className={cn('text-[7px] font-black uppercase h-4 px-1.5', CATEGORY_COLORS[tpl.category] || CATEGORY_COLORS.transactional)}
                        >
                          {tpl.category}
                        </Badge>
                        <span className="text-[9px] text-muted-foreground font-medium opacity-60 truncate">{tpl.fromSender}@</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    <button
                      onClick={e => { e.stopPropagation(); copyId(tpl.id); }}
                      className="p-1.5 rounded-lg opacity-0 group-hover:opacity-60 hover:opacity-100 hover:bg-secondary transition-all"
                    >
                      <Copy size={12} />
                    </button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <button
                          onClick={e => e.stopPropagation()}
                          className="p-1.5 rounded-lg opacity-0 group-hover:opacity-60 hover:opacity-100 hover:bg-destructive/10 hover:text-destructive transition-all"
                        >
                          <Trash2 size={12} />
                        </button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="font-black uppercase">Delete Template?</AlertDialogTitle>
                          <AlertDialogDescription>This will permanently delete "{tpl.name || tpl.id}". This cannot be undone.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="rounded-xl font-black uppercase text-[10px]">Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(tpl)} className="rounded-xl font-black uppercase text-[10px] bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    <ChevronRight size={14} className="text-muted-foreground opacity-30 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Editor / Preview */}
        <div className="lg:col-span-8">
          {!isEditing ? (
            <div className="rounded-[2.5rem] border-2 border-dashed border-border bg-secondary/20 p-16 flex flex-col items-center justify-center gap-4 text-center min-h-[500px]">
              <LayoutTemplate size={48} className="opacity-10" />
              <div>
                <p className="font-black text-lg uppercase tracking-tighter">Select a template to edit</p>
                <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest mt-1 opacity-60">Or click "New Template" to create one</p>
              </div>
            </div>
          ) : (
            <Card className="border-none shadow-sm bg-card rounded-[2.5rem] overflow-hidden">
              <CardHeader className="bg-secondary/30 border-b border-border/10 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg font-black uppercase tracking-tight">
                      {isCreating ? 'New Template' : `Editing: ${selected?.name || selected?.id}`}
                    </CardTitle>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5 opacity-60">
                      Use {'{{variableName}}'} for dynamic content
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!isCreating && selected && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setTestOpen(true)}
                        className="h-9 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest gap-1.5 border-primary/20 text-primary"
                      >
                        <FlaskConical size={12} /> Test Send
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { setIsEditing(false); setSelected(null); setIsCreating(false); }}
                      className="h-9 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-6">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(handleSave)} className="space-y-5">

                    {/* Row 1: Name + Subject */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField control={form.control} name="name" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">Template Name / ID</FormLabel>
                          <FormControl>
                            <Input className="h-12 rounded-xl bg-secondary/50 border-none font-bold" placeholder="welcome_email" {...field} disabled={!isCreating} />
                          </FormControl>
                          {isCreating && <FormDescription className="text-[9px] uppercase">Used as the document ID. Lowercase, no spaces.</FormDescription>}
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="subject" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">Email Subject</FormLabel>
                          <FormControl>
                            <Input className="h-12 rounded-xl bg-secondary/50 border-none font-bold" placeholder="Welcome to EataLyft, {{name}}!" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>

                    {/* Row 2: Category + Sender */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <FormField control={form.control} name="category" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">Category</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="h-12 rounded-xl bg-secondary/50 border-none font-bold">
                                <SelectValue placeholder="Select category" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {CATEGORY_OPTIONS.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="fromSender" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">From Address</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="h-12 rounded-xl bg-secondary/50 border-none font-bold">
                                <SelectValue placeholder="Select sender" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {SENDER_OPTIONS.map(s => (
                                <SelectItem key={s.value} value={s.value}>
                                  <span className="font-bold">{s.label}</span>
                                  <span className="text-muted-foreground ml-2 text-xs">— {s.description}</span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>

                    {/* HTML Editor / Preview / Variables tabs */}
                    <Tabs value={activeTab} onValueChange={v => setActiveTab(v as any)}>
                      <TabsList className="bg-secondary/40 h-11 p-1 rounded-2xl gap-1 mb-4">
                        <TabsTrigger value="edit" className="rounded-xl font-black text-[10px] uppercase tracking-widest h-9 px-5 data-[state=active]:bg-card data-[state=active]:shadow">
                          <Code2 size={12} className="mr-1.5" /> HTML Editor
                        </TabsTrigger>
                        <TabsTrigger value="preview" className="rounded-xl font-black text-[10px] uppercase tracking-widest h-9 px-5 data-[state=active]:bg-card data-[state=active]:shadow">
                          <Eye size={12} className="mr-1.5" /> Preview
                        </TabsTrigger>
                        <TabsTrigger value="variables" className="rounded-xl font-black text-[10px] uppercase tracking-widest h-9 px-5 data-[state=active]:bg-card data-[state=active]:shadow">
                          <Variable size={12} className="mr-1.5" /> Variables
                          {detectedVars.length > 0 && (
                            <Badge className="ml-1.5 h-4 text-[8px] font-black">{detectedVars.length}</Badge>
                          )}
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent value="edit">
                        <FormField control={form.control} name="htmlContent" render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <Textarea
                                {...field}
                                rows={24}
                                className="font-mono text-[11px] bg-secondary/50 border-none rounded-2xl p-5 resize-none shadow-inner leading-relaxed"
                                placeholder="<!DOCTYPE html>..."
                                spellCheck={false}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                      </TabsContent>

                      <TabsContent value="preview">
                        <TemplatePreview html={watchedHtml} variables={previewVars} />
                      </TabsContent>

                      <TabsContent value="variables">
                        {detectedVars.length === 0 ? (
                          <div className="rounded-2xl bg-secondary/30 border border-border/50 p-10 text-center space-y-2">
                            <Variable size={28} className="mx-auto opacity-20" />
                            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground opacity-60">
                              No {'{{variables}}'} detected in this template yet.
                            </p>
                            <p className="text-[9px] text-muted-foreground opacity-40">Add {'{{name}}'}, {'{{link}}'}, {'{{amount}}'} etc. in the HTML to create dynamic placeholders.</p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground opacity-60">
                              {detectedVars.length} variable{detectedVars.length !== 1 ? 's' : ''} detected — set preview values below
                            </p>
                            <div className="grid grid-cols-2 gap-4">
                              {detectedVars.map(v => (
                                <div key={v} className="space-y-1.5">
                                  <label className="text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                                    <span className="size-4 rounded bg-primary/10 text-primary flex items-center justify-center text-[8px] font-black">{'{}'}</span>
                                    {v}
                                  </label>
                                  <Input
                                    value={previewVars[v] || ''}
                                    onChange={e => setPreviewVars(p => ({ ...p, [v]: e.target.value }))}
                                    className="h-10 rounded-xl bg-secondary/50 border-none text-xs font-medium"
                                    placeholder={`Test value for {{${v}}}`}
                                  />
                                </div>
                              ))}
                            </div>
                            <div className="mt-4 p-4 rounded-2xl bg-secondary/30 border border-border/50 space-y-2">
                              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Usage in your code</p>
                              <code className="text-[10px] font-mono text-primary block bg-primary/5 p-3 rounded-xl">
                                {`await sendEmail({ to, subject, html, templateName, variables: { ${detectedVars.map(v => `${v}: '...'`).join(', ')} } })`}
                              </code>
                            </div>
                          </div>
                        )}
                      </TabsContent>
                    </Tabs>

                    <Button
                      type="submit"
                      disabled={saving}
                      className="w-full h-14 rounded-2xl font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 gap-2"
                    >
                      {saving ? <LoadingSpinner /> : <><Save size={16} /> {isCreating ? 'Create Template' : 'Save Changes'}</>}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Test Send Dialog */}
      <TestSendDialog
        template={selected}
        open={testOpen}
        onClose={() => setTestOpen(false)}
      />
    </div>
  );
}
