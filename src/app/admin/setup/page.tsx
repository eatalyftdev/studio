
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useAdmin } from '@/hooks/use-admin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import LoadingSpinner from '@/components/loading-spinner';
import { ensureWallet } from '@/lib/wallets';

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
  
  // A simplified check: assumes if an admin user exists, setup is complete.
  const [setupComplete, setSetupComplete] = useState<boolean | null>(null);

   useEffect(() => {
    if (!firestore) return;
    const checkAdminExists = async () => {
        // We are checking for a document with a predictable ID.
        // A more robust check might query for any document where role === 'admin'.
        const adminDocRef = doc(firestore, 'users', 'admin-user-1'); 
        try {
            const adminDoc = await getDoc(adminDocRef);
            setSetupComplete(adminDoc.exists());
        } catch (e) {
            // This might fail if rules are restrictive, but for setup, it should be open.
            // Assuming failure means no admin exists.
            setSetupComplete(false);
        }
    };
    checkAdminExists();
  }, [firestore]);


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
     if (setupComplete) {
      toast({ variant: 'destructive', title: 'Setup Already Completed', description: 'An admin account already exists.' });
      setLoading(false);
      router.push('/admin/login');
      return;
    }


    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      const displayName = `${data.firstName} ${data.lastName}`;
      await updateProfile(user, { displayName });

      const userDocRef = doc(firestore, 'users', user.uid);
      const adminUserData = {
        uid: user.uid,
        role: "admin",
        active: true,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        createdAt: serverTimestamp(),
      };
      await setDoc(userDocRef, adminUserData);
      await ensureWallet(firestore, user.uid, 'admin');

      toast({
        title: 'Admin Account Created',
        description: "Your superadmin account is ready. Please log in.",
        duration: 10000,
      });

      router.push('/admin/login');

    } catch (error: any) {
      console.error('Admin setup failed:', error);
      toast({
        variant: 'destructive',
        title: 'Setup Failed',
        description: error.message || 'An unexpected error occurred.',
      });
    } finally {
      setLoading(false);
    }
  };
  
  if (setupComplete === null) {
    return <LoadingSpinner />;
  }
  
  if (setupComplete) {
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
