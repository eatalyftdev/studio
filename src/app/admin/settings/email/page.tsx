'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Separator } from '@/components/ui/separator';

const smtpSchema = z.object({
  host: z.string().min(1, 'Host is required'),
  port: z.coerce.number().min(1, 'Port is required'),
  user: z.string().min(1, 'User is required'),
  pass: z.string().min(1, 'Password is required'),
});

type SmtpFormValue = z.infer<typeof smtpSchema>;

type EmailTemplate = {
  id: string;
  name: string;
  subject: string;
};

export default function EmailSettingsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();

  const smtpSettingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'system/settings/email', 'main');
  }, [firestore]);

  const emailTemplatesQuery = useMemoFirebase(() => {
      if (!firestore) return null;
      return collection(firestore, 'email_templates');
  }, [firestore]);

  const { data: smtpSettings, isLoading: smtpLoading } = useDoc<SmtpFormValue>(smtpSettingsRef);
  const { data: emailTemplates, isLoading: templatesLoading } = useCollection<EmailTemplate>(emailTemplatesQuery);


  const form = useForm<SmtpFormValue>({
    resolver: zodResolver(smtpSchema),
    values: smtpSettings || { host: '', port: 587, user: '', pass: '' },
  });

  const onSubmit = async (data: SmtpFormValue) => {
    if (!smtpSettingsRef) return;
    setDocumentNonBlocking(smtpSettingsRef, data, { merge: true });
    toast({ title: "SMTP Settings Saved", description: "Your email configuration has been updated." });
  };

  return (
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
            <Button>Create New Template</Button>
        </CardHeader>
        <CardContent>
           <div className="rounded-md border">
            {templatesLoading && <p className="p-4 text-center">Loading templates...</p>}
            {emailTemplates && emailTemplates.map(template => (
                <div key={template.id} className="flex items-center justify-between p-4 border-b last:border-b-0">
                    <div>
                        <p className="font-semibold">{template.name}</p>
                        <p className="text-sm text-muted-foreground">{template.subject}</p>
                    </div>
                    <Button variant="outline" size="sm">Edit</Button>
                </div>
            ))}
            {!templatesLoading && emailTemplates?.length === 0 && (
                <p className="p-8 text-center text-muted-foreground">No email templates found.</p>
            )}
           </div>
        </CardContent>
      </Card>
    </div>
  );
}
