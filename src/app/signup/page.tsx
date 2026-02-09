'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { createUserWithEmailAndPassword, updateProfile, sendEmailVerification, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, writeBatch, serverTimestamp, getDoc } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { AuthForm } from '@/components/auth-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ArrowRight, Mail, User as UserIcon, Phone, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

const formSchema = z
  .object({
    firstName: z.string().min(1, 'First name is required'),
    lastName: z.string().min(1, 'Last name is required'),
    email: z.string().email({ message: 'Please enter a valid email.' }),
    phoneNumber: z.string().min(1, 'Phone number is required'),
    password: z.string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[a-z]/, 'Include a lowercase letter.')
      .regex(/[A-Z]/, 'Include an uppercase letter.')
      .regex(/[0-9]/, 'Include a number.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

type UserFormValue = z.infer<typeof formSchema>;

export default function SignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const { user: currentUser, isUserLoading } = useUser();

  const form = useForm<UserFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phoneNumber: '',
      password: '',
      confirmPassword: '',
    }
  });

  // Only auto-redirect if NOT currently in the middle of a registration process
  useEffect(() => {
    if (!isUserLoading && currentUser && !loading) {
        // Double check if profile exists before redirecting
        if (firestore) {
            getDoc(doc(firestore, 'users', currentUser.uid)).then(snap => {
                if (snap.exists()) {
                    router.replace('/dashboard');
                }
            });
        }
    }
  }, [currentUser, isUserLoading, router, loading, firestore]);

  const handleGoogleSignIn = async () => {
    if (!auth || !firestore) return;
    setGoogleLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      const userDocRef = doc(firestore, 'users', user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (!userDocSnap.exists()) {
        const batch = writeBatch(firestore);
        
        const [firstName = 'Google', ...lastNameParts] = (user.displayName || '').split(' ');
        const lastName = lastNameParts.join(' ') || 'User';

        batch.set(userDocRef, {
          id: user.uid,
          uid: user.uid,
          role: "user",
          firstName,
          lastName,
          email: user.email,
          phoneNumber: user.phoneNumber || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const walletRef = doc(firestore, 'wallets', user.uid);
        batch.set(walletRef, {
            id: user.uid,
            uid: user.uid,
            role: "user",
            balance: 0,
            points: 0,
            currency: "XAF",
            status: "active",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        await batch.commit();
      }

      router.replace('/dashboard');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Google Sign-In Failed',
        description: error.message,
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  const onSubmit = async (data: UserFormValue) => {
    setLoading(true);
    if (!auth || !firestore) {
        toast({ variant: 'destructive', title: 'Connection Error', description: 'Firebase services are not available.' });
        setLoading(false);
        return;
    }

    try {
      // 1. Create the Auth account
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;

      if (user) {
        // 2. Update the public display name
        await updateProfile(user, {
          displayName: `${data.firstName} ${data.lastName}`,
        });

        // 3. Initialize Identity and Wallet Nodes ATOMICALLY
        const batch = writeBatch(firestore);
        
        const userRef = doc(firestore, 'users', user.uid);
        batch.set(userRef, {
          id: user.uid,
          uid: user.uid,
          role: "user",
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phoneNumber: data.phoneNumber,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const walletRef = doc(firestore, 'wallets', user.uid);
        batch.set(walletRef, {
            id: user.uid,
            uid: user.uid,
            role: "user",
            balance: 0,
            points: 0,
            currency: "XAF",
            status: "active",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
        
        // 4. Commit to Firestore BEFORE redirecting
        await batch.commit();
        
        // 5. Send verification and redirect
        await sendEmailVerification(user).catch(err => console.warn("Verification email skip:", err));
        
        toast({ 
            title: 'Account Initialized', 
            description: 'Identity nodes synchronized. Please verify your email.' 
        });
        
        router.push('/verify-email');
      }
    } catch (error: any) {
      console.error("Signup Protocol Error:", error);
      
      // If we failed at Firestore stage but Auth was created, sign them out
      if (auth.currentUser) {
          await auth.signOut();
      }

      toast({
        variant: 'destructive',
        title: 'Signup Failed',
        description: error.message || 'The network rejected the registration request.',
      });
      setLoading(false);
    }
  };

   const signupFormFields = (
    <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
             <FormField
                control={form.control}
                name="firstName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="John" {...field} />
                                <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
                control={form.control}
                name="lastName"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="Doe" {...field} />
                                <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            </div>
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
              <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Email Terminal</FormLabel>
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

        <FormField
          control={form.control}
          name="phoneNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Mobile Contact</FormLabel>
              <FormControl>
                <div className="relative group">
                    <Input className="h-14 pl-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="+237 6XX XXX XXX" {...field} />
                    <Phone className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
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
              <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Secure Key</FormLabel>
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

        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Verify Key</FormLabel>
              <FormControl>
                 <div className="relative group">
                    <Input className="h-14 pl-12 pr-12 rounded-xl border-border bg-card transition-all focus:border-primary" placeholder="••••••••" type={showConfirmPassword ? 'text' : 'password'} {...field} />
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors" onClick={() => setShowConfirmPassword(!showConfirmPassword)}>
                        <ArrowRight className={cn("size-5 transition-transform", showConfirmPassword && "rotate-180")} />
                    </button>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button onClick={form.handleSubmit(onSubmit)} className="w-full bg-primary hover:bg-red-600 text-white font-black text-lg h-16 rounded-xl shadow-lg shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 group mt-4" disabled={loading}>
             <span>{loading ? 'INITIALIZING...' : 'CREATE IDENTITY'}</span>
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
      googleLoading={googleLoading}
      handleGoogleSignIn={handleGoogleSignIn}
      title="Join Horizon"
      subtitle="Register your unique node in the smart ecosystem."
    />
  );
}