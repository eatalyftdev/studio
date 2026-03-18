'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useAuth, useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { useAdmin, writeSessionCache } from '@/hooks/use-admin';
import LoadingSpinner from '@/components/loading-spinner';
import { AuthForm } from '@/components/auth-form';
import { Mail, Lock, ArrowRight, ShieldAlert, Clock } from 'lucide-react';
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
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { isUserLoading } = useUser();
  const { isAdmin, isLoading: isAdminLoading } = useAdmin();

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  // If already admin, redirect immediately
  useEffect(() => {
    if (!isAdminLoading && isAdmin) {
      router.replace('/admin/dashboard');
    }
  }, [isAdmin, isAdminLoading, router]);

  const onSubmit = async (data: UserFormValue) => {
    const email = data.email.toLowerCase().trim();

    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Auth Error', description: 'Auth not initialized.' });
      setLoading(false);
      return;
    }

    try {
      // Sign in with Firebase Auth — no Firestore role check needed.
      await signInWithEmailAndPassword(auth, email, data.password);
      // Write session cache immediately so the dashboard guard shows the page.
      writeSessionCache(true);
      router.replace('/admin/dashboard');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: error.message ?? 'Invalid email or password.',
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
                <Input
                  className="h-14 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary"
                  placeholder="••••••••"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  {...field}
                />
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <button
                  type="button"
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  <ArrowRight className={cn('size-5 transition-transform', showPassword && 'rotate-180')} />
                </button>
              </div>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <Button
        type="submit"
        className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-14 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4"
        disabled={loading}
      >
        <span>{loading ? 'AUTHORIZING...' : 'UNLOCK DASHBOARD'}</span>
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
      title="Admin Access"
      subtitle="Authorized personnel only."
      heroTitle="CONTROL CENTER"
      heroSubtitle="Ecosystem Intelligence"
      loginUrl="/admin/login"
      signupUrl=""
    />
  );
}
