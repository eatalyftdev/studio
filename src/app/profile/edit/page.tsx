'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { ArrowLeft, Camera, CheckCircle2, Loader2, Save } from 'lucide-react';
import Link from 'next/link';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Label } from '@/components/ui/label';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  firstName:   z.string().min(1, 'First name is required'),
  lastName:    z.string().min(1, 'Last name is required'),
  email:       z.string().email('Valid email required'),
  phoneNumber: z.string().min(9, 'Enter a valid phone number (at least 9 digits)').optional().or(z.literal('')),
});

type ProfileFormValue = z.infer<typeof formSchema>;

/** Fields that count towards the profile completion checkmark */
function computeCompletion(vals: {
  firstName: string; lastName: string; email: string; phoneNumber: string; photoURL: string | null;
}) {
  return [
    { label: 'First name',     done: !!vals.firstName.trim() },
    { label: 'Last name',      done: !!vals.lastName.trim() },
    { label: 'Email address',  done: !!vals.email.trim() },
    { label: 'Phone number',   done: !!vals.phoneNumber.trim() },
    { label: 'Profile photo',  done: !!vals.photoURL },
  ];
}

export default function EditProfilePage() {
  const { user, isUserLoading } = useUser();
  const firestore  = useFirestore();
  const router     = useRouter();
  const { toast }  = useToast();
  const [loading,  setLoading]  = useState(false);
  const { uploadFile, isUploading } = useS3Upload();

  const userRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, `users/${user.uid}`);
  }, [firestore, user]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc(userRef);

  const form = useForm<ProfileFormValue>({
    resolver: zodResolver(formSchema),
    defaultValues: { firstName: '', lastName: '', email: '', phoneNumber: '' },
  });

  const watched = form.watch();
  const completionItems = computeCompletion({
    firstName:   watched.firstName   || '',
    lastName:    watched.lastName    || '',
    email:       watched.email       || '',
    phoneNumber: watched.phoneNumber || '',
    photoURL:    user?.photoURL      || null,
  });
  const completedCount  = completionItems.filter(i => i.done).length;
  const profileComplete = completedCount === completionItems.length;

  useEffect(() => {
    if (!isUserLoading && !user) router.replace('/login');
  }, [isUserLoading, user, router]);

  useEffect(() => {
    if (userProfile) {
      form.reset({
        firstName:   userProfile.firstName   || user?.displayName?.split(' ')[0] || '',
        lastName:    userProfile.lastName    || user?.displayName?.split(' ').slice(1).join(' ') || '',
        email:       userProfile.email       || user?.email || '',
        phoneNumber: userProfile.phoneNumber || userProfile.phone || user?.phoneNumber || '',
      });
    } else if (user) {
      form.reset({
        firstName:   user.displayName?.split(' ')[0] || '',
        lastName:    user.displayName?.split(' ').slice(1).join(' ') || '',
        email:       user.email || '',
        phoneNumber: user.phoneNumber || '',
      });
    }
  }, [user, userProfile, form]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user || !userRef) return;
    const result = await uploadFile(file, 'users');
    if (result) {
      await updateDoc(userRef, { photoURL: result.publicUrl, updatedAt: serverTimestamp() });
      toast({ title: 'Photo updated', description: 'Your profile photo has been saved.' });
    }
  };

  if (isUserLoading || isProfileLoading || !user) return <LoadingSpinner />;

  const onSubmit = async (data: ProfileFormValue) => {
    setLoading(true);
    try {
      if (!userRef) return;

      const fullName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim();
      const phone    = (data.phoneNumber || '').trim();
      const normPhone = phone
        ? (phone.startsWith('+') ? phone : `+237${phone.replace(/\D/g, '')}`)
        : '';

      // Compute completeness at save time (photo state comes from user object)
      const complete = !!(
        data.firstName.trim() &&
        data.lastName.trim() &&
        data.email.trim() &&
        normPhone &&
        user.photoURL
      );

      // Update Firestore user doc
      setDocumentNonBlocking(userRef, {
        firstName:       data.firstName.trim(),
        lastName:        data.lastName.trim(),
        fullName,
        phone:           normPhone,
        phoneNumber:     normPhone,
        profileComplete: complete,
        updatedAt:       serverTimestamp(),
      }, { merge: true });

      // Sync Firebase Auth display name
      if (firebaseAuth.currentUser && firebaseAuth.currentUser.displayName !== fullName) {
        await updateProfile(firebaseAuth.currentUser, { displayName: fullName }).catch(() => {});
      }

      toast({
        title: complete ? '✓ Profile complete!' : 'Profile updated',
        description: complete
          ? 'Your profile is fully set up. The completion checkmark is now active.'
          : 'Your details have been saved.',
      });
      router.push('/profile');
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: (error as Error).message || 'Could not update your profile.',
      });
    } finally {
      setLoading(false);
    }
  };

  const initials = `${form.getValues('firstName')?.[0] || user?.displayName?.[0] || ''}${form.getValues('lastName')?.[0] || ''}`.toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-background font-display">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border/50 px-6 py-4"
        style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}>
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50" onClick={() => router.back()}>
              <ArrowLeft size={20} />
            </Button>
            <h1 className="text-xl font-black uppercase tracking-tighter">Edit Profile</h1>
          </div>
          <Button variant="link" onClick={form.handleSubmit(onSubmit)}
            className="text-primary font-black uppercase text-xs" disabled={loading}>
            {loading ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </header>

      <main className="flex-1 p-6">
        <div className="max-w-2xl mx-auto space-y-6">

          {/* Avatar */}
          <div className="flex flex-col items-center gap-6 py-10 bg-secondary/30 rounded-[3rem] border border-border/50 shadow-inner">
            <div className="relative group">
              <div className="size-32 rounded-full border-4 border-background shadow-2xl relative z-10 overflow-hidden bg-secondary">
                {user.photoURL ? (
                  <Image src={user.photoURL} alt="Profile" fill className="object-cover" sizes="128px" />
                ) : (
                  <Avatar className="size-full">
                    <AvatarFallback className="text-3xl font-black">{initials}</AvatarFallback>
                  </Avatar>
                )}
              </div>
              <input type="file" id="avatar-input" className="sr-only" onChange={handleAvatarUpload} accept="image/*" disabled={isUploading} />
              <Label htmlFor="avatar-input"
                className="absolute bottom-1 right-1 size-10 rounded-xl bg-primary text-white shadow-xl border-4 border-background flex items-center justify-center z-20 cursor-pointer hover:scale-110 transition-transform">
                {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
              </Label>
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60 text-center">
              {user.photoURL ? 'Tap camera to change photo' : 'Tap camera to add photo'}
            </p>
          </div>

          {/* Completion progress */}
          <div className={cn(
            'rounded-2xl border p-4 space-y-3 transition-colors',
            profileComplete
              ? 'bg-emerald-500/5 border-emerald-500/20'
              : 'bg-amber-500/5 border-amber-500/20',
          )}>
            <div className="flex items-center justify-between">
              <p className={cn('text-xs font-black uppercase tracking-widest',
                profileComplete ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400')}>
                {profileComplete ? '✓ Profile complete' : 'Complete your profile'}
              </p>
              <span className={cn('text-[10px] font-black',
                profileComplete ? 'text-emerald-500' : 'text-amber-500')}>
                {completedCount}/{completionItems.length}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-border/40 overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-500', profileComplete ? 'bg-emerald-500' : 'bg-amber-500')}
                style={{ width: `${(completedCount / completionItems.length) * 100}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {completionItems.map(item => (
                <div key={item.label} className="flex items-center gap-1.5">
                  <CheckCircle2 size={12}
                    className={item.done ? 'text-emerald-500' : 'text-muted-foreground/25'} />
                  <span className={cn('text-[11px] font-medium',
                    item.done ? 'text-foreground' : 'text-muted-foreground')}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Form */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}
              className="space-y-6 bg-card p-6 rounded-[2.5rem] border border-border/50 shadow-sm">

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <FormField control={form.control} name="firstName" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name *</FormLabel>
                    <FormControl>
                      <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base px-6 shadow-inner"
                        placeholder="Jean-Baptiste" {...field} disabled={loading} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />

                <FormField control={form.control} name="lastName" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name *</FormLabel>
                    <FormControl>
                      <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base px-6 shadow-inner"
                        placeholder="Nkeng" {...field} disabled={loading} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Email Address *</FormLabel>
                  <FormControl>
                    <Input className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base px-6 shadow-inner"
                      type="email" placeholder="name@example.com" {...field}
                      disabled={loading || !!user.email} />
                  </FormControl>
                  {user.email && (
                    <p className="text-[11px] text-muted-foreground ml-1">Email is managed by your sign-in method</p>
                  )}
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Phone Number *</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-black text-muted-foreground select-none">+237</span>
                      <Input
                        className="h-14 rounded-2xl bg-secondary/50 border-none font-bold text-base pl-16 pr-6 shadow-inner"
                        type="tel" placeholder="677 000 000" {...field}
                        disabled={loading || !!user.phoneNumber}
                      />
                    </div>
                  </FormControl>
                  {user.phoneNumber && (
                    <p className="text-[11px] text-muted-foreground ml-1">Verified via OTP during sign-up</p>
                  )}
                  <FormMessage />
                </FormItem>
              )} />

              <Button type="submit"
                className="w-full h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.15em] shadow-xl shadow-primary/20 transition-all active:scale-[0.98]"
                disabled={loading}>
                <Save className="size-5 mr-2" />
                {loading ? 'Saving…' : 'Save Profile'}
              </Button>
            </form>
          </Form>
        </div>
      </main>
    </div>
  );
}
