'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Car } from 'lucide-react';
import Link from 'next/link';
import { useAdmin } from '@/hooks/use-admin';
import LoadingSpinner from '@/components/loading-spinner';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

export default function AdminLoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  useEffect(() => {
    if (!isAdminLoading && isAdmin) {
      router.push('/admin/dashboard');
    }
  }, [isAdmin, isAdminLoading, router]);

  if (isAdminLoading || (!isAdminLoading && isAdmin)) {
    return <LoadingSpinner />;
  }

  const onSubmit = async (data: UserFormValue) => {
    setLoading(true);
    
    if (!auth) {
        toast({
            variant: 'destructive',
            title: 'Authentication Error',
            description: 'Firebase Auth is not initialized. Please try again later.',
        });
        setLoading(false);
        return;
    }

    try {
      // First, try to sign in.
      await signInWithEmailAndPassword(auth, data.email, data.password);
      router.push('/admin/dashboard');
    } catch (error: any) {
      // If sign-in fails because the user doesn't exist, create the account if it's the admin email.
      if (error.code === 'auth/user-not-found' && data.email === 'admin@eatalyft.cm') {
        try {
            // Create the user with the specified email and password.
            await createUserWithEmailAndPassword(auth, data.email, data.password);
            // After creation, sign in again to establish the session.
            await signInWithEmailAndPassword(auth, data.email, data.password);
            // Redirect, but inform the user they need to seed the admin role.
            toast({
              title: 'Admin Account Created',
              description: "Welcome! Please navigate to System Settings > Seed to finalize your admin role and populate initial data.",
              duration: 8000,
            })
            router.push('/admin/settings/system/seed');
        } catch (creationError: any) {
             toast({
                variant: 'destructive',
                title: 'Admin Creation Failed',
                description: creationError.message || 'An unexpected error occurred during admin account setup.',
            });
        }
      } else if (error.code === 'auth/wrong-password') {
         toast({
            variant: 'destructive',
            title: 'Login Failed',
            description: 'Incorrect password. Please try again.',
        });
      }
      else {
        // Handle other errors (e.g., network issues)
        toast({
            variant: 'destructive',
            title: 'Login Failed',
            description: error.message || 'An unexpected error occurred. Please try again.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary p-4">
       <Link href="/" className="absolute top-4 left-4 flex items-center gap-2 text-foreground">
          <Car className="h-6 w-6" />
          <span className="font-semibold">Eatalyft Horizon</span>
        </Link>
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Admin Panel</CardTitle>
          <CardDescription>Sign in to manage the Eatalyft ecosystem.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input placeholder="admin@eatalyft.cm" {...field} disabled={loading} />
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
                {loading ? 'Signing In...' : 'Sign In'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
