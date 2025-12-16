
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, FacebookAuthProvider, OAuthProvider, User } from 'firebase/auth';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { AuthForm } from '@/components/auth-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Mail, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { ensureWallet } from '@/lib/wallets';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [facebookLoading, setFacebookLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const handleLoginSuccess = async (user: User) => {
    if (!firestore) return;
    
    // Send to verification page if email is not verified
    if (user.email !== 'admin@eatalyft.cm' && !user.emailVerified) {
        router.replace('/verify-email');
        return;
    }

    // Check for role in order: Admin -> Agent -> Vendor -> User
    const adminDocRef = doc(firestore, 'admins', user.uid);
    const adminDocSnap = await getDoc(adminDocRef);
    if (adminDocSnap.exists()) {
      await ensureWallet(firestore, user.uid, 'admin');
      router.replace('/admin/dashboard');
      return;
    }

    const agentDocRef = doc(firestore, 'agents', user.uid);
    const agentDocSnap = await getDoc(agentDocRef);
    if (agentDocSnap.exists()) {
      await ensureWallet(firestore, user.uid, 'agent');
      router.replace('/agent/dashboard');
      return;
    }
    
    const vendorDocRef = doc(firestore, 'vendors', user.uid);
    const vendorDocSnap = await getDoc(vendorDocRef);
    if (vendorDocSnap.exists()) {
      await ensureWallet(firestore, user.uid, 'vendor');
      router.replace('/vendor/dashboard');
      return;
    }

    // Default to standard user dashboard
    await ensureWallet(firestore, user.uid, 'user');
    router.replace('/dashboard');
  };

  const saveUserToFirestore = async (user: any) => {
    if (!firestore) return;
    const userRef = doc(firestore, 'users', user.uid);
    const userSnap = await getDoc(userRef);

    // Only create a new user doc if one doesn't exist
    if (!userSnap.exists()) {
      const [firstName, ...lastNameParts] = user.displayName?.split(' ') || ['', ''];
      const lastName = lastNameParts.join(' ');
      
      const userData = {
        id: user.uid,
        firstName: firstName,
        lastName: lastName,
        email: user.email,
        phoneNumber: user.phoneNumber || '',
        walletBalance: 0,
        paymentHistoryIds: [],
      };
      
      await setDoc(userRef, userData, { merge: true });
    }
  };

  const onSubmit = async (data: UserFormValue) => {
    setLoading(true);
    if (!auth) {
        toast({
            variant: 'destructive',
            title: 'Auth service not available',
            description: 'Please try again later.',
        });
        setLoading(false);
        return;
    }
    try {
      const userCredential = await signInWithEmailAndPassword(auth, data.email, data.password);
      await handleLoginSuccess(userCredential.user);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: error.message || 'An unexpected error occurred. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };
  
  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    if (!auth) return;
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      await saveUserToFirestore(result.user);
      await handleLoginSuccess(result.user);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Google Sign-In Failed',
        description: error.message || 'Could not sign in with Google. Please try again.',
      });
    } finally {
      setGoogleLoading(false);
    }
  };
  
  const handleAppleSignIn = async () => {
    setAppleLoading(true);
    if (!auth) return;
    try {
      const provider = new OAuthProvider('apple.com');
      const result = await signInWithPopup(auth, provider);
      await saveUserToFirestore(result.user);
      await handleLoginSuccess(result.user);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Apple Sign-In Failed',
        description: error.message || 'Could not sign in with Apple. Please try again.',
      });
    } finally {
      setAppleLoading(false);
    }
  };
  
  const handleFacebookSignIn = async () => {
    setFacebookLoading(true);
    if (!auth) return;
    try {
      const provider = new FacebookAuthProvider();
      const result = await signInWithPopup(auth, provider);
      await saveUserToFirestore(result.user);
      await handleLoginSuccess(result.user);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Facebook Sign-In Failed',
        description: error.message || 'Could not sign in with Facebook. Please try again.',
      });
    } finally {
      setFacebookLoading(false);
    }
  };

  const loginForm = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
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
          name="password"
          render={({ field }) => (
            <FormItem className="flex flex-col gap-1.5">
              <FormLabel className="text-sm font-medium text-muted-foreground ml-1">Password</FormLabel>
              <FormControl>
                 <div className="flex w-full items-center rounded-lg bg-input border border-transparent focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/50 transition-all">
                    <Input className="w-full bg-transparent border-none text-white placeholder-muted-foreground/50 p-4 focus:ring-0 text-base" placeholder="Enter password" type={showPassword ? 'text' : 'password'} {...field} />
                    <div className="pr-4 text-muted-foreground cursor-pointer hover:text-white transition-colors" onClick={() => setShowPassword(!showPassword)}>
                        <ArrowRight />
                    </div>
                </div>
              </FormControl>
               <div className="flex justify-end mt-1">
                    <Link href="#" className="text-xs text-muted-foreground hover:text-primary transition-colors">Forgot Password?</Link>
                </div>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-bold py-4 h-auto rounded-lg shadow-lg shadow-red-900/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading || googleLoading || appleLoading || facebookLoading}>
             <span className="tracking-wide">{loading ? 'ACCESSING...' : 'ACCESS PLATFORM'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform text-lg"/>
        </Button>
    </form>
  )

  return (
    <AuthForm
      form={form}
      activeTab="login"
      formFields={loginForm}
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
