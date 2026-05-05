'use client';

import { Suspense, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { setSessionFromIdToken } from '@/lib/session-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';
import { Mail, Lock, ArrowRight, ShieldCheck, Calculator, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { useAuthSecurity } from '@/hooks/use-auth-security';

const formSchema = z.object({
  email: z.string().email({ message: 'Valid accounting terminal ID required.' }),
  password: z.string().min(1, { message: 'Access key is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

function AccountantLoginInner() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const { user: currentUser, isUserLoading } = useUser();

  const { isLocked, countdown, verifyRecaptcha, handleLoginSuccess: recordSuccess, handleLoginFailure } = useAuthSecurity({
    identifier: 'ledger-login',
    onLockout: () => toast({ variant: 'destructive', title: 'Ledger Node Locked', description: 'Excessive authentication failures detected. Node suspended for 15 minutes.' }),
  });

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
          const snap = await getDoc(doc(firestore, 'users', currentUser.uid));
          if (snap.exists()) {
            const role = snap.data().role;
            if (role === 'accountant' || role === 'admin' || role === 'super_admin') {
              router.replace('/ledger/dashboard');
            }
          }
        } catch {}
      })();
    }
  }, [currentUser, isUserLoading, firestore, router]);

  const handleLoginSuccess = async (user: User) => {
    if (!firestore) return;
    try { await setSessionFromIdToken(await user.getIdToken()); } catch {}
    const userSnap = await getDoc(doc(firestore, 'users', user.uid));
    if (userSnap.exists()) {
      const role = userSnap.data().role;
      if (role === 'accountant' || role === 'admin' || role === 'super_admin') {
        recordSuccess(user.email || 'ledger-login');
        router.replace('/ledger/dashboard');
        return;
      }
    }
    toast({ variant: 'destructive', title: 'Access Denied', description: 'Unauthorized personnel. Identity node rejected.' });
    if (auth) await auth.signOut();
  };

  const onSubmit = async (data: UserFormValue) => {
    if (isLocked) return;
    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Network Error', description: 'Terminal connection failed.' });
      setLoading(false);
      return;
    }

    const recaptchaOk = await verifyRecaptcha('ledger_login');
    if (!recaptchaOk) {
      toast({ variant: 'destructive', title: 'Security Check Failed', description: 'Automated request detected. Please retry.' });
      setLoading(false);
      return;
    }

    try {
      localStorage.setItem('eatalyft_remember_me', rememberMe ? '1' : '0');
      const cred = await signInWithEmailAndPassword(auth, data.email, data.password);
      await handleLoginSuccess(cred.user);
    } catch (error) {
      const result = handleLoginFailure(data.email);
      const desc = result.locked
        ? 'Ledger node locked for 15 minutes due to excessive failures.'
        : `Authentication failed. ${result.attemptsLeft} attempt${result.attemptsLeft !== 1 ? 's' : ''} remaining.`;
      toast({ variant: 'destructive', title: 'Authentication Failure', description: desc });
    } finally {
      setLoading(false);
    }
  };

  if (isUserLoading) return <LoadingSpinner />;

  const loginFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      {isLocked && (
        <div className="p-4 rounded-2xl bg-destructive/10 border border-destructive/20 flex items-center gap-3 animate-in slide-in-from-top-2">
          <AlertTriangle size={18} className="text-destructive shrink-0" />
          <p className="text-[11px] font-black uppercase tracking-widest text-destructive">
            Ledger node locked · Retry in {countdown}
          </p>
        </div>
      )}
      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Accountant Terminal ID</FormLabel>
            <FormControl>
              <div className="relative group">
                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="ledger@eatalyft.cm" disabled={isLocked || loading} {...field} />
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
              <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Master Access Key</FormLabel>
              <Link href="/forgot-password" className="text-[10px] text-primary font-black uppercase tracking-widest hover:underline">Forgot?</Link>
            </div>
            <FormControl>
              <div className="relative group">
                <Input className="h-14 lg:h-16 pl-12 pr-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" type={showPassword ? 'text' : 'password'} disabled={isLocked || loading} {...field} />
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
      <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex items-start gap-4">
        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 shadow-sm">
          <ShieldCheck size={20} />
        </div>
        <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest">
          Financial handshake initialized. Authorized personnel only. All audit activity is recorded in the global system ledger.
        </p>
      </div>
      <label className="flex items-center gap-2.5 cursor-pointer group">
        <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} className="size-4 rounded accent-primary cursor-pointer" />
        <span className="text-[10px] font-bold text-muted-foreground group-hover:text-foreground transition-colors uppercase tracking-widest">Remember me for 30 days</span>
      </label>
      <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 lg:h-20 rounded-3xl shadow-2xl active:scale-[0.98] transition-all flex items-center justify-center gap-3 group" disabled={loading || isLocked}>
        <Calculator className="size-5" />
        <span className="uppercase tracking-[0.2em]">{loading ? 'SYNCING LEDGER...' : isLocked ? `LOCKED · ${countdown}` : 'OPEN LEDGER HUB'}</span>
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
      title="Accounting Access"
      subtitle="Enter the financial finality node."
      heroTitle="GLOBAL LEDGER"
      heroSubtitle="Precision Financial Oversight"
      loginUrl="/ledger/account/login"
    />
  );
}

export default function AccountantLoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <AccountantLoginInner />
    </Suspense>
  );
}
