'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { signInWithEmailAndPassword, User } from 'firebase/auth';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { useAdmin, writeSessionCache } from '@/hooks/use-admin';
import LoadingSpinner from '@/components/loading-spinner';
import { doc, getDoc } from 'firebase/firestore';
import { AuthForm } from '@/components/auth-form';
import { Mail, Lock, ArrowRight, ShieldAlert, Clock } from 'lucide-react';
import { useAuthSecurity } from '@/hooks/use-auth-security';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

export default function AdminLoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Use a ref so the security hook always sees the latest email without a render cycle
  const emailRef = React.useRef('');
  const [emailForLock, setEmailForLock] = useState('');
  const { isLocked, countdown, verifyRecaptcha, handleLoginSuccess: recordSuccess, handleLoginFailure } = useAuthSecurity({
    identifier: emailForLock,
    onLockout: async () => {
      if (auth) await auth.signOut();
      toast({ variant: 'destructive', title: 'Account Locked', description: 'Too many failed attempts. Please wait 15 minutes.' });
    },
  });
  
  const { user, isUserLoading } = useUser();
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });
  
  useEffect(() => {
    if (!isAdminLoading && isAdmin) {
      router.replace('/admin/dashboard');
    }
  }, [isAdmin, isAdminLoading, router]);

  const SUPER_ADMIN_UID = 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2';

  const handleAdminLogin = async (user: User) => {
     if (!firestore) {
         toast({ variant: 'destructive', title: 'Error', description: 'Firestore unavailable.' });
         if (auth) await auth.signOut();
         return;
     }

     // Super admin always gets immediate access
     if (user.uid === SUPER_ADMIN_UID) {
       writeSessionCache(true);
       router.replace('/admin/dashboard');
       return;
     }

     // Use allSettled so a permission-denied on one collection doesn't block the others
     const [adminResult, accountantResult, userResult] = await Promise.allSettled([
       getDoc(doc(firestore, 'admins', user.uid)),
       getDoc(doc(firestore, 'accountants', user.uid)),
       getDoc(doc(firestore, 'users', user.uid)),
     ]);

     const adminExists = adminResult.status === 'fulfilled' && adminResult.value.exists();
     const accountantExists = accountantResult.status === 'fulfilled' && accountantResult.value.exists();
     const userRole =
       userResult.status === 'fulfilled' && userResult.value.exists()
         ? userResult.value.data()?.role ?? ''
         : '';

     const hasAccess =
       adminExists ||
       accountantExists ||
       userRole === 'admin' ||
       userRole === 'accountant';

     if (hasAccess) {
       // Write session cache immediately so the dashboard guard doesn't flash
       writeSessionCache(true);
       router.replace('/admin/dashboard');
     } else {
       if (auth) await auth.signOut();
       toast({
           variant: 'destructive',
           title: 'Permission Denied',
           description: 'This account does not have admin privileges.',
       });
     }
  }

  const onSubmit = async (data: UserFormValue) => {
    const email = data.email.toLowerCase().trim();
    // Update both ref (synchronous) and state (for hook re-render) so
    // the lockout check below always uses the current email value.
    emailRef.current = email;
    setEmailForLock(email);
    const { isLockedOut, formatRemainingTime } = await import('@/lib/auth-rate-limiter');
    const lockStatus = isLockedOut(email);
    if (lockStatus.locked) {
      toast({ variant: 'destructive', title: 'Account Locked', description: `Try again in ${formatRemainingTime(lockStatus.remainingMs)}.` });
      return;
    }
    const captchaOk = await verifyRecaptcha('admin_login');
    if (!captchaOk) {
      toast({ variant: 'destructive', title: 'Security Check Failed', description: 'Bot detection triggered.' });
      return;
    }
    setLoading(true);
    if (!auth) {
        toast({ variant: 'destructive', title: 'Auth Error', description: 'Auth not initialized.' });
        setLoading(false);
        return;
    }
    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, data.password);
      recordSuccess(email);
      await handleAdminLogin(userCredential.user);
    } catch (error: any) {
      const result = handleLoginFailure(email);
      if (result.locked) return;
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: result.attemptsLeft > 0 ? `${error.message} — ${result.attemptsLeft} attempt${result.attemptsLeft !== 1 ? 's' : ''} remaining.` : error.message,
      });
    } finally {
      setLoading(false);
    }
  };
  
  if (isUserLoading || isAdminLoading) {
      return <LoadingSpinner />;
  }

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
              <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Admin Email</FormLabel>
              <FormControl>
                <div className="relative group">
                    <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="admin@eatalyft.cm" {...field} />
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
                <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Master Key</FormLabel>
                <Link href="/forgot-password" title="Recover Access" className="text-xs text-primary font-bold hover:underline">Forgot?</Link>
              </div>
              <FormControl>
                 <div className="relative group">
                    <Input className="h-14 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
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
        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-14 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
             <span>{loading ? 'AUTHORIZING...' : 'UNLOCK DASHBOARD'}</span>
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
      title="Admin Access"
      subtitle="Authorized personnel only."
      heroTitle="CONTROL CENTER"
      heroSubtitle="Ecosystem Intelligence"
      loginUrl="/admin/login"
      signupUrl=""
    />
  );
}
