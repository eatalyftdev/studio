'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword, User } from 'firebase/auth';
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { loginV2 } from '@/lib/auth-v2-client';
import { setSessionFromIdToken } from '@/lib/session-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';
import { Mail, Lock, ArrowRight, ShieldCheck, Activity, ShieldAlert, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { useAuthSecurity } from '@/hooks/use-auth-security';
import { isLockedOut } from '@/lib/auth-rate-limiter';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid pilot email.' }),
  password: z.string().min(1, { message: 'Access key is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

export default function DriverLoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [emailForLock, setEmailForLock] = useState('');
  const { isLocked, countdown, verifyRecaptcha, handleLoginSuccess: recordSuccess, handleLoginFailure } = useAuthSecurity({
    identifier: emailForLock,
    onLockout: async () => {
      if (auth) await auth.signOut();
      toast({ variant: 'destructive', title: 'Account Locked', description: 'Too many failed attempts. Please wait 15 minutes.' });
      setTimeout(() => router.replace('/'), 2000);
    },
  });
  
  const { user: currentUser, isUserLoading } = useUser();

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (!isUserLoading && currentUser && firestore) {
      (async () => {
        try {
          const token = await currentUser.getIdToken();
          await setSessionFromIdToken(token);
          const snap = await getDoc(doc(firestore, 'drivers', currentUser.uid));
          if (snap.exists()) router.replace('/driver/dashboard');
        } catch {}
      })();
    }
  }, [currentUser, isUserLoading, firestore, router]);

  const handleLoginSuccess = async (user: User) => {
    if (!firestore) return;
    try { await setSessionFromIdToken(await user.getIdToken()); } catch {}

    const driverDocRef = doc(firestore, 'drivers', user.uid);
    const driverDocSnap = await getDoc(driverDocRef);
    if (driverDocSnap.exists()) {
      // AUTO ONLINE ON LOGIN
      await updateDoc(driverDocRef, {
          isOnline: true,
          availability: 'available',
          updatedAt: serverTimestamp()
      });
      router.replace('/driver/dashboard');
      return;
    }
    
    toast({
        variant: 'destructive',
        title: 'Access Denied',
        description: 'Identity not found in the pilot registry.',
    });
    if (auth) {
        await auth.signOut();
    }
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
    const captchaOk = await verifyRecaptcha('driver_login');
    if (!captchaOk) {
      toast({ variant: 'destructive', title: 'Security Check Failed', description: 'Bot detection triggered.' });
      return;
    }
    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Auth Error', description: 'Terminal connection failed.' });
      setLoading(false);
      return;
    }
    try {
      localStorage.setItem('eatalyft_remember_me', rememberMe ? '1' : '0');
      const userCredential = await signInWithEmailAndPassword(auth, email, data.password);
      recordSuccess(email);
      loginV2(email, data.password, 'driver').catch(() => {});
      await handleLoginSuccess(userCredential.user);
    } catch (error) {
      const result = handleLoginFailure(email);
      if (result.locked) return;
      toast({
        variant: 'destructive',
        title: 'Authentication Failure',
        description: result.attemptsLeft > 0 ? `${(error as Error).message} — ${result.attemptsLeft} attempt${result.attemptsLeft !== 1 ? 's' : ''} remaining.` : (error as Error).message,
      });
    } finally {
      setLoading(false);
    }
  };

  if (isUserLoading) return <LoadingSpinner />;

  const loginFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      {isLocked && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive">
          <ShieldAlert className="size-5 shrink-0" />
          <div>
            <p className="text-xs font-black uppercase tracking-widest">Account Temporarily Locked</p>
            <p className="text-xs mt-0.5 font-medium opacity-80 flex items-center gap-1">
              <Clock className="size-3" /> Try again in {countdown}
            </p>
          </div>
        </div>
      )}
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Pilot Terminal ID</FormLabel>
              <FormControl>
                <div className="relative group">
                    <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="pilot@eatalyft.cm" {...field} />
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                </div>
              </FormControl>
              <FormMessage className="text-[10px] font-bold uppercase" />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <div className="flex justify-between items-center ml-1">
                <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Access Key</FormLabel>
                <Link href="/forgot-password" title="Recover Access" className="text-[10px] text-primary font-black uppercase tracking-widest hover:underline">Forgot?</Link>
              </div>
              <FormControl>
                 <div className="relative group">
                    <Input className="h-14 lg:h-16 pl-12 pr-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowPassword(!showPassword)}>
                        <ArrowRight className={cn("size-5 transition-transform", showPassword && "rotate-180")} />
                    </button>
                </div>
              </FormControl>
              <FormMessage className="text-[10px] font-bold uppercase" />
            </FormItem>
          )}
        />

        <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex items-start gap-4">
            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 shadow-sm border border-primary/10">
                <ShieldCheck size={20} />
            </div>
            <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest">
                Secure pilot handshake initialized. Authorization required for mission manifest access. All session data is end-to-end encrypted.
            </p>
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer group">
          <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} className="size-4 rounded accent-primary cursor-pointer" />
          <span className="text-[10px] font-bold text-muted-foreground group-hover:text-foreground transition-colors uppercase tracking-widest">Remember me for 30 days</span>
        </label>

        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 rounded-2xl shadow-2xl shadow-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-3 group relative overflow-hidden" disabled={loading}>
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <Activity className={cn("size-5 relative z-10", loading && "animate-pulse")} />
             <span className="relative z-10 tracking-[0.2em]">{loading ? 'AUTHORIZING...' : 'OPEN PILOT TERMINAL'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5 relative z-10"/>
        </Button>
    </form>
  )

  return (
    <AuthForm
      form={form}
      activeTab="login"
      formFields={loginFormFields}
      loading={loading}
      title="Pilot Access"
      subtitle="Synchronize with the national mobility grid."
      heroTitle="PILOT COMMAND"
      heroSubtitle="Horizon Fleet Intelligence"
      loginUrl="/driver/login"
      signupUrl="/signup/driver"
    />
  );
}
