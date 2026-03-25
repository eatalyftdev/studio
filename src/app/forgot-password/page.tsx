'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { sendPasswordResetEmail } from 'firebase/auth';
import { useAuth } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { Mail, ArrowRight, Rocket, ShieldCheck, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email address.' }),
});

type ForgotFormValue = z.infer<typeof formSchema>;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const form = useForm<ForgotFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (data: ForgotFormValue) => {
    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Error', description: 'Authentication service is unavailable.' });
      setLoading(false);
      return;
    }

    try {
      await sendPasswordResetEmail(auth, data.email);
      setIsSent(true);
      toast({
        title: 'Recovery Email Sent',
        description: 'Please check your inbox for instructions to reset your password.',
      });
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Reset Failed',
        description: (error as Error).message || 'Could not send reset email. Please verify your address.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh w-full bg-background font-display overflow-x-hidden">
      {/* Form Side */}
      <div className="flex flex-1 flex-col justify-center px-6 py-12 md:px-12 lg:px-16 xl:px-24 bg-background z-10 overflow-y-auto">
        <div className="w-full max-w-md mx-auto">
          <div className="mb-10 xl:hidden">
             <div className="flex items-center gap-3">
                <div className="size-12 bg-primary rounded-xl flex items-center justify-center shadow-lg">
                    <Rocket className="text-white size-7" />
                </div>
                <div>
                    <h1 className="text-xl font-black tracking-tighter uppercase leading-none">EATALYFT</h1>
                    <p className="text-[10px] font-bold text-primary tracking-[0.2em] uppercase mt-1">Recovery Mode</p>
                </div>
             </div>
          </div>

          <div className="mb-8">
            <Button variant="ghost" className="p-0 h-auto hover:bg-transparent text-muted-foreground hover:text-primary mb-6 group" onClick={() => router.back()}>
                <ArrowLeft className="mr-2 h-4 w-4 transition-transform group-hover:-translate-x-1" />
                Back to Login
            </Button>
            <h2 className="text-3xl font-black tracking-tight text-foreground">Forgot Password?</h2>
            <p className="text-muted-foreground mt-3 text-sm lg:text-base font-medium">
                {isSent 
                    ? "Check your email for the recovery link we just sent."
                    : "Enter the email address associated with your account and we'll send you a link to reset your password."
                }
            </p>
          </div>

          {isSent ? (
            <div className="bg-secondary/50 rounded-2xl p-8 border border-border/50 text-center animate-in fade-in zoom-in-95 duration-500 shadow-sm">
                <div className="size-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Mail className="text-primary size-10" />
                </div>
                <h3 className="text-xl font-bold mb-3">Check Your Inbox</h3>
                <p className="text-sm text-muted-foreground mb-8 leading-relaxed">If an account exists for <span className="text-foreground font-bold">{form.getValues('email')}</span>, you'll receive an email shortly.</p>
                <Button variant="outline" className="w-full h-14 rounded-xl font-bold uppercase tracking-widest text-xs" onClick={() => setIsSent(false)}>
                    Try another email
                </Button>
            </div>
          ) : (
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Account Email</FormLabel>
                                <FormControl>
                                    <div className="relative group">
                                        <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="name@example.com" {...field} />
                                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                                    </div>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="submit" className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-14 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
                        <span>{loading ? 'SENDING LINK...' : 'SEND RESET LINK'}</span>
                        <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5"/>
                    </Button>
                </form>
            </Form>
          )}

          <div className="mt-12 text-center">
            <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest opacity-60">
                Protected by Eatalyft Security Core
            </p>
          </div>
        </div>
      </div>

      {/* Branding Side - Wide Desktop Only */}
      <div className="hidden xl:flex flex-1 relative bg-[#1c2434] overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-transparent z-0"></div>
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2"></div>
        
        <div className="relative z-10 flex flex-col items-center justify-center w-full p-16 text-center">
          <div className="mb-12">
            <div className="size-24 bg-primary rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-2xl shadow-primary/40 rotate-3">
                <ShieldCheck className="text-white size-12" />
            </div>
            <h2 className="text-5xl font-black tracking-tighter text-white uppercase leading-none text-balance">RECOVERY MODE</h2>
            <p className="text-primary font-bold tracking-[0.3em] uppercase mt-4 text-sm">Secure Account Access</p>
          </div>
          
          <div className="max-w-md">
            <p className="text-slate-400 text-lg font-medium leading-relaxed">
              We've got your back. Follow the link in your email to regain access to your Eatalyft account safely and quickly.
            </p>
          </div>
        </div>
        
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 text-slate-600 text-[10px] font-black uppercase tracking-[0.4em] opacity-50 whitespace-nowrap">
            © {new Date().getFullYear()} EATALYFT TECHNOLOGIES
        </div>
      </div>
    </div>
  );
}
