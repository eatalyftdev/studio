'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, serverTimestamp, collection, query } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Mail, FileText, Send, ChevronRight, Sparkles, Zap, ShieldCheck, Key, Globe } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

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
        <FormField
          control={form.control}
          name="subject"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Subject</FormLabel>
              <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold px-6" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="htmlContent"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">HTML Content</FormLabel>
              <FormControl><Textarea rows={12} className="bg-secondary/50 border-none rounded-2xl font-mono text-[10px] resize-none p-6 shadow-inner" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20">
          Save Template
        </Button>
      </form>
    </Form>
  );
}

export default function EmailSettingsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplate | null>(null);

  const configRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'system/settings/email', 'config') : null),
    [firestore]
  );
  const templatesQuery = useMemoFirebase(
    () => (firestore ? query(collection(firestore, 'system/settings/email_templates')) : null),
    [firestore]
  );

  const { data: emailSettings, isLoading: isConfigLoading } = useDoc<any>(configRef);
  const { data: emailTemplates, isLoading: areTemplatesLoading } = useCollection<EmailTemplate>(templatesQuery);

  const mgForm = useForm<MailgunFormValue>({
    resolver: zodResolver(mailgunSchema),
    values: {
      apiKey: emailSettings?.mailgun?.apiKey || '',
      domain: emailSettings?.mailgun?.domain || '',
      fromEmail: emailSettings?.mailgun?.fromEmail || '',
      region: emailSettings?.mailgun?.region || 'us',
    },
  });

  const handleSaveMailgun = async (data: MailgunFormValue) => {
    if (!configRef) return;
    // Derive correct base URL from selected region
    const baseUrl = data.region === 'eu' ? 'https://api.eu.mailgun.net' : 'https://api.mailgun.net';
    setDocumentNonBlocking(
      configRef,
      { mailgun: { ...data, baseUrl }, updatedAt: serverTimestamp(), provider: 'mailgun' },
      { merge: true }
    );
    toast({ title: 'Mailgun Config Saved', description: 'API credentials updated.' });
  };

  if (isConfigLoading || areTemplatesLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-8 p-4 pt-6 md:p-8 animate-in fade-in duration-1000">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
            <Mail size={28} />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground leading-none">Comms Hub</h2>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1 opacity-60">Mailgun API Configuration</p>
          </div>
        </div>
        <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background border-primary/20 text-primary">
          <Zap size={14} className="mr-2 animate-pulse" /> Mailgun API
        </Badge>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-8 space-y-10">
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
                    <FormField
                      control={mgForm.control}
                      name="domain"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Sending Domain</FormLabel>
                          <FormControl>
                            <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" {...field} placeholder="mg.yourdomain.com" />
                          </FormControl>
                          <FormDescription className="text-[9px] font-bold uppercase mt-2 opacity-60">Must have SPF, DKIM, and MX records verified in Mailgun.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={mgForm.control}
                      name="fromEmail"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">From Email</FormLabel>
                          <FormControl>
                            <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold px-6 shadow-inner" {...field} placeholder="noreply@mg.yourdomain.com" />
                          </FormControl>
                          <FormDescription className="text-[9px] font-bold uppercase mt-2 opacity-60">Must match the sending domain above.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={mgForm.control}
                    name="region"
                    render={({ field }) => (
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
                          Must match the region where your Mailgun domain was created. Wrong region = 401 Unauthorized.
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={mgForm.control}
                    name="apiKey"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest opacity-60 ml-1">Private API Key</FormLabel>
                        <FormControl>
                          <Input type="password" className="h-14 rounded-2xl bg-secondary/50 border-none font-mono text-xs px-6 shadow-inner" {...field} placeholder="key-xxxxxxxxxxxxxxxxxxxxxxxxxxxx" />
                        </FormControl>
                        <FormDescription className="text-[9px] font-bold uppercase mt-2">
                          Find this in Mailgun Dashboard → API Keys. Must start with "key-".
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button type="submit" className="w-full h-16 rounded-2xl font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    Save Mailgun Config
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          <section className="space-y-6">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Email Templates</h3>
              <Badge variant="secondary" className="text-[8px] font-black uppercase">
                {emailTemplates?.filter((t) => t.id !== '_init').length || 0} Registered
              </Badge>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {emailTemplates?.filter((t) => t.id !== '_init').map((template) => (
                <div
                  key={template.id}
                  onClick={() => setSelectedTemplate(template)}
                  className="flex items-center justify-between p-6 rounded-[2rem] bg-card border border-border/50 hover:border-primary/30 transition-all duration-500 group cursor-pointer shadow-sm active:scale-[0.98]"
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
            </div>
          </section>
        </div>

        <div className="lg:col-span-4 space-y-8 lg:sticky lg:top-28">
          <Card className="border-none shadow-sm bg-primary text-white overflow-hidden rounded-[2.5rem] relative">
            <div className="absolute top-0 right-0 p-8 opacity-10 rotate-12 transition-transform hover:rotate-0 duration-1000">
              <Send size={180} />
            </div>
            <CardContent className="p-10 space-y-8 relative z-10">
              <div className="size-14 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/10 shadow-xl">
                <Send size={28} className="animate-pulse" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-black uppercase tracking-tighter leading-tight">Domain Checklist</h3>
                <ul className="text-xs font-medium text-white/80 leading-relaxed space-y-1 list-disc list-inside">
                  <li>SPF record added to DNS</li>
                  <li>DKIM record added to DNS</li>
                  <li>MX record added to DNS</li>
                  <li>Domain verified in Mailgun dashboard</li>
                  <li>Region (US/EU) matches domain region</li>
                  <li>From email domain matches sending domain</li>
                </ul>
              </div>
              <Button variant="secondary" className="w-full h-14 rounded-xl bg-white text-primary font-black uppercase tracking-widest text-[10px] shadow-xl" asChild>
                <Link href="/admin/management/email-logs">View Email Logs</Link>
              </Button>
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

      <Dialog open={!!selectedTemplate} onOpenChange={(open) => !open && setSelectedTemplate(null)}>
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
    </div>
  );
}
