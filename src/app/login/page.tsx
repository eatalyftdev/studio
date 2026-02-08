'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, FacebookAuthProvider, OAuthProvider, User } from 'firebase/auth';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { AuthForm } from '@/components/auth-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Mail, ArrowRight, Lock } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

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

  const { user: currentUser, isUserLoading } = useUser();

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const handleLoginSuccess = async (user: User) => {
    if (!firestore) return;

    // Check for admin role
    const adminDoc = await getDoc(doc(firestore, 'admins', user.uid));
    if (adminDoc.exists()) {
        router.replace('/admin/dashboard');
        return;
    }

    // Check for driver role
    const driverDoc = await getDoc(doc(firestore, 'drivers', user.uid));
    if (driverDoc.exists()) {
        router.replace('/driver/dashboard');
        return;
    }

    // Check for agent role
    const agentDoc = await getDoc(doc(firestore, 'agents', user.uid));
    if (agentDoc.exists()) {
        router.replace('/agent/dashboard');
        return;
    }

    // Check for vendor role
    const vendorDoc = await getDoc(doc(firestore, 'vendors', user.uid));
    if (vendorDoc.exists()) {
        router.replace('/vendor/dashboard');
        return;
    }

    // Check for agency role
    const agencyDoc = await getDoc(doc(firestore, 'agencies', user.uid));
    if (agencyDoc.exists()) {
        router.replace('/agency/dashboard');
        return;
    }
    
    // Check users collection for role backup (especially sub_agent)
    const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
    if (userDocSnap.exists()) {
        const role = userDocSnap.data().role;
        if (role === 'agency_manager' || role === 'sub_agent') {
            router.replace('/agency/dashboard');
            return;
        }
    }
    
    // Fallback to email verification check for standard users
    if (!user.providerData.some(p => p.providerId !== 'password') && !user.emailVerified) {
        router.replace('/verify-email');
        return;
    }

    router.replace('/dashboard');
  };

  useEffect(() => {
    if (!isUserLoading && currentUser) {
        handleLoginSuccess(currentUser);
    }
  }, [currentUser, isUserLoading]);


  const saveUserToFirestore = async (user: any) => {
    if (!firestore) return;
    const userRef = doc(firestore, 'users', user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      const [firstName, ...lastNameParts] = user.displayName?.split(' ') || ['', ''];
      const lastName = lastNameParts.join(' ');
      
      const batch = writeBatch(firestore);
      
      const userData = {
        uid: user.uid,
        role: "user",
        active: true,
        firstName: firstName,
        lastName: lastName,
        email: user.email,
        phoneNumber: user.phoneNumber || '',
        createdAt: serverTimestamp(),
      };
      batch.set(userRef, userData);

      const walletRef = doc(firestore, 'wallets', user.uid);
      const walletData = {
        uid: user.uid,
        role: "user",
        balance: 0,
        currency: "XAF",
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(walletRef, walletData);

      await batch.commit();
    }
  };

  const onSubmit = async (data: UserFormValue) => {
    setLoading(true);
    if (!auth) {
        toast({ variant: 'destructive', title: 'Auth Error', description: 'Service unavailable.' });
        setLoading(false);
        return;
    }
    try {
      await signInWithEmailAndPassword(auth, data.email, data.password);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };
  
  const handleSocialSignIn = async (provider: GoogleAuthProvider | FacebookAuthProvider | OAuthProvider) => {
    if (!auth || !firestore) return;
    try {
      const result = await signInWithPopup(auth, provider);
      await saveUserToFirestore(result.user);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Sign-In Failed', description: error.message });
    }
  };

  const handleGoogleSignIn = () => handleSocialSignIn(new GoogleAuthProvider());
  const handleAppleSignIn = () => handleSocialSignIn(new OAuthProvider('apple.com'));
  const handleFacebookSignIn = () => handleSocialSignIn(new FacebookAuthProvider());

  const loginFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 lg:space-y-5">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Email</FormLabel>
              <FormControl>
                <div className="relative group">
                    <Input className="h-12 lg:h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="name@example.com" {...field} />
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
            <FormItem>
              <div className="flex justify-between items-center ml-1">
                <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Password</FormLabel>
                <Link href="/forgot-password" title="Recover Password" className="text-xs text-primary font-bold hover:underline">Forgot?</Link>
              </div>
              <FormControl>
                 <div className="relative group">
                    <Input className="h-12 lg:h-14 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                        <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                    </button>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-12 lg:h-14 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
             <span>{loading ? 'ACCESSING...' : 'SIGN IN'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5"/>
        </Button>
    </form>
  )

  return (
    <AuthForm
      form={form}
      activeTab="login"
      formFields={loginFormFields}
      loading={loading}
      googleLoading={googleLoading}
      appleLoading={appleLoading}
      facebookLoading={facebookLoading}
      handleGoogleSignIn={handleGoogleSignIn}
      handleAppleSignIn={handleAppleSignIn}
      handleFacebookSignIn={handleFacebookSignIn}
      title="Welcome Back"
      subtitle="Sign in to your Eatalyft account."
    />
  );
}
