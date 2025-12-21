
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { signInWithEmailAndPassword, User, GoogleAuthProvider, signInWithPopup, FacebookAuthProvider, OAuthProvider } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { GoogleLogo, AppleLogo, FacebookLogo } from '@/components/icons';
import { ArrowLeft, Badge, HelpCircle, Lock, Mail } from 'lucide-react';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

type UserFormValue = z.infer<typeof formSchema>;

export default function DriverLoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', password: '' },
  });

  const handleLoginSuccess = async (user: User) => {
    if (!firestore) return;

    if (!user.emailVerified) {
        // For simplicity, we'll allow login but you might want a verification step
    }
    
    const driverDocRef = doc(firestore, 'drivers', user.uid);
    const driverDocSnap = await getDoc(driverDocRef);
    if (driverDocSnap.exists()) {
      router.replace('/driver/dashboard');
      return;
    }
    
    // If not a driver, log them out of the driver portal
    toast({
        variant: 'destructive',
        title: 'Access Denied',
        description: 'This account is not registered as a driver.',
    });
    if (auth) {
        await auth.signOut();
    }
  };

  const onSubmit = async (data: UserFormValue) => {
    setLoading(true);
    if (!auth) {
      toast({ variant: 'destructive', title: 'Auth service not available' });
      setLoading(false);
      return;
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, data.email, data.password);
      await handleLoginSuccess(userCredential.user);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };
  
    // Dummy handlers for social logins as they are not fully implemented for driver-specific roles yet.
  const handleSocialLogin = () => {
    toast({ title: 'Coming Soon', description: 'Social login for drivers will be available soon.' });
  }

  return (
    <div className="font-display bg-background-dark text-white min-h-screen flex flex-col items-center justify-center relative overflow-hidden selection:bg-primary selection:text-white">
        <div className="absolute inset-0 glow-bg pointer-events-none z-0"></div>
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl translate-y-1/2 -translate-x-1/2"></div>
        
        <div className="w-full max-w-md mx-auto h-full min-h-screen flex flex-col relative z-10 px-6 py-8">
            <header className="flex items-center justify-between mb-8">
                <Button variant="ghost" size="icon" className="rounded-full hover:bg-white/5" onClick={() => router.back()}>
                   <ArrowLeft />
                </Button>
                <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
                    <h2 className="text-xl font-bold tracking-widest uppercase">EATALYFT</h2>
                </div>
                <Button variant="ghost" size="icon" className="rounded-full hover:bg-white/5">
                    <HelpCircle />
                </Button>
            </header>

            <main className="flex-1 flex flex-col justify-center">
                <div className="mb-10 text-center">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/10 bg-white/5 text-xs font-medium text-primary mb-4 backdrop-blur-sm">
                        <span className="material-symbols-outlined text-[16px]">bolt</span>
                        SYSTEM ONLINE
                    </div>
                    <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-2 text-transparent bg-clip-text bg-gradient-to-br from-white to-white/60">
                        Driver Access
                    </h1>
                    <p className="text-white/50 text-base font-light">
                        Welcome back, pilot. Initiate your session.
                    </p>
                </div>

                <Form {...form}>
                    <form className="space-y-6" onSubmit={form.handleSubmit(onSubmit)}>
                         <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="block text-sm font-medium text-white/80 ml-1">Driver ID</FormLabel>
                                    <div className="relative group mt-2">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Badge className="text-white/40 group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="block w-full pl-11 pr-4 py-4 bg-surface-dark border border-white/10 rounded-xl text-white placeholder-white/20 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all duration-300 h-auto" placeholder="Enter your ID or Email" {...field} />
                                        </FormControl>
                                    </div>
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
                                        <FormLabel className="block text-sm font-medium text-white/80">Password</FormLabel>
                                        <Link className="text-xs text-primary hover:text-red-400 transition-colors" href="#">Forgot Password?</Link>
                                    </div>
                                    <div className="relative group mt-2">
                                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                            <Lock className="text-white/40 group-focus-within:text-primary transition-colors" />
                                        </div>
                                        <FormControl>
                                            <Input className="block w-full pl-11 pr-12 py-4 bg-surface-dark border border-white/10 rounded-xl text-white placeholder-white/20 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all duration-300 h-auto" placeholder="Enter your password" type={showPassword ? 'text' : 'password'} {...field} />
                                        </FormControl>
                                        <button className="absolute inset-y-0 right-0 pr-4 flex items-center text-white/40 hover:text-white transition-colors" type="button" onClick={() => setShowPassword(!showPassword)}>
                                            <span className="material-symbols-outlined">{showPassword ? 'visibility' : 'visibility_off'}</span>
                                        </button>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <Button className="w-full bg-primary hover:bg-red-600 text-white font-bold text-lg py-4 rounded-xl shadow-[0_0_20px_-5px_rgba(242,13,13,0.5)] hover:shadow-[0_0_25px_-5px_rgba(242,13,13,0.7)] transition-all duration-300 transform active:scale-[0.98] mt-4 flex items-center justify-center gap-2 group" type="submit" disabled={loading}>
                            {loading ? 'INITIATING...' : 'INITIATE SESSION'}
                            <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
                        </Button>
                    </form>
                </Form>
                 <div className="relative my-10">
                    <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-white/10"></div>
                    </div>
                    <div className="relative flex justify-center text-sm">
                        <span className="px-4 bg-background-dark text-white/40">Or access via</span>
                    </div>
                </div>
                 <div className="grid grid-cols-3 gap-4">
                    <button onClick={handleSocialLogin} className="flex items-center justify-center h-14 rounded-xl bg-surface-dark border border-white/10 hover:bg-white/5 hover:border-white/20 transition-all group">
                       <span className="material-symbols-outlined text-3xl text-white/70 group-hover:text-white">face</span>
                    </button>
                    <button onClick={handleSocialLogin} className="flex items-center justify-center h-14 rounded-xl bg-surface-dark border border-white/10 hover:bg-white/5 hover:border-white/20 transition-all group">
                        <GoogleLogo className="w-6 h-6" />
                    </button>
                    <button onClick={handleSocialLogin} className="flex items-center justify-center h-14 rounded-xl bg-surface-dark border border-white/10 hover:bg-white/5 hover:border-white/20 transition-all group">
                         <FacebookLogo className="w-6 h-6" />
                    </button>
                </div>
            </main>
             <footer className="mt-8 text-center">
                <p className="text-white/40 text-sm">
                    New to EATALYFT? 
                    <Link className="text-primary font-medium hover:text-white transition-colors ml-1" href="/signup/driver">Apply to Drive</Link>
                </p>
            </footer>
        </div>
    </div>
  );
}
