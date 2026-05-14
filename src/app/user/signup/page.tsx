'use client';

import { apiClient } from '@/lib/api-client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createUserWithEmailAndPassword, updateProfile, sendEmailVerification, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { doc, writeBatch, serverTimestamp, getDoc } from 'firebase/firestore';
import { useAuth, useFirestore, useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { AuthForm } from '@/components/auth-form';
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ArrowRight, Mail, User as UserIcon, Phone, Lock } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { generatePublicIdClient } from '@/lib/public-id-client';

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

  const handleLoginSuccess = async (user: any) => {
    if (!firestore) return;

    try {
        const userDocRef = doc(firestore, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
            const userData = userDocSnap.data();
            const role = userData.role || 'user';

            switch (role) {
                case 'admin':
                    router.replace('/admin/dashboard');
                    break;
                case 'dispatch':
                    router.replace('/dispatch/dashboard');
                    break;
                case 'driver':
                    router.replace('/driver/dashboard');
                    break;
                case 'agent':
                    router.replace('/agent/dashboard');
                    break;
                case 'vendor':
                    router.replace('/vendor/dashboard');
                    break;
                case 'handyman':
                    router.replace('/handyman/dashboard');
                    break;
                case 'nanny':
                    router.replace('/nanny/dashboard');
                    break;
                case 'hotel_manager':
                    router.replace('/hotel/dashboard');
                    break;
                case 'agency_manager':
                case 'sub_agent':
                    router.replace('/agency/dashboard');
                    break;
                default:
                    router.replace('/user/dashboard');
            }
        } else {
            router.replace('/user/dashboard');
        }
    } catch (error) {
        console.error("Redirection logic failed:", error);
        router.replace('/user/dashboard');
    }
  };

  useEffect(() => {
    if (!isUserLoading && currentUser && !loading) {
        handleLoginSuccess(currentUser);
    }
  }, [currentUser, isUserLoading, loading]);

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

        const [userPub, walletPub] = await Promise.all([
            generatePublicIdClient(firestore, 'user'),
            generatePublicIdClient(firestore, 'wallet'),
        ]);

        batch.set(userDocRef, {
          id: user.uid,
          uid: user.uid,
          publicId: userPub,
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
            publicId: walletPub,
            role: "user",
            balance: 0,
            points: 0,
            currency: "XAF",
            status: "active",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });

        await batch.commit();

        // Welcome Email Dispatch
        await apiClient('/api/email/register', {
            method: 'POST',
            body: JSON.stringify({ email: user.email, name: firstName })
        }).catch(console.error);
      }

      handleLoginSuccess(user);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Google Sign-In Failed',
        description: (error as Error).message,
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
      const userCredential = await createUserWithEmailAndPassword(auth, data.email, data.password);
      const user = userCredential.user;

      if (user) {
        await updateProfile(user, {
          displayName: `${data.firstName} ${data.lastName}`,
        });

        const [userPub, walletPub] = await Promise.all([
            generatePublicIdClient(firestore, 'user'),
            generatePublicIdClient(firestore, 'wallet'),
        ]);

        const batch = writeBatch(firestore);
        const userRef = doc(firestore, 'users', user.uid);
        batch.set(userRef, {
          id: user.uid,
          uid: user.uid,
          publicId: userPub,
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
            publicId: walletPub,
            role: "user",
            balance: 0,
            points: 0,
            currency: "₣",
            status: "active",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
        
        await batch.commit();
        
        // Protocol Sync: Welcome Email Dispatch
        await apiClient('/api/email/register', {
            method: 'POST',
            body: JSON.stringify({ email: data.email, name: data.firstName })
        }).catch(console.error);

        await sendEmailVerification(user).catch(err => console.warn("Verification email skip:", err));
        
        toast({ 
            title: 'Account Initialized', 
            description: 'Identity nodes synchronized. Welcome briefing dispatched to your email.' 
        });
        
        if (!user.emailVerified) {
            router.push('/verify-email');
        } else {
            handleLoginSuccess(user);
        }
      }
    } catch (error) {
      if (auth.currentUser) await auth.signOut();
      toast({
        variant: 'destructive',
        title: 'Signup Failed',
        description: (error as Error).message,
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
                                <Input className="h-14 rounded-xl border-border bg-card transition-all focus:border-primary px-6" placeholder="Doe" {...field} />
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
