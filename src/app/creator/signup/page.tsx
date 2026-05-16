'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { generatePublicIdClient } from '@/lib/public-id-client';
import { useFirestore } from '@/firebase';
import { supabase } from '@/lib/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { User, Mail, Lock, ArrowRight, Sparkles, Loader2, Instagram, Youtube, Twitter } from 'lucide-react';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  fullName: z.string().min(3, 'Full name is required'),
  email: z.string().email('Please enter a valid email.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  handle: z.string().min(2, 'Social handle is required'),
  platform: z.string().min(1, 'Primary platform is required'),
});

type CreatorFormValue = z.infer<typeof formSchema>;

export default function CreatorSignupPage() {
  const router = useRouter();
  
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const form = useForm<CreatorFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      handle: '',
      platform: 'instagram',
    },
  });

  const onSubmit = async (data: CreatorFormValue) => {
    setLoading(true);
    if (!firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({ email: data.email, password: data.password, options: { data: { display_name: data.fullName } } });
      if (authError || !authData.user) throw new Error(authError?.message || 'Signup failed');
      const userId = authData.user.id;

      const [userPub, walletPub, creatorPub] = await Promise.all([
          generatePublicIdClient(firestore, 'user'),
          generatePublicIdClient(firestore, 'wallet'),
          generatePublicIdClient(firestore, 'creator'),
      ]);

      const batch = writeBatch(firestore);
      
      const userRef = doc(firestore, 'users', userId);
      batch.set(userRef, {
          uid: userId,
          publicId: userPub,
          role: "creator",
          active: true,
          fullName: data.fullName,
          email: data.email,
          createdAt: serverTimestamp(),
      });
      
      const walletRef = doc(firestore, 'wallets', userId);
      batch.set(walletRef, {
          uid: userId,
          publicId: walletPub,
          role: "creator",
          balance: 0,
          currency: "₣",
          status: "active",
          createdAt: serverTimestamp(),
      });

      const creatorRef = doc(firestore, 'creators', userId);
      batch.set(creatorRef, {
        id: userId,
        publicId: creatorPub,
        fullName: data.fullName,
        email: data.email,
        handle: data.handle,
        platform: data.platform,
        status: 'pending_approval',
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Application Sent', description: "Your creator application is under review." });
      router.push('/creator/dashboard');

    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: (error as Error).message });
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
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Full Name</FormLabel>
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="handle"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Social Handle</FormLabel>
                        <FormControl>
                            <Input className="h-14 lg:h-16 px-6 rounded-2xl border-border bg-card font-bold shadow-inner" placeholder="@username" {...field} />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="platform"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Primary Platform</FormLabel>
                        <FormControl>
                            <select className="w-full h-14 lg:h-16 px-6 rounded-2xl border-border bg-card font-bold shadow-inner appearance-none" {...field}>
                                <option value="instagram">Instagram</option>
                                <option value="youtube">YouTube</option>
                                <option value="twitter">X (Twitter)</option>
                                <option value="tiktok">TikTok</option>
                            </select>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Email Address</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="creator@eatalyft.cm" type="email" {...field} />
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
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Create Password</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 lg:h-16 pl-12 rounded-2xl border-border bg-card transition-all focus:border-primary font-bold shadow-inner" placeholder="••••••••" type="password" {...field} />
                            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                    </FormControl>
                    <FormMessage />
                </FormItem>
            )}
        />

        <Button type="submit" disabled={loading} className="w-full bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:opacity-90 text-white font-black text-lg h-16 lg:h-20 rounded-3xl shadow-2xl active:scale-[0.98] transition-all flex items-center justify-center gap-3 mt-4 group">
             <span>{loading ? 'PROCESSING...' : 'APPLY AS CREATOR'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5"/>
        </Button>
    </div>
  );

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupFormFields}
      loading={loading}
      title="Creator Entry"
      subtitle="Join the EataLyft creator network and monetize your reach."
      heroTitle="CREATOR STUDIO"
      heroSubtitle="Content Monetization Hub"
      loginUrl="/creator/login"
      signupUrl="/creator/signup"
    />
  );
}
