'use client';

import { Suspense, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { setSessionFromIdToken } from '@/lib/session-client';
import { useRedirectIfAuth } from '@/hooks/use-redirect-if-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';
import { Mail, Lock, ArrowRight, Building, ShieldAlert, Clock } from 'lucide-react';
import { useAuthSecurity } from '@/hooks/use-auth-security';
import { isLockedOut } from '@/lib/auth-rate-limiter';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

function AgencyLoginInner() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [emailForLock, setEmailForLock] = useState('');
  const { isChecking } = useRedirectIfAuth();
  const { isLocked, countdown, verifyRecaptcha, handleLoginSuccess: recordSuccess, handleLoginFailure } = useAuthSecurity({
    identifier: emailForLock,
    onLockout: async () => {
      if (auth) await auth.signOut();
      toast({ variant: 'destructive', title: 'Account Locked', description: 'Too many failed attempts. Please wait 15 minutes.' });
      setTimeout(() => router.replace('/'), 2000);
    },
  });

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', password: '' },
  });

  const handleLoginSuccess = async (user: User) => {
    if (!firestore) return;
    try { await setSessionFromIdToken(await user.getIdToken()); } catch {}

    const userRef = doc(firestore, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const role = userSnap.data().role as string;
      if (role === 'sub_agent') {
        router.replace('/station/dashboard');
        return;
      }
      if (role === 'agency_manager') {
        router.replace('/agency/dashboard');
        return;
      }
    }

    const agencyRef = doc(firestore, 'agencies', user.uid);
    const agencySnap = await getDoc(agencyRef);
    if (agencySnap.exists()) {
      router.replace('/agency/dashboard');
      return;
    }

    toast({ variant: 'destructive', title: 'Access Denied', description: 'No agency or station account found for this email.' });
    if (auth) await auth.signOut();
  };

  const onSubmit = async (data: UserFormValue) => {
    const email = data.email.toLowerCase().trim();
    setEmailForLock(email);
    const lockStatus = isLockedOut(email);
    if (lockStatus.locked) {
      const mins = Math.ceil(lockStatus.remainingMs / 60000);
      toast({ variant: 'destructive', title: 'Account Locked', description: `Too many failed attempts. Try again in ${mins} minute${mins !== 1 ? 's' : ''}.` });
      return;
    }
    const captchaOk = await verifyRecaptcha('agency_login');
    if (!captchaOk) {
      toast({ variant: 'destructive', title: 'Security Check Failed', description: 'Bot detection triggered.' });
      return;
    }
    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Error', description: 'Auth not initialized.' });
      setLoading(false);
      return;
    }
    try {
      localStorage.setItem('eatalyft_remember_me', rememberMe ? '1' : '0');
      const userCredential = await signInWithEmailAndPassword(auth, email, data.password);
      recordSuccess(email);
      await handleLoginSuccess(userCredential.user);
    } catch (error) {
      const result = handleLoginFailure(email);
      if (result.locked) return;
      toast({ variant: 'destructive', title: 'Login Failed', description: result.attemptsLeft > 0 ? `${(error as Error).message} — ${result.attemptsLeft} attempt${result.attemptsLeft !== 1 ? 's' : ''} remaining.` : (error as Error).message });
    } finally {
      setLoading(false);
    }
  };

  if (isChecking) return <LoadingSpinner />;

  const loginFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
      {isLocked && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive">
          <ShieldAlert className="size-5 shrink-0" />
          <div>
            <p className="text-xs font-black uppercase tracking-widest">Account Temporarily Locked</p>
            <p className="text-xs mt-0.5 font-medium opacity-80 flex items-center gap-1"><Clock className="size-3" /> Try again in {countdown}</p>
          </div>
        </div>
      )}
      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Agency Email</FormLabel>
            <FormControl>
              <div className="relative group">
                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="fleet@agency.cm" {...field} />
                <Building className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
                <Input className="h-14 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                  <ArrowRight className={cn('size-5 transition-transform', showPassword && 'rotate-180')} />
                </button>
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <label className="flex items-center gap-2.5 cursor-pointer group">
        <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} className="size-4 rounded accent-primary cursor-pointer" />
        <span className="text-xs font-bold text-muted-foreground group-hover:text-foreground transition-colors">Remember me for 30 days</span>
      </label>
      <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-14 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
        <span>{loading ? 'AUTHORIZING...' : 'UNLOCK PANEL'}</span>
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
      title="Agency Panel"
      subtitle="Manage your transport fleet and ticketing."
      heroTitle="E-TRAVEY AGENCY"
      heroSubtitle="Integrated Fleet Management"
      loginUrl="/signup/agency/login"
      signupUrl="/signup/agency"
    />
  );
}

export default function AgencyLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <AgencyLoginInner />
    </Suspense>
  );
}
