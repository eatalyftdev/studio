
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useAdmin } from '@/hooks/use-admin';
import { useDoc, useFirestore, setDocumentNonBlocking, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';

const mesombSchema = z.object({
  applicationKey: z.string().min(1, 'Application Key is required'),
  accessKey: z.string().min(1, 'Access Key is required'),
  secretKey: z.string().min(1, 'Secret Key is required'),
});

type MesombFormValue = z.infer<typeof mesombSchema>;

export default function PaymentsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAdmin();
  const firestore = useFirestore();

  const settingsRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'system/settings/payments', 'mesomb');
  }, [firestore]);

  const { data: mesombSettings, isLoading } = useDoc<MesombFormValue>(settingsRef);
  
  const form = useForm<MesombFormValue>({
    resolver: zodResolver(mesombSchema),
    values: {
        applicationKey: mesombSettings?.applicationKey || '',
        accessKey: mesombSettings?.accessKey || '',
        secretKey: mesombSettings?.secretKey || '',
    },
  });

  const onSubmit = async (data: MesombFormValue) => {
    if (!settingsRef) return;

    setDocumentNonBlocking(settingsRef, data, { merge: true });
    toast({ title: "Settings Saved", description: "MeSomb API keys have been updated." });
  };

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      <h2 className="text-3xl font-bold tracking-tight">Payment Settings</h2>
      
      <Card>
        <CardHeader>
          <CardTitle>MeSomb Mobile Money</CardTitle>
          <CardDescription>Configure your API keys for MeSomb to enable MTN and Orange Money payments.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 max-w-2xl">
              <FormField
                control={form.control}
                name="applicationKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Application Key</FormLabel>
                    <FormControl><Input {...field} placeholder="Your MeSomb Application Key" disabled={!isAdmin || isLoading} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="accessKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Access Key</FormLabel>
                    <FormControl><Input {...field} placeholder="Your MeSomb Access Key" disabled={!isAdmin || isLoading} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="secretKey"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Secret Key</FormLabel>
                    <FormControl><Input type="password" {...field} placeholder="••••••••" disabled={!isAdmin || isLoading}/></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" disabled={form.formState.isSubmitting || !isAdmin}>
                {form.formState.isSubmitting ? 'Saving...' : 'Save MeSomb Settings'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
