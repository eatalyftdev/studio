'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { User, Phone, Mail, Lock, ArrowRight, ShieldCheck, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
});

type DispatchFormValue = z.infer<typeof formSchema>;

export default function DispatchSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<DispatchFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { fullName: '', email: '', phoneNumber: '', password: '' },
  });

  const onSubmit = async (data: DispatchFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Network Error', description: 'Gateway connection failed.' });
      setLoading(false);
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      const [firstName, ...lastNameParts] = data.fullName.split(' ');
      const lastName = lastNameParts.join(' ');
      await updateProfile(user, { displayName: data.fullName });

      const batch = writeBatch(firestore);
      const userRef = doc(firestore, 'users', user.uid);
      batch.set(userRef, {
          uid: user.uid,
          id: user.uid,
          role: "dispatch",
          active: true,
          firstName,
          lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
      });
      
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          id: user.uid,
          role: "dispatch",
          balance: 0,
          points: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Dispatch Node Initialized 🧠', description: "Authorization confirmed. Welcome to mission control." });
      router.push('/dispatch/dashboard');

    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <div className="space-y-6">
        <FormField
            control={form.control}
            name="fullName"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Legal Full Name</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="John Doe" {...field} />
                            <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Operational Mobile</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="+237..." type="tel" {...field} />
                            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />
        <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Corporate Email</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="agent@eatalyft.cm" type="email" {...field} />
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
                    <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Access Key</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 pr-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" type={showPassword ? 'text' : 'password'} {...field} />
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

        <div className="p-6 rounded-[2rem] bg-primary/5 border border-primary/10 flex items-start gap-4">
            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 shadow-sm">
                <ShieldCheck size={20} />
            </div>
            <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-widest">
                By joining, you agree to the Eatalyft Operational Manifest and Data Security core.
            </p>
        </div>

        <Button onClick={form.handleSubmit(onSubmit)} className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 lg:h-20 rounded-3xl shadow-2xl active:scale-[0.98] transition-all flex items-center justify-center gap-3 mt-4 relative overflow-hidden group" disabled={loading}>
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <Activity className={cn("size-6 relative z-10", loading && "animate-pulse")} />
             <span className="relative z-10 tracking-[0.2em]">{loading ? 'SYNCHRONIZING...' : 'JOIN MISSION CONTROL'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5 relative z-10"/>
        </Button>
    </div>
  );

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupFormFields}
      loading={loading}
      googleLoading={false}
      handleGoogleSignIn={() => {}}
      title="Fleet Authorization"
      subtitle="Join the Eatalyft administrative fleet."
      heroTitle="DISPATCH PRO"
      heroSubtitle="Logistics Operations Core"
      loginUrl="/login/dispatch"
      signupUrl="/signup/dispatch"
    />
  );
}