'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';
import { useAuth, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AuthForm } from '@/components/auth-form';
import { User, Building, MapPin, Phone, Mail, Lock, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  ownerName: z.string().min(3, 'Owner name is required'),
  vendorName: z.string().min(2, 'Business name is required'),
  address: z.string().min(5, 'Business address is required'),
  phoneNumber: z.string().min(1, 'Business phone number is required'),
  email: z.string().email('Please enter a valid email.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

type VendorFormValue = z.infer<typeof formSchema>;

export default function VendorSignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<VendorFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      ownerName: '',
      vendorName: '',
      address: '',
      phoneNumber: '',
      email: '',
      password: '',
    },
  });

  const onSubmit = async (data: VendorFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
      toast({ variant: 'destructive', title: 'Service Error', description: 'Firebase not initialized.' });
      setLoading(false);
      return;
    }

    try {
      // 1. Create User in Auth
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;
      
      // 2. Update Auth Profile
      await updateProfile(user, { displayName: data.ownerName });

      // 3. Create Documents in a Batch
      const batch = writeBatch(firestore);
      
      // Central User Document
      const userRef = doc(firestore, 'users', user.uid);
      const [firstName, ...lastNameParts] = data.ownerName.split(' ');
      const lastName = lastNameParts.join(' ');
      
      batch.set(userRef, {
          uid: user.uid,
          role: "vendor",
          active: true,
          firstName: firstName,
          lastName: lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
      });
      
       // Wallet Document
      const walletRef = doc(firestore, 'wallets', user.uid);
      batch.set(walletRef, {
          uid: user.uid,
          role: "vendor",
          balance: 0,
          currency: "XAF",
          status: "active",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
      });

      // Vendor Profile Document
      const vendorRef = doc(firestore, 'vendors', user.uid);
      batch.set(vendorRef, {
        id: user.uid,
        name: data.vendorName,
        address: data.address,
        ownerId: user.uid,
        email: data.email,
        phoneNumber: data.phoneNumber,
        status: 'pending_approval',
        isOpen: true,
        isVerified: false,
        cuisine: [],
        description: "",
        slogan: "",
        walletBalance: 0,
        createdAt: serverTimestamp(),
      });
      
      // Initialize subcollections
      const initData = { init: true, createdAt: serverTimestamp() };
      batch.set(doc(collection(vendorRef, 'food_orders'), '_init'), initData);
      batch.set(doc(collection(vendorRef, 'menu'), '_init'), initData);

      await batch.commit();
      
      toast({
        title: 'Registration Successful!',
        description: "Welcome to the Eatz partner network.",
      });

      router.push('/vendor/dashboard');

    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Registration Failed',
        description: error.message || 'An unexpected error occurred.',
      });
    } finally {
      setLoading(false);
    }
  };

  const signupFormFields = (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
                control={form.control}
                name="ownerName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Owner's Full Name</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="John Doe" {...field} />
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="vendorName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Business Name</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="My Restaurant" {...field} />
                                <Building className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
        </div>

        <FormField
            control={form.control}
            name="address"
            render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Business Address</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="123 Main St, Douala" {...field} />
                            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
                    <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Business Phone Number</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="+237 6XX XXX XXX" type="tel" {...field} />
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
                    <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Business Email</FormLabel>
                    <FormControl>
                        <div className="relative group">
                            <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="partner@eatz.cm" {...field} />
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
                    <FormLabel className="text-xs font-bold uppercase tracking-widest text-muted-foreground ml-1">Password</FormLabel>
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
             <span>{loading ? 'REGISTERING...' : 'REGISTER BUSINESS'}</span>
             <ArrowRight className="group-hover:translate-x-1 transition-transform h-5 w-5"/>
        </Button>
    </form>
  );

  return (
    <AuthForm
      form={form}
      activeTab="signup"
      formFields={signupFormFields}
      loading={loading}
      googleLoading={false}
      handleGoogleSignIn={() => {}}
      title="Become a Vendor Partner"
      subtitle="Join our platform and reach more customers."
      heroTitle="EATZ PARTNER"
      heroSubtitle="Culinary Growth Engine"
      loginUrl="/vendor/login"
      signupUrl="/vendor/signup"
    />
  );
}