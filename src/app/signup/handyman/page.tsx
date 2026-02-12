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
import { User, Wrench, Phone, Mail, Lock, ArrowRight, DollarSign, Activity } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const formSchema = z.object({
  firstName: z.string().min(1, 'First name required'),
  lastName: z.string().min(1, 'Last name required'),
  email: z.string().email('Invalid email'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  specialty: z.string().min(1, 'Specialty required'),
  ratePerHour: z.coerce.number().min(500, 'Min ₣500/hr'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

type HandymanFormValue = z.infer<typeof formSchema>;

export default function HandymanSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<HandymanFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { firstName: '', lastName: '', email: '', phoneNumber: '', specialty: 'repair', ratePerHour: 2000, password: '' },
  });

  const onSubmit = async (data: HandymanFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
      setLoading(false);
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      await updateProfile(user, { displayName: `${data.firstName} ${data.lastName}` });

      const batch = writeBatch(firestore);
      
      const userRef = doc(firestore, 'users', user.uid);
      batch.set(userRef, {
          uid: user.uid,
          role: "handyman",
          active: true,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
      });
      
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          role: "handyman",
          balance: 0,
          points: 0,
          currency: "XAF",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      const proRef = doc(firestore, 'handymen', user.uid);
      batch.set(proRef, {
        id: user.uid,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phoneNumber: data.phoneNumber,
        specialty: data.specialty,
        ratePerHour: data.ratePerHour,
        isVerified: false,
        isTopRated: false,
        jobsCompleted: 0,
        rating: 5.0,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      
      toast({ title: 'Application Registered', description: "Verification node initialized. Welcome to FixHub." });
      router.push('/dashboard');

    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Registration Failed', description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
            <FormField control={form.control} name="firstName" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="lastName" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
        </div>
        <div className="grid grid-cols-2 gap-4">
            <FormField control={form.control} name="specialty" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Technical Vertical</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger className="h-14 rounded-xl bg-card border-border font-bold"><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                            <SelectItem value="plumbing">Plumbing</SelectItem>
                            <SelectItem value="electrical">Electrical</SelectItem>
                            <SelectItem value="carpentry">Carpentry</SelectItem>
                            <SelectItem value="repair">General Repair</SelectItem>
                            <SelectItem value="painting">Painting</SelectItem>
                        </SelectContent>
                    </Select>
                </FormItem>
            )} />
            <FormField control={form.control} name="ratePerHour" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Rate (₣/hr)</FormLabel><FormControl><Input type="number" className="h-14 pl-12 rounded-xl border-border bg-card font-black" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
        </div>
        <FormField control={form.control} name="phoneNumber" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mobile Proxy</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" placeholder="+237..." {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Professional Email</FormLabel><FormControl><Input className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={form.control} name="password" render={({ field }) => (
            <FormItem><FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Security Key</FormLabel><FormControl><Input type="password" className="h-14 pl-12 rounded-xl border-border bg-card font-bold" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <Button onClick={form.handleSubmit(onSubmit)} className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-16 rounded-xl shadow-xl shadow-primary/20 transition-all active:scale-[0.98] mt-4">INITIALIZE PRO NODE</Button>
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
      title="Pro Onboarding"
      subtitle="Join Cameroon's elite technical service network."
      heroTitle="FIXHUB PRO"
      heroSubtitle="Technical Precision Center"
      loginUrl="/login/handyman"
      signupUrl="/signup/handyman"
    />
  );
}
