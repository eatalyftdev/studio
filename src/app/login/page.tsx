'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword, User, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { loginV2 } from '@/lib/auth-v2-client';
import { setSessionFromIdToken } from '@/lib/session-client';
import { useToast } from '@/hooks/use-toast';
import { AuthForm } from '@/components/auth-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Mail, ArrowRight, Lock, ShieldAlert, Clock } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useAuthSecurity } from '@/hooks/use-auth-security';
import { isLockedOut } from '@/lib/auth-rate-limiter';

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
  const [rememberMe, setRememberMe] = useState(false);
  const [emailForLock, setEmailForLock] = useState('');
  const isRedirectingRef = useRef(false);

  const { user: currentUser, isUserLoading } = useUser();

  const { verifyRecaptcha, handleLoginSuccess: recordSuccess, handleLoginFailure } = useAuthSecurity({
    identifier: emailForLock,
    onLockout: async () => {
      if (auth) await auth.signOut();
      toast({
        variant: 'destructive',
        title: 'Account Temporarily Locked',
        description: 'Too many failed attempts. Please wait 15 minutes before trying again.',
      });
      setTimeout(() => router.replace('/'), 2000);
    },
  });

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', password: '' },
  });

  const redirectByRole = async (user: User) => {
    // Mint session cookie before navigating to prevent middleware race
    try { await setSessionFromIdToken(await user.getIdToken()); } catch {}

    // Route directly to role-based dashboard
    if (!firestore) {
      router.replace('/dashboard');
      return;
    }

    const apex = process.env.NEXT_PUBLIC_APEX_DOMAIN;
    const isProd = Boolean(apex);

    const subdomainUrl = (sub: string, path: string) =>
      isProd ? `https://${sub}.${apex}${path}` : path;

    const go = (path: string) => {
      if (isProd && path.startsWith('https://')) {
        window.location.href = path;
      } else {
        router.replace(path);
      }
    };

    try {
      const userDocSnap = await getDoc(doc(firestore, 'users', user.uid));
      if (userDocSnap.exists()) {
        const role = userDocSnap.data().role || 'user';
        switch (role) {
          case 'admin':
          case 'super_admin':
          case 'superAdmin':     go(subdomainUrl('admin',    '/dashboard')); break;
          case 'dispatch':
          case 'dispatcher':     go(subdomainUrl('dispatch', '/dashboard')); break;
          case 'vendor':         go(subdomainUrl('vendor',   '/dashboard')); break;
          case 'accountant':     go(subdomainUrl('ledger',   '/dashboard')); break;
          case 'agency_manager':
          case 'sub_agent':
          case 'agency':         go(subdomainUrl('agency',   '/dashboard')); break;
          case 'creator':
          case 'influencer':     go(subdomainUrl('creators', '/dashboard')); break;
          case 'driver':         go('/driver/dashboard'); break;
          case 'agent':          go('/agent/dashboard'); break;
          case 'handyman':       go('/handyman/dashboard'); break;
          case 'nanny':          go('/nanny/dashboard'); break;
          case 'hotel_manager':  go('/hotel/dashboard'); break;
          default:               go('/dashboard'); break;
        }
      } else {
        go('/dashboard');
      }
    } catch {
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

      const userDocRef = doc(firestore, 'users', user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (!userDocSnap.exists()) {
        const batch = writeBatch(firestore);
        const [firstName = 'Google', ...lastNameParts] = (user.displayName || '').split(' ');
        const lastName = lastNameParts.join(' ') || 'User';
        batch.set(userDocRef, {
          id: user.uid, uid: user.uid, role: 'user',
          firstName, lastName, email: user.email,
          phoneNumber: user.phoneNumber || '',
          createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        const walletRef = doc(firestore, 'wallets', user.uid);
        batch.set(walletRef, {
          id: user.uid, uid: user.uid, role: 'user',
          balance: 0, points: 0, currency: 'XAF',
          status: 'active', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }

      isRedirectingRef.current = true;
      await redirectByRole(user);
    } catch (error) {
      toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    if (!isUserLoading && currentUser && !isRedirectingRef.current) {
      isRedirectingRef.current = true;
      redirectByRole(currentUser);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, isUserLoading]);

  const onSubmit = async (data: UserFormValue) => {
    const email = data.email.toLowerCase().trim();
    setEmailForLock(email);

    const lockStatus = isLockedOut(email);
    if (lockStatus.locked) {
      const mins = Math.ceil(lockStatus.remainingMs / 60000);
      toast({ variant: 'destructive', title: 'Account Locked', description: `Too many failed attempts. Try again in ${mins} minute${mins !== 1 ? 's' : ''}.` });
      return;
    }

    const captchaOk = await verifyRecaptcha('login');
    if (!captchaOk) {
      toast({ variant: 'destructive', title: 'Security Check Failed', description: 'Bot detection triggered. Please try again.' });
      return;
    }

    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Auth Error', description: 'Service unavailable.' });
      setLoading(false);
      return;
    }
    try {
      localStorage.setItem('eatalyft_remember_me', rememberMe ? '1' : '0');
      const cred = await signInWithEmailAndPassword(auth, email, data.password);
      recordSuccess(email);
      loginV2(email, data.password, 'rider').catch(() => {});
      isRedirectingRef.current = true;
      await redirectByRole(cred.user);
    } catch (error) {
      const result = handleLoginFailure(email);
      if (result.locked) {
        return;
      }
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: result.attemptsLeft > 0
          ? `${(error as Error).message} — ${result.attemptsLeft} attempt${result.attemptsLeft !== 1 ? 's' : ''} remaining.`
          : (error as Error).message,
      });
    } finally {
      setLoading(false);
    }
  };

  const lockStatus = isLockedOut(emailForLock || '');

  const loginFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 lg:space-y-5">
      {lockStatus.locked && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive">
          <ShieldAlert className="size-5 shrink-0" />
          <div>
            <p className="text-xs font-black uppercase tracking-widest">Account Temporarily Locked</p>
            <p className="text-xs mt-0.5 font-medium opacity-80 flex items-center gap-1">
              <Clock className="size-3" /> Try again in {Math.ceil(lockStatus.remainingMs / 60000)} min
            </p>
          </div>
        </div>
      )}
      <FormField control={form.control} name="email" render={({ field }) => (
        <FormItem>
          <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Email</FormLabel>
          <FormControl>
            <div className="relative group">
              <Input className="h-12 lg:h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="name@example.com" autoComplete="email" {...field} disabled={lockStatus.locked} />
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )} />
      <FormField control={form.control} name="password" render={({ field }) => (
        <FormItem>
          <div className="flex justify-between items-center ml-1">
            <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Password</FormLabel>
            <Link href="/forgot-password" className="text-xs text-primary font-bold hover:underline">Forgot?</Link>
          </div>
          <FormControl>
            <div className="relative group">
              <Input className="h-12 lg:h-14 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="••••••••" type={showPassword ? 'text' : 'password'} autoComplete="current-password" {...field} disabled={lockStatus.locked} />
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
              <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                <ArrowRight className={cn('size-5 transition-transform', showPassword && 'rotate-180')} />
              </button>
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )} />
      <label className="flex items-center gap-2.5 cursor-pointer group">
        <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} className="size-4 rounded accent-primary cursor-pointer" />
        <span className="text-xs font-bold text-muted-foreground group-hover:text-foreground transition-colors">Remember me for 30 days</span>
      </label>
      <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-12 lg:h-14 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading || lockStatus.locked}>
        <span>{loading ? 'ACCESSING...' : lockStatus.locked ? 'LOCKED' : 'SIGN IN'}</span>
        <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5" />
      </Button>
    </form>
  );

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
