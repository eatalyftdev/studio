
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { doc, serverTimestamp, collection, query } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Mail, Server, FileText, Send, ChevronRight, Sparkles } from 'lucide-react';

const smtpSchema = z.object({
  host: z.string().min(1, 'Host is required'),
  port: z.coerce.number().min(1, 'Port is required'),
  user: z.string().min(1, 'User is required'),
  pass: z.string().min(1, 'Password is required'),
});

const templateSchema = z.object({
    subject: z.string().min(1, "Subject is required"),
    htmlContent: z.string().min(10, "Content is required"),
});

type SmtpFormValue = z.infer<typeof smtpSchema>;
type TemplateFormValue = z.infer<typeof templateSchema>;

type EmailTemplate = {
  id: string;
  subject: string;
  htmlContent: string;
};

function EditTemplateForm({ template, onFormSubmit }: { template: EmailTemplate, onFormSubmit: () => void}) {
    const { toast } = useToast();
    const firestore = useFirestore();
    
    const form = useForm<TemplateFormValue>({
        resolver: zodResolver(templateSchema),
        values: { subject: template?.subject || '', htmlContent: template?.htmlContent || '' }
    });

    const onSubmit = async (data: TemplateFormValue) => {
        if (!firestore) return;
        const templateRef = doc(firestore, 'system/settings/email_templates', template.id);
        setDocumentNonBlocking(templateRef, { ...data, updatedAt: serverTimestamp() }, { merge: true });
        toast({ title: "Manifest Updated", description: "Email template has been synchronized." });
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
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Subject Headline</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="htmlContent"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">HTML Intelligence Node</FormLabel>
                            <FormControl><Textarea rows={12} className="bg-secondary/50 border-none rounded-xl font-mono text-xs resize-none" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <Button type="submit" className="w-full h-14 rounded-xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20">
                    Synchronize Template
                </Button>
            </form>
        </Form>
    )
}

export default function EmailSettingsPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplate | null>(null);

  const smtpRef = useMemoFirebase(() => firestore ? doc(firestore, 'system/settings/email', 'config') : null, [firestore]);
  const templatesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'system/settings/email_templates')) : null, [firestore]);

  const { data: smtpSettings, isLoading: isSmtpLoading } = useDoc<any>(smtpRef);
  const { data: emailTemplates, isLoading: areTemplatesLoading } = useCollection<EmailTemplate>(templatesQuery);

  const form = useForm<SmtpFormValue>({
    resolver: zodResolver(smtpSchema),
    values: {
        host: smtpSettings?.smtp?.host || '',
        port: smtpSettings?.smtp?.port || 587,
        user: smtpSettings?.smtp?.user || '',
        pass: smtpSettings?.smtp?.pass || '',
    },
  });

  const onSubmit = async (data: SmtpFormValue) => {
    if (!smtpRef) return;
    setDocumentNonBlocking(smtpRef, { 
        smtp: data, 
        updatedAt: serverTimestamp() 
    }, { merge: true });
    toast({ title: "SMTP Synchronized", description: "Email gateway parameters have been updated." });
  };

  if (isSmtpLoading || areTemplatesLoading) return <LoadingSpinner />;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex items-center justify-between">
        <div>
            <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Communication Hub</h2>
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Configure SMTP gateways and system notifications</p>
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Server size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">SMTP Protocol</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Configure the outbound mail node</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8">
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="host"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">SMTP Host</FormLabel>
                                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} placeholder="smtp.example.com" /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="port"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">SMTP Port</FormLabel>
                                            <FormControl><Input type="number" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} placeholder="587" /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <FormField
                                    control={form.control}
                                    name="user"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Master Account</FormLabel>
                                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} placeholder="gateway@eatalyft.cm" /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="pass"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Secret Key</FormLabel>
                                            <FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} placeholder="••••••••" /></FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <Button type="submit" className="w-full h-14 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20">
                                Commit Gateway Config
                            </Button>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <FileText size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black uppercase tracking-tight">Transactional Manifests</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Manage email intelligence nodes</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="divide-y divide-border/50">
                        {emailTemplates?.filter(t => t.id !== '_init').map(template => (
                            <div key={template.id} className="flex items-center justify-between p-6 hover:bg-secondary/30 transition-colors group">
                                <div className="flex items-center gap-4">
                                    <div className="size-10 rounded-xl bg-background flex items-center justify-center border border-border/50 group-hover:text-primary transition-colors"><Mail size={18} /></div>
                                    <div>
                                        <p className="font-black text-sm uppercase tracking-tighter">{template.id.replace(/_/g, ' ')}</p>
                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{template.subject}</p>
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon" className="rounded-xl h-10 w-10 hover:bg-primary hover:text-white" onClick={() => setSelectedTemplate(template)}>
                                    <ChevronRight size={18} />
                                </Button>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>

        <div className="space-y-6">
            <Card className="border-none shadow-sm bg-primary text-white overflow-hidden rounded-[2.5rem]">
                <CardContent className="p-8">
                    <div className="size-12 rounded-xl bg-white/20 flex items-center justify-center mb-6">
                        <Send size={24} />
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">FCM Synchronization</h3>
                    <p className="text-sm font-medium text-white/80 mt-2 leading-relaxed uppercase tracking-widest opacity-80">
                        Push notifications are processed via the Google Cloud messaging cluster. All email nodes are secondary fail-safes.
                    </p>
                    <div className="mt-10 p-4 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <div className="size-2 rounded-full bg-green-400 animate-pulse"></div>
                            <span className="text-[9px] font-black uppercase tracking-[0.2em]">FCM Node: ACTIVE</span>
                        </div>
                        <Sparkles size={14} className="text-amber-300" />
                    </div>
                </CardContent>
            </Card>
        </div>
      </div>
    
      <Dialog open={!!selectedTemplate} onOpenChange={(open) => !open && setSelectedTemplate(null)}>
          <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
              <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                  <DialogTitle className="text-2xl font-black uppercase tracking-tighter">Edit Template Node</DialogTitle>
                  <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Refining template: {selectedTemplate?.id}</p>
              </DialogHeader>
              <div className="p-8">
                {selectedTemplate && (
                    <EditTemplateForm template={selectedTemplate} onFormSubmit={() => setSelectedTemplate(null)} />
                )}
              </div>
          </DialogContent>
      </Dialog>
    </div>
  );
}
