'use client';

/**
 * @fileOverview Influencer Protocol Onboarding Node.
 * Synchronized with the EataSync Identity and Financial Core.
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { User, Star, Phone, Mail, Lock, ArrowRight, ShieldCheck, Activity, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createInfluencerAction } from '@/app/admin/admin-actions';
import { signInWithEmailAndPassword } from 'firebase/auth';

const formSchema = z.object({
  name: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  phoneNumber: z.string().min(9, 'Valid phone number is required'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[0-9]/, 'Include a number.'),
});

type InfluencerFormValue = z.infer<typeof formSchema>;

export default function InfluencerSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<InfluencerFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: '',
      email: '',
      phoneNumber: '',
      password: '',
    },
  });

  const onSubmit = async (data: InfluencerFormValue) => {
    setLoading(true);
    try {
      // 1. Initialize Protocol via Admin SDK
      const result = await createInfluencerAction(data);
      
      if (result.success) {
          // 2. Automate Handshake Login
          if (auth) {
              await signInWithEmailAndPassword(auth, data.email, data.password);
          }
          toast({ title: 'Protocol Active ⚡', description: "Welcome to the Influencer Hub. Your node is live." });
          router.push('/influencer/dashboard');
      } else {
          throw new Error((result as { error?: string }).error);
      }
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <div className="space-y-6">
        <FormField
            control={form.control}
            name="name"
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Identity Terminal</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="name@influencer.cm" type="email" {...field} />
                                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
                        <FormLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground ml-1">Support Proxy</FormLabel>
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
        </div>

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
                By joining, you agree to the Eatalyft Partner Protocol. You will earn commissions on every mission synchronized via your unique nodes.
            </p>
        </div>

        <Button onClick={form.handleSubmit(onSubmit)} className="w-full bg-primary hover:bg-red-600 text-white font-black text-base h-16 lg:h-20 rounded-3xl shadow-2xl active:scale-[0.98] transition-all flex items-center justify-between px-10 group relative overflow-hidden" disabled={loading}>
             <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
             <div className="flex items-center gap-4 relative z-10">
                {loading ? <Loader2 className="animate-spin size-6" /> : <Activity className="size-6" />}
                <span className="tracking-[0.2em]">{loading ? 'SYNCHRONIZING...' : 'INITIALIZE PARTNER NODE'}</span>
             </div>
             <ArrowRight size={24} className="relative z-10 group-hover:translate-x-1 transition-transform" />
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
      title="Creator Entry"
      subtitle="Monetize your ecosystem influence today."
      heroTitle="CREATOR HUB"
      heroSubtitle="Strategic Yield Registry"
      loginUrl="/login"
      signupUrl="/signup/influencer"
    />
  );
}
