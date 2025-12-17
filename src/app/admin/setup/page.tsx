
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import LoadingSpinner from '@/components/loading-spinner';
import { useAdmin } from '@/hooks/use-admin';

const formSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Please enter a valid email.').default('admin@eatalyft.cm'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

type SetupFormValue = z.infer<typeof formSchema>;

export default function AdminSetupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const { adminSetupComplete, isLoading: isSetupCheckLoading } = useAdmin();

  const form = useForm<SetupFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: 'admin@eatalyft.cm',
      password: '',
    },
  });

  const onSubmit = async (data: SetupFormValue) => {
    setLoading(true);

    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Firebase not initialized' });
      setLoading(false);
      return;
    }

    try {
      // Step 1: Create the user in Firebase Auth
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      const displayName = `${data.firstName} ${data.lastName}`;
      await updateProfile(user, { displayName });

      // Step 2: Create all required Firestore documents in a single atomic batch
      const batch = writeBatch(firestore);

      // Doc 1: The main user record in the `/users` collection
      const userDocRef = doc(firestore, 'users', user.uid);
      batch.set(userDocRef, {
        id: user.uid,
        role: "admin",
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        createdAt: serverTimestamp(),
        wallet: {
            balance: 0,
            currency: "XAF",
            locked: false,
        }
      });

      // Doc 2: The admin record in the `/admins` collection
      const adminDocRef = doc(firestore, 'admins', user.uid);
      batch.set(adminDocRef, {
        id: user.uid,
        email: data.email,
        role: 'superadmin',
      });
      
      // This commit will be validated against Firestore rules.
      // The rules allow this because the `isAdminBootstrap` flag is true.
      await batch.commit();

      // Step 3: Automatically sign the user in and redirect
      await signInWithEmailAndPassword(auth, data.email, data.password);

      toast({
        title: 'Admin Account Created',
        description: "Setup complete! Redirecting to the dashboard.",
        duration: 5000,
      });

      // The redirection will be handled by the useAdmin hook watching the auth state
      router.push('/admin/dashboard');

    } catch (error: any) {
      console.error('Admin setup failed:', error);
      toast({
        variant: 'destructive',
        title: 'Setup Failed',
        description: error.message || 'An unexpected error occurred. Check Firestore rules and console for details.',
      });
    } finally {
      setLoading(false);
    }
  };
  
  if (isSetupCheckLoading) {
    return <LoadingSpinner />;
  }
  
  if (adminSetupComplete) {
     return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-secondary p-4">
             <Link href="/" className="absolute top-4 left-4 flex items-center gap-2 text-foreground">
                <span className="font-semibold">Eatalyft Horizon</span>
            </Link>
            <Card className="w-full max-w-md text-center">
                <CardHeader>
                    <CardTitle>Setup Complete</CardTitle>
                    <CardDescription>The initial administrator account has already been created.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Button asChild>
                        <Link href="/admin/login">Proceed to Login</Link>
                    </Button>
                </CardContent>
            </Card>
        </div>
     )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary p-4">
       <Link href="/" className="absolute top-4 left-4 flex items-center gap-2 text-foreground">
          <span className="font-semibold">Eatalyft Horizon</span>
        </Link>
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Admin Account Setup</CardTitle>
          <CardDescription>Create the first administrator account for Eatalyft.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
               <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>First Name</FormLabel>
                      <FormControl>
                        <Input placeholder="John" {...field} disabled={loading} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Last Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Doe" {...field} disabled={loading} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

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
                {loading ? 'Creating Account...' : 'Create Admin Account'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
