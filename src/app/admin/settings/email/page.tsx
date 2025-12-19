'use client';

import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Separator } from '@/components/ui/separator';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';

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

// Data fetching is disabled.
function EditTemplateForm({ template, onFormSubmit }: { template: EmailTemplate, onFormSubmit: () => void}) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const form = useForm<TemplateFormValue>({
        resolver: zodResolver(templateSchema),
        values: { subject: template?.subject || '', htmlContent: template?.htmlContent || '' }
    });

    const onSubmit = async (data: TemplateFormValue) => {
        setIsSubmitting(true);
        toast({ title: "Action Disabled", description: `Template saving is disabled.`, variant: "destructive" });
        console.log("Simulating template update:", data);
        setTimeout(() => {
            setIsSubmitting(false);
            onFormSubmit();
        }, 1000);
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                 <FormField
                    control={form.control}
                    name="subject"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Subject</FormLabel>
                            <FormControl><Input {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="htmlContent"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>HTML Content</FormLabel>
                            <FormControl><Textarea rows={10} {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <DialogFooter>
                    <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? 'Saving...' : 'Save Template'}
                    </Button>
                </DialogFooter>
            </form>
        </Form>
    )
}

export default function EmailSettingsPage() {
  const { toast } = useToast();
  const [selectedTemplate, setSelectedTemplate] = useState<EmailTemplate | null>(null);

  // Data fetching is disabled
  const smtpSettings: SmtpFormValue = { host: '', port: 587, user: '', pass: '' };
  const smtpLoading = false;
  const emailTemplates: EmailTemplate[] = [
      { id: 'welcome', subject: 'Welcome to Eatalyft!', htmlContent: '<h1>Welcome!</h1>' },
      { id: 'password_reset', subject: 'Your Password Reset Request', htmlContent: '<h1>Reset Password</h1>' }
  ];
  const templatesLoading = false;

  const form = useForm<SmtpFormValue>({
    resolver: zodResolver(smtpSchema),
    values: smtpSettings,
  });

  const onSubmit = async (data: SmtpFormValue) => {
    toast({ title: "Action Disabled", description: "SMTP settings updates are currently disabled." });
  };

  return (
    <>
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <h2 className="text-3xl font-bold tracking-tight">Email Settings</h2>
      
      <Card>
        <CardHeader>
          <CardTitle>SMTP Configuration</CardTitle>
          <CardDescription>Configure the SMTP server for sending all platform emails.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 max-w-2xl">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="host"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SMTP Host</FormLabel>
                      <FormControl><Input {...field} placeholder="smtp.example.com" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="port"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SMTP Port</FormLabel>
                      <FormControl><Input type="number" {...field} placeholder="587" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="user"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>SMTP Username</FormLabel>
                    <FormControl><Input {...field} placeholder="your-username" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="pass"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>SMTP Password</FormLabel>
                    <FormControl><Input type="password" {...field} placeholder="••••••••" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" disabled={form.formState.isSubmitting}>
                Save SMTP Settings
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
      
      <Separator />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Email Templates</CardTitle>
              <CardDescription>Manage transactional and marketing email templates.</CardDescription>
            </div>
            <Button disabled>Create New Template</Button>
        </CardHeader>
        <CardContent>
           <div className="rounded-md border">
            {templatesLoading && <p className="p-4 text-center">Loading templates...</p>}
            {emailTemplates && emailTemplates.map(template => (
                <div key={template.id} className="flex items-center justify-between p-4 border-b last:border-b-0">
                    <div>
                        <p className="font-semibold capitalize">{template.id.replace(/_/g, ' ')}</p>
                        <p className="text-sm text-muted-foreground">{template.subject}</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setSelectedTemplate(template)}>Edit</Button>
                </div>
            ))}
            {!templatesLoading && emailTemplates?.length === 0 && (
                <p className="p-8 text-center text-muted-foreground">No email templates found.</p>
            )}
           </div>
        </CardContent>
      </Card>
    </div>
    
    <Dialog open={!!selectedTemplate} onOpenChange={(open) => !open && setSelectedTemplate(null)}>
        <DialogContent className="sm:max-w-[625px]">
            <DialogHeader>
                <DialogTitle>Edit Template: <span className="capitalize">{selectedTemplate?.id.replace(/_/g, ' ')}</span></DialogTitle>
                <DialogDescription>Use variables like {'{{{name}}}'} for dynamic content.</DialogDescription>
            </DialogHeader>
            {selectedTemplate && (
                <EditTemplateForm template={selectedTemplate} onFormSubmit={() => setSelectedTemplate(null)} />
            )}
        </DialogContent>
    </Dialog>
    </>
  );
}
