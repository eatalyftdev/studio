
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import Link from 'next/link';
import { ArrowLeft, Building, Mail, User, Phone, MapPin } from 'lucide-react';

const formSchema = z.object({
  ownerName: z.string().min(3, 'Owner name is required'),
  vendorName: z.string().min(2, 'Business name is required'),
  address: z.string().min(5, 'Business address is required'),
  phoneNumber: z.string().min(1, 'Business phone number is required'),
  email: z.string().email('Please enter a valid email.'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter.')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
    .regex(/[0-9]/, 'Password must contain at least one number.'),
});

type VendorFormValue = z.infer<typeof formSchema>;

export default function VendorSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const form = useForm<VendorFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      ownerName: '',
      vendorName: '',
      address: '',
      phoneNumber: '',
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: VendorFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Firebase not initialized' });
      setLoading(false);
      return;
    }

    try {
      // 1. Create User in Auth
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      // 2. Update Auth Profile
      await updateProfile(user, { displayName: data.ownerName });

      // 3. Create Documents in a Batch
      const batch = writeBatch(firestore);
      
      // Central User Document
      const userRef = doc(firestore, 'users', user.uid);
      const [firstName, ...lastNameParts] = data.ownerName.split(' ');
      const lastName = lastNameParts.join(' ');
      const centralUserData = {
          uid: user.uid,
          role: "vendor",
          active: true,
          firstName: firstName,
          lastName: lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
      };
      batch.set(userRef, centralUserData);
      
       // Wallet Document
      const walletRef = doc(firestore, 'wallets', user.uid);
      const walletData = {
          uid: user.uid,
          role: "vendor",
          balance: 0,
          currency: "XAF",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      };
      batch.set(walletRef, walletData);


      // Vendor-specific Document
      const vendorRef = doc(firestore, 'vendors', user.uid);
      const vendorData = {
        id: user.uid,
        name: data.vendorName,
        address: data.address,
        ownerId: user.uid,
        email: data.email,
        phoneNumber: data.phoneNumber,
        status: 'pending_approval',
        isOpen: true,
        isVerified: false,
        cuisine: [],
        description: "",
        slogan: "",
        operatingHours: {},
        createdAt: serverTimestamp(),
      };
      batch.set(vendorRef, vendorData);
      
      // Create placeholder documents in subcollections to ensure they exist
      const initData = { init: true, createdAt: serverTimestamp() };
      const payoutInitData = { init: true, requestDate: serverTimestamp(), amount: 0, status: 'Completed' };
      batch.set(doc(collection(vendorRef, 'food_orders')), initData);
      batch.set(doc(collection(vendorRef, 'transactions')), initData);
      batch.set(doc(collection(vendorRef, 'payouts')), payoutInitData);
      batch.set(doc(collection(vendorRef, 'reviews')), initData);
      batch.set(doc(collection(vendorRef, 'menu')), initData);

      await batch.commit();
      
      toast({
        title: 'Registration Successful!',
        description: "Your business has been registered. Redirecting to your dashboard.",
      });

      router.push('/vendor/dashboard');

    } catch (error: any) {
      console.error("Vendor registration failed:", error);
      toast({
        variant: 'destructive',
        title: 'Registration Failed',
        description: error.message || 'An unexpected error occurred.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary p-4">
      <Link href="/" className="absolute top-4 left-4 flex items-center gap-2 text-foreground">
        <ArrowLeft />
        <span>Back to Home</span>
      </Link>
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Become a Vendor Partner</CardTitle>
          <CardDescription>Join our platform and reach more customers.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="ownerName" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Owner's Full Name</FormLabel>
                    <FormControl><Input placeholder="John Doe" {...field} disabled={loading} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}/>
                <FormField control={form.control} name="vendorName" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Business Name</FormLabel>
                    <FormControl><Input placeholder="My Restaurant" {...field} disabled={loading} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}/>
              </div>
              <FormField control={form.control} name="address" render={({ field }) => (
                <FormItem>
                  <FormLabel>Business Address</FormLabel>
                  <FormControl><Input placeholder="123 Main St, Douala" {...field} disabled={loading} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
               <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                <FormItem>
                  <FormLabel>Business Phone Number</FormLabel>
                  <FormControl><Input placeholder="+237 6XX XXX XXX" type="tel" {...field} disabled={loading} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel>Business Email</FormLabel>
                  <FormControl><Input placeholder="contact@myrestaurant.com" type="email" {...field} disabled={loading} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
              <FormField control={form.control} name="password" render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl><Input type="password" placeholder="••••••••" {...field} disabled={loading} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}/>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Registering...' : 'Register Business'}
              </Button>
            </form>
          </Form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Already a partner?{' '}
            <Link href="/vendor/login" className="text-primary hover:underline">
              Log in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
