'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { Mail, Lock, ArrowRight, MapPin, ShieldCheck, Eye, EyeOff, Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';

const formSchema = z.object({
    email: z.string().email({ message: 'Enter a valid email.' }),
    password: z.string().min(1, { message: 'Password is required.' }),
});
type FormValues = z.infer<typeof formSchema>;

export default function StationLoginPage() {
    const router = useRouter();
    const auth = useAuth();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: { email: '', password: '' },
    });

    const onSubmit = async (data: FormValues) => {
        if (!auth || !firestore) return;
        setLoading(true);
        try {
            const cred = await signInWithEmailAndPassword(auth, data.email.toLowerCase().trim(), data.password);
            const snap = await getDoc(doc(firestore, 'users', cred.user.uid));

            if (!snap.exists()) {
                await auth.signOut();
                toast({ variant: 'destructive', title: 'Account Not Found', description: 'No account found in the registry. Contact your agency manager.' });
                return;
            }

            const role = snap.data().role as string;

            if (role === 'sub_agent') {
                router.replace('/station/dashboard');
                return;
            }

            // Agency managers who accidentally use this URL
            if (role === 'agency_manager') {
                router.replace('/agency/dashboard');
                return;
            }

            await auth.signOut();
            toast({ variant: 'destructive', title: 'Access Denied', description: 'This portal is for station managers only.' });
        } catch (err: any) {
            const msg = err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password'
                ? 'Incorrect email or password.'
                : err.code === 'auth/user-not-found'
                    ? 'No account found with this email.'
                    : err.message;
            toast({ variant: 'destructive', title: 'Login Failed', description: msg });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white font-display flex flex-col items-center justify-center p-6">
            <div className="w-full max-w-md space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                {/* Logo */}
                <div className="text-center space-y-4">
                    <div className="size-16 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/40 mx-auto">
                        <span className="text-white font-black italic text-3xl">E</span>
                    </div>
                    <div>
                        <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mb-1">EataLyft</p>
                        <h1 className="text-3xl font-black uppercase tracking-tighter">Station Portal</h1>
                        <p className="text-sm text-white/40 font-bold mt-2 uppercase tracking-widest">Station Manager Access</p>
                    </div>
                </div>

                {/* Info banner */}
                <div className="flex items-center gap-3 p-4 rounded-2xl bg-primary/10 border border-primary/20">
                    <MapPin size={18} className="text-primary shrink-0" />
                    <p className="text-[10px] font-bold text-white/70 uppercase tracking-widest leading-relaxed">
                        Log in with the credentials your agency manager created for you.
                    </p>
                </div>

                {/* Form */}
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField control={form.control} name="email" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[9px] font-black uppercase tracking-widest text-white/50">Email</FormLabel>
                                <FormControl>
                                    <div className="relative">
                                        <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
                                        <Input {...field}
                                            type="email"
                                            placeholder="your@email.com"
                                            className="pl-10 h-14 rounded-2xl bg-white/5 border-white/10 text-white placeholder:text-white/20 font-bold focus:border-primary/50 focus:ring-primary/20"
                                        />
                                    </div>
                                </FormControl>
                                <FormMessage className="text-[10px] font-bold" />
                            </FormItem>
                        )} />

                        <FormField control={form.control} name="password" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[9px] font-black uppercase tracking-widest text-white/50">Password</FormLabel>
                                <FormControl>
                                    <div className="relative">
                                        <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
                                        <Input {...field}
                                            type={showPassword ? 'text' : 'password'}
                                            placeholder="••••••••"
                                            className="pl-10 pr-12 h-14 rounded-2xl bg-white/5 border-white/10 text-white placeholder:text-white/20 font-bold focus:border-primary/50 focus:ring-primary/20"
                                        />
                                        <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/70"
                                            onClick={() => setShowPassword(!showPassword)}>
                                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </FormControl>
                                <FormMessage className="text-[10px] font-bold" />
                            </FormItem>
                        )} />

                        <Button type="submit" disabled={loading}
                            className="w-full h-14 rounded-2xl bg-primary hover:bg-primary/90 font-black uppercase tracking-widest text-sm shadow-2xl shadow-primary/30 gap-3 mt-2">
                            {loading ? (
                                <div className="size-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                                <><ArrowRight size={18} /> Sign In to Station</>
                            )}
                        </Button>
                    </form>
                </Form>

                {/* Agency login link */}
                <div className="text-center pt-4 border-t border-white/10">
                    <p className="text-[9px] font-bold text-white/30 uppercase tracking-widest mb-3">Are you an agency manager?</p>
                    <Link href="/signup/agency/login"
                        className="text-[9px] font-black text-primary uppercase tracking-widest flex items-center justify-center gap-2 hover:gap-3 transition-all">
                        <Building2 size={12} /> Agency Manager Login
                    </Link>
                </div>
            </div>
        </div>
    );
}
