'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';
import { Mail, Lock, ArrowRight, BedDouble, ShieldCheck, ShieldAlert, Clock } from 'lucide-react';
import { useAuthSecurity } from '@/hooks/use-auth-security';
import { isLockedOut } from '@/lib/auth-rate-limiter';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid business email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

export default function HotelLoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
    if (!isUserLoading && currentUser) {
        if (firestore) {
            getDoc(doc(firestore, 'users', currentUser.uid)).then(snap => {
                if (snap.exists() && snap.data().role === 'hotel_manager') {
                    router.replace('/hotel/dashboard');
                }
            });
        }
    }
  }, [currentUser, isUserLoading, firestore, router]);

  const handleLoginSuccess = async (user: User) => {
    if (!firestore) return;
    
    // Primary Authorization Node
    const userRef = doc(firestore, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
        const userData = userSnap.data();
        if (userData.role === 'hotel_manager') {
            router.replace('/hotel/dashboard');
            return;
        }
    }

    // Secondary Authorization Node (Legacy check)
    const hotelDocRef = doc(firestore, 'hotels', user.uid);
    const hotelSnap = await getDoc(hotelDocRef);
    if (hotelSnap.exists()) {
      router.replace('/hotel/dashboard');
      return;
    }
    
    toast({ variant: 'destructive', title: 'Access Denied', description: 'Not a registered hotel partner.' });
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
    const captchaOk = await verifyRecaptcha('hotel_login');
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

  if (isUserLoading) return <LoadingSpinner />;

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
              <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Business Terminal ID</FormLabel>
              <FormControl>
                <div className="relative group">
                    <Input className="h-14 lg:h-16 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="manager@hotel.cm" {...field} />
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
                <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Master Access Key</FormLabel>
                <Link href="/forgot-password" title="Recover Password" className="text-xs text-primary font-bold hover:underline">Forgot?</Link>
              </div>
              <FormControl>
                 <div className="relative group">
                    <Input className="h-14 lg:h-16 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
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
        
        <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3 mt-4">
            <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
            <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                Secure handshake initialized. Authorization required for hospitality manifest access.
            </p>
        </div>

        <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-14 lg:h-16 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
             <span>{loading ? 'AUTHORIZING...' : 'OPEN HUB'}</span>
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
      title="Hotel Access"
      subtitle="Access the Eatalyft hospitality management node."
      heroTitle="ELITE STAYS"
      heroSubtitle="Strategic Partner Terminal"
      loginUrl="/login/hotel"
      signupUrl="/signup/hotel"
    />
  );
}
