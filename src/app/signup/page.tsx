
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile, GoogleAuthProvider, signInWithPopup, sendEmailVerification, FacebookAuthProvider, OAuthProvider, User } from 'firebase/auth';
import { doc, setDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { AuthForm } from '@/components/auth-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ArrowRight, Mail, User as UserIcon, Phone } from 'lucide-react';

const formSchema = z
  .object({
    firstName: z.string().min(1, 'First name is required'),
    lastName: z.string().min(1, 'Last name is required'),
    email: z.string().email({ message: 'Please enter a valid email.' }),
    phoneNumber: z.string().min(1, 'Phone number is required'),
    password: z.string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter.')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
      .regex(/[0-9]/, 'Password must contain at least one number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

type UserFormValue = z.infer<typeof formSchema>;

export default function SignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [facebookLoading, setFacebookLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phoneNumber: '',
      password: '',
      confirmPassword: '',
    }
  });

  const saveUserToFirestore = async (user: User, additionalData: { [key: string]: any } = {}) => {
    if (!firestore) return;
    
    const batch = writeBatch(firestore);

    // 1. Create the main user document
    const userRef = doc(firestore, 'users', user.uid);
    const [firstName, ...lastNameParts] = user.displayName?.split(' ') || ['', ''];
    const lastName = lastNameParts.join(' ');
    
    const userData = {
      id: user.uid,
      firstName: additionalData.firstName || firstName || '',
      lastName: additionalData.lastName || lastName || '',
      email: user.email,
      phoneNumber: additionalData.phoneNumber || user.phoneNumber || '',
      walletBalance: 0,
      points: 0,
      createdAt: serverTimestamp(),
    };
    batch.set(userRef, userData, { merge: true });

    // 2. Create placeholder documents in subcollections to initialize them
    const ridesRef = doc(collection(userRef, 'rides'), '_init');
    const foodOrdersRef = doc(collection(userRef, 'food_orders'), '_init');
    const busBookingsRef = doc(collection(userRef, 'bus_bookings'), '_init');
    const transactionsRef = doc(collection(userRef, 'transactions'), '_init');
    
    const initData = { init: true, createdAt: serverTimestamp() };
    batch.set(ridesRef, initData);
    batch.set(foodOrdersRef, initData);
    batch.set(busBookingsRef, initData);
    batch.set(transactionsRef, initData);

    // 3. Commit the batch
    await batch.commit();
  };

  const onSubmit = async (data: UserFormValue) => {
    setLoading(true);
    if (!auth) return;
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;

      if (user) {
        await updateProfile(user, {
          displayName: `${data.firstName} ${data.lastName}`,
        });

        await sendEmailVerification(user);

        await saveUserToFirestore(user, { firstName: data.firstName, lastName: data.lastName, phoneNumber: data.phoneNumber });
        
        router.push('/verify-email');
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Signup Failed',
        description: error.message || 'An unexpected error occurred. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSocialSignIn = async (provider: GoogleAuthProvider | FacebookAuthProvider | OAuthProvider) => {
    if (!auth) return;
    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      await saveUserToFirestore(user);
      
      // Social providers usually give verified emails. We can trust them and proceed.
      // This avoids sending users to the verify-email page unnecessarily.
      router.push('/dashboard');

    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Sign-In Failed',
        description: error.message || 'Could not sign in. Please try again.',
      });
    }
  };
  
  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    await handleSocialSignIn(new GoogleAuthProvider());
    setGoogleLoading(false);
  };
  
  const handleAppleSignIn = async () => {
    setAppleLoading(true);
    await handleSocialSignIn(new OAuthProvider('apple.com'));
    setAppleLoading(false);
  };

  const handleFacebookSignIn = async () => {
    setFacebookLoading(true);
    await handleSocialSignIn(new FacebookAuthProvider());
    setFacebookLoading(false);
  };

   const signupForm = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
             <FormField
                control={form.control}
                name="firstName"
                render={({ field }) => (
                    <FormItem className="flex flex-col gap-1.5">
                    <FormLabel className="text-sm font-medium text-muted-foreground ml-1">First Name</FormLabel>
                    <FormControl>
                        <div className="flex w-full items-center rounded-lg bg-input border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                            <Input className="w-full bg-transparent border-none text-white placeholder-muted-foreground/50 p-4 focus:ring-0 text-base" placeholder="John" {...field} />
                             <div className="pr-4 text-muted-foreground"><UserIcon /></div>
                        </div>
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
            <FormField
                control={form.control}
                name="lastName"
                render={({ field }) => (
                    <FormItem className="flex flex-col gap-1.5">
                    <FormLabel className="text-sm font-medium text-muted-foreground ml-1">Last Name</FormLabel>
                    <FormControl>
                        <div className="flex w-full items-center rounded-lg bg-input border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                            <Input className="w-full bg-transparent border-none text-white placeholder-muted-foreground/50 p-4 focus:ring-0 text-base" placeholder="Doe" {...field} />
                             <div className="pr-4 text-muted-foreground"><UserIcon /></div>
                        </div>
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
            <FormItem className="flex flex-col gap-1.5">
              <FormLabel className="text-sm font-medium text-muted-foreground ml-1">Email</FormLabel>
              <FormControl>
                <div className="flex w-full items-center rounded-lg bg-input border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                    <Input className="w-full bg-transparent border-none text-white placeholder-muted-foreground/50 p-4 focus:ring-0 text-base" placeholder="Enter your email" {...field} />
                    <div className="pr-4 text-muted-foreground"><Mail /></div>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phoneNumber"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-1.5">
              <FormLabel className="text-sm font-medium text-muted-foreground ml-1">Phone Number</FormLabel>
              <FormControl>
                <div className="flex w-full items-center rounded-lg bg-input border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                    <Input className="w-full bg-transparent border-none text-white placeholder-muted-foreground/50 p-4 focus:ring-0 text-base" placeholder="Your phone number" {...field} />
                    <div className="pr-4 text-muted-foreground"><Phone /></div>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-1.5">
              <FormLabel className="text-sm font-medium text-muted-foreground ml-1">Password</FormLabel>
              <FormControl>
                 <div className="flex w-full items-center rounded-lg bg-input border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                    <Input className="w-full bg-transparent border-none text-white placeholder-muted-foreground/50 p-4 focus:ring-0 text-base" placeholder="Create a password" type={showPassword ? 'text' : 'password'} {...field} />
                    <div className="pr-4 text-muted-foreground cursor-pointer hover:text-white transition-colors" onClick={() => setShowPassword(!showPassword)}>
                         <ArrowRight />
                    </div>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-1.5">
              <FormLabel className="text-sm font-medium text-muted-foreground ml-1">Confirm Password</FormLabel>
              <FormControl>
                 <div className="flex w-full items-center rounded-lg bg-input border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                    <Input className="w-full bg-transparent border-none text-white placeholder-muted-foreground/50 p-4 focus:ring-0 text-base" placeholder="Confirm your password" type={showConfirmPassword ? 'text' : 'password'} {...field} />
                    <div className="pr-4 text-muted-foreground cursor-pointer hover:text-white transition-colors" onClick={() => setShowConfirmPassword(!showConfirmPassword)}>
                         <ArrowRight />
                    </div>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-bold py-4 h-auto rounded-lg shadow-lg shadow-red-900/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading || googleLoading || appleLoading || facebookLoading}>
             <span className="tracking-wide">{loading ? 'CREATING...' : 'CREATE ACCOUNT'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform text-lg"/>
        </Button>
    </form>
  )

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupForm}
      loading={loading}
      googleLoading={googleLoading}
      appleLoading={appleLoading}
      facebookLoading={facebookLoading}
      handleGoogleSignIn={handleGoogleSignIn}
      handleAppleSignIn={handleAppleSignIn}
      handleFacebookSignIn={handleFacebookSignIn}
    />
  );
}
