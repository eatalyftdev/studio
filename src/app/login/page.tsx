'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { signInWithEmailAndPassword, User, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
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

    try {
        const userDocRef = doc(firestore, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            const role = userData.role || 'user';

            switch (role) {
                case 'admin':
                    router.replace('/admin/dashboard');
                    break;
                case 'dispatch':
                    router.replace('/dispatch/dashboard');
                    break;
                case 'driver':
                    router.replace('/driver/dashboard');
                    break;
                case 'agent':
                    router.replace('/agent/dashboard');
                    break;
                case 'vendor':
                    router.replace('/vendor/dashboard');
                    break;
                case 'handyman':
                    router.replace('/handyman/dashboard');
                    break;
                case 'nanny':
                    router.replace('/nanny/dashboard');
                    break;
                case 'hotel_manager':
                    router.replace('/hotel/dashboard');
                    break;
                case 'agency_manager':
                case 'sub_agent':
                    router.replace('/agency/dashboard');
                    break;
                default:
                    if (!user.emailVerified && user.providerData.some(p => p.providerId === 'password')) {
                        router.replace('/verify-email');
                    } else {
                        router.replace('/dashboard');
                    }
            }
        } else {
            router.replace('/dashboard');
        }
    } catch (error: any) {
        console.error("Redirection logic failed:", error);
        router.replace('/dashboard');
    }
  };

  const handleGoogleSignIn = async () => {
    if (!auth || !firestore) return;
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Check if profile exists
      const userDocRef = doc(firestore, 'users', user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (!userDocSnap.exists()) {
        // Initialize Identity & Wallet for first-time social login
        const batch = writeBatch(firestore);
        
        const [firstName = 'Google', ...lastNameParts] = (user.displayName || '').split(' ');
        const lastName = lastNameParts.join(' ') || 'User';

        batch.set(userDocRef, {
          id: user.uid,
          uid: user.uid,
          role: "user",
          firstName,
          lastName,
          email: user.email,
          phoneNumber: user.phoneNumber || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const walletRef = doc(firestore, 'wallets', user.uid);
        batch.set(walletRef, {
            id: user.uid,
            uid: user.uid,
            role: "user",
            balance: 0,
            points: 0,
            currency: "XAF",
            status: "active",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        await batch.commit();
      }

      await handleLoginSuccess(user);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Google Sign-In Failed',
        description: error.message,
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    if (!isUserLoading && currentUser) {
        handleLoginSuccess(currentUser);
    }
  }, [currentUser, isUserLoading]);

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
      handleGoogleSignIn={handleGoogleSignIn}
      title="Welcome Back"
      subtitle="Sign in to your Eatalyft account."
    />
  );
}
