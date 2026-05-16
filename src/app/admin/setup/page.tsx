
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '@/lib/supabase/client';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';

const formSchema = z.object({
  displayName: z.string().min(2, { message: 'Name must be at least 2 characters.'}),
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(8, { message: 'Password must be at least 8 characters.' }),
});

type AdminFormValue = z.infer<typeof formSchema>;

export default function AdminSetupPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const { adminSetupComplete, isLoading: isCheckingSetup } = useAdmin();

  const form = useForm<AdminFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      displayName: '',
      email: '',
      password: '',
    },
  });

   useEffect(() => {
    if (!isCheckingSetup && adminSetupComplete) {
      // If setup is already complete, redirect away from this page.
      router.replace('/admin/login');
    }
  }, [adminSetupComplete, isCheckingSetup, router]);

  const onSubmit = async (data: AdminFormValue) => {
    setLoading(true);
    if (!firestore) {
        toast({ title: "Setup Error", description: "Firestore is not available.", variant: "destructive" });
        setLoading(false);
        return;
    }

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({ email: data.email, password: data.password, options: { data: { display_name: data.displayName } } });
      if (authError || !authData.user) throw new Error(authError?.message || 'Account creation failed');
      const user = { uid: authData.user.id };
      
      const batch = writeBatch(firestore);

      // Admin document
      const adminRef = doc(firestore, 'admins', user.uid);
      const adminData = {
          id: user.uid,
          email: data.email,
          displayName: data.displayName,
          role: 'super_admin',
          createdAt: serverTimestamp(),
      };
      batch.set(adminRef, adminData);

      // Corresponding users collection document for role lookup
      const userRef = doc(firestore, 'users', user.uid);
      const userData = {
          uid: user.uid,
          role: 'admin',
          firstName: data.displayName.split(' ')[0],
          lastName: data.displayName.split(' ').slice(1).join(' '),
          email: data.email,
          createdAt: serverTimestamp(),
      };
      batch.set(userRef, userData);

      await batch.commit();

      toast({
        title: 'Super Admin Created',
        description: 'You can now log in to the admin panel.',
      });
      router.push('/admin/login');
    } catch (error) {
       toast({
          variant: 'destructive',
          title: 'Setup Failed',
          description: (error as Error).message || 'An unexpected error occurred.',
      });
    } finally {
      setLoading(false);
    }
  };
  
  if (isCheckingSetup) {
      return <LoadingSpinner />;
  }

  // If setup is complete, don't render the form, rely on the useEffect to redirect.
  if (adminSetupComplete) {
      return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Admin Setup</CardTitle>
          <CardDescription>Create the first super-administrator account.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                    control={form.control}
                    name="displayName"
                    render={({ field }) => (
                    <FormItem>
                        <FormLabel>Full Name</FormLabel>
                        <FormControl>
                        <Input placeholder="John Doe" {...field} disabled={loading} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                    )}
                />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input placeholder="admin@example.com" {...field} disabled={loading} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="••••••••" {...field} disabled={loading} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Creating Account...' : 'Create Super Admin'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
